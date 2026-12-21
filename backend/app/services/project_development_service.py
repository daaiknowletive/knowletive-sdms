
from datetime import date
from uuid import UUID

from io import BytesIO
from datetime import datetime, time
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

from zipfile import ZIP_DEFLATED, ZipFile
import re
from sqlalchemy import and_
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.organization import (
    AcademicYear,
    Batch,
    Course,
)
from app.services.leaderboard_service import invalidate_leaderboard_cache
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    CollegeFacultyBatchAccess,
    Student,
    StudentEnrollment,
)

from app.models.project_development import (
    Project,
    ProjectMember,
    ProjectSession,
    ProjectReview,
    ProjectTask,
    ProjectMilestone,
    ProjectIssue,
    ProjectResource,
    ProjectAttachment,
)

from app.models.identity import User
from app.services.student_notification_service import StudentNotificationService

class ProjectDevelopmentService:

    def __init__(self, db: Session):
        self.db = db

    # =====================================================
    # COMMON HELPERS
    # =====================================================

    @staticmethod
    def _role(current_user) -> str:
        return (
            current_user.role.code.upper()
            if current_user.role
            else ""
        )

    @staticmethod
    def _now_date():
        return date.today()

    @staticmethod
    def _validate_pagination(page: int, page_size: int):
        if page < 1 or page_size < 1 or page_size > 100:
            raise ValueError("Invalid pagination values.")

    def _get_student(self, current_user) -> Student:
        student = self.db.scalar(
            select(Student).where(
                Student.user_id == current_user.id
            )
        )

        if not student or student.status.upper() != "ACTIVE":
            raise PermissionError("Active student profile not found.")

        return student

    def _get_faculty(self, current_user) -> Faculty:
        faculty = self.db.scalar(
            select(Faculty).where(
                Faculty.user_id == current_user.id,
                Faculty.is_active.is_(True),
            )
        )

        if not faculty:
            raise PermissionError("Active faculty profile not found.")

        return faculty

    def _get_batch(self, batch_id: UUID) -> Batch:
        batch = self.db.get(Batch, batch_id)

        if not batch:
            raise ValueError("Batch not found.")

        if not batch.is_active:
            raise ValueError("Selected batch is inactive.")

        return batch

    # =====================================================
    # ROLE AUTHORIZATION
    # =====================================================

    def _require_project_access(self, current_user):
        role = self._role(current_user)

        allowed_roles = {
            "STUDENT",
            "FACULTY",
            "COLLEGE_FACULTY",
            "ADMIN",
            "SUPER_ADMIN",
        }

        if role not in allowed_roles:
            raise PermissionError(
                "You are not authorized to access Project Development."
            )

    def _require_write_access(self, current_user):
        role = self._role(current_user)

        # Super Admin is strictly read-only.
        if role not in {"STUDENT", "ADMIN"}:
            raise PermissionError(
                "You are not authorized to create or modify projects."
            )

    def _check_batch_access(
        self,
        batch_id: UUID,
        reference_date: date,
        current_user,
    ):
        role = self._role(current_user)

        if role in {"ADMIN", "SUPER_ADMIN"}:
            return

        if role == "COLLEGE_FACULTY":
            grant = self.db.scalar(
                select(CollegeFacultyBatchAccess.id)
                .join(Batch, Batch.id == CollegeFacultyBatchAccess.batch_id)
                .where(
                    CollegeFacultyBatchAccess.user_id == current_user.id,
                    CollegeFacultyBatchAccess.batch_id == batch_id,
                    CollegeFacultyBatchAccess.is_active.is_(True),
                    CollegeFacultyBatchAccess.revoked_at.is_(None),
                    Batch.is_active.is_(True),
                )
            )
            if not grant:
                raise PermissionError(
                    "You do not have access to this batch."
                )
            return

        if role != "FACULTY":
            raise PermissionError(
                "You are not authorized to access this batch."
            )

        faculty = self._get_faculty(current_user)

        assignment = self.db.scalar(
            select(FacultyBatchAssignment.id).where(
                FacultyBatchAssignment.faculty_id == faculty.id,
                FacultyBatchAssignment.batch_id == batch_id,
                FacultyBatchAssignment.is_active.is_(True),
                or_(
                    FacultyBatchAssignment.assigned_from.is_(None),
                    FacultyBatchAssignment.assigned_from <= reference_date,
                ),
                or_(
                    FacultyBatchAssignment.assigned_until.is_(None),
                    FacultyBatchAssignment.assigned_until >= reference_date,
                ),
            )
        )

        if not assignment:
            raise PermissionError(
                "You are not assigned to this batch."
            )

    # =====================================================
    # STUDENT ENROLLMENT VALIDATION
    # =====================================================

    def _validate_student_enrollment(
        self,
        student_id: UUID,
        batch: Batch,
    ) -> Student:

        student = self.db.get(Student, student_id)

        if not student or student.status.upper() != "ACTIVE":
            raise ValueError("Active student not found.")

        enrollment = self.db.scalar(
            select(StudentEnrollment).where(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.batch_id == batch.id,
                StudentEnrollment.academic_year_id == batch.academic_year_id,
                StudentEnrollment.status == "ACTIVE",
                or_(
                    StudentEnrollment.start_date.is_(None),
                    StudentEnrollment.start_date <= self._now_date(),
                ),
                or_(
                    StudentEnrollment.end_date.is_(None),
                    StudentEnrollment.end_date >= self._now_date(),
                ),
            )
        )

        if not enrollment:
            raise PermissionError(
                "Student is not actively enrolled in this batch."
            )

        return student

    # =====================================================
    # STUDENT PROJECT ELIGIBILITY
    # =====================================================

    def list_eligible_batches(self, current_user):
        """Return only batches in which the student is actively enrolled."""

        if self._role(current_user) != "STUDENT":
            raise PermissionError(
                "Only students can access eligible project batches."
            )

        student = self._get_student(current_user)
        today = self._now_date()

        stmt = (
            select(
                Batch.id.label("id"),
                Batch.name.label("name"),
                Batch.code.label("code"),
                Course.name.label("course_name"),
                AcademicYear.name.label("academic_year_name"),
                Batch.start_date.label("start_date"),
                Batch.end_date.label("end_date"),
            )
            .join(
                StudentEnrollment,
                StudentEnrollment.batch_id == Batch.id,
            )
            .join(
                Course,
                Course.id == Batch.course_id,
            )
            .join(
                AcademicYear,
                AcademicYear.id == Batch.academic_year_id,
            )
            .where(
                StudentEnrollment.student_id == student.id,
                StudentEnrollment.status == "ACTIVE",
                Batch.is_active.is_(True),
                Course.is_active.is_(True),
                or_(
                    StudentEnrollment.start_date.is_(None),
                    StudentEnrollment.start_date <= today,
                ),
                or_(
                    StudentEnrollment.end_date.is_(None),
                    StudentEnrollment.end_date >= today,
                ),
                or_(
                    Batch.start_date.is_(None),
                    Batch.start_date <= today,
                ),
                or_(
                    Batch.end_date.is_(None),
                    Batch.end_date >= today,
                ),
            )
            .order_by(AcademicYear.name.desc(), Batch.name.asc())
        )

        rows = self.db.execute(stmt).mappings().all()

        return [dict(row) for row in rows]

    def list_eligible_students(
        self,
        batch_id: UUID,
        current_user,
    ):
        """Return other active students enrolled in the selected batch."""

        if self._role(current_user) != "STUDENT":
            raise PermissionError(
                "Only students can access eligible project members."
            )

        current_student = self._get_student(current_user)

        batch = self._get_batch(batch_id)

        # Ensure the requesting student belongs to this batch.
        self._validate_student_enrollment(
            current_student.id,
            batch,
        )

        today = self._now_date()

        stmt = (
            select(
                Student.id.label("id"),
                Student.student_code.label("student_code"),
                Student.roll_number.label("roll_number"),
                User.full_name.label("full_name"),
                Student.profile_photo_url.label("profile_photo_url"),
                Student.profile_photo_url.label("profile_pic_url"),
            )
            .join(
                User,
                User.id == Student.user_id,
            )
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id == Student.id,
            )
            .where(
                StudentEnrollment.batch_id == batch.id,
                StudentEnrollment.academic_year_id
                == batch.academic_year_id,
                StudentEnrollment.status == "ACTIVE",
                Student.status == "ACTIVE",
                User.is_active.is_(True),
                Student.id != current_student.id,
                or_(
                    StudentEnrollment.start_date.is_(None),
                    StudentEnrollment.start_date <= today,
                ),
                or_(
                    StudentEnrollment.end_date.is_(None),
                    StudentEnrollment.end_date >= today,
                ),
            )
            .order_by(User.full_name.asc())
        )

        rows = self.db.execute(stmt).mappings().all()

        return {
            "batch_id": batch.id,
            "items": [dict(row) for row in rows],
            "total": len(rows),
        }


    
# =====================================================
# ACTIVATE PROPOSED PROJECT
# =====================================================

    def activate_project(self, project_id: UUID, current_user) -> Project:
        role = self._role(current_user)

        if role not in {"ADMIN", "SUPER_ADMIN"}:
            raise PermissionError(
                "Only Admin and Super Admin can activate proposed projects."
            )

        project = self.db.scalar(
            select(Project)
            .where(Project.id == project_id)
            .with_for_update()
        )

        if not project:
            raise ValueError("Project not found.")

        if project.status != "PROPOSED":
            raise ValueError(
                f"Only PROPOSED projects can be activated. "
                f"Current status: {project.status}."
            )

        # Update only the status. Preserve all other project data.
        project.status = "ACTIVE"

        try:
            self.db.flush()
            member_student_ids = [
                row[0]
                for row in self.db.execute(
                    select(ProjectMember.student_id).where(
                        ProjectMember.project_id == project.id
                    )
                ).all()
            ]
            StudentNotificationService.notify_student_ids(
                self.db,
                member_student_ids,
                module_slug="project-development",
                notification_type="PROJECT_ACTIVATED",
                title=f"Project Approved: {project.title}",
                message=f"{project.title} is now active.",
                reference_id=project.id,
                reference_type="PROJECT_ACTIVATION",
                exclude_user_id=current_user.id,
            )
            self.db.commit()
            self.db.refresh(project)
        except Exception:
            self.db.rollback()
            raise

        return project


    
    # =====================================================
    # BATCH STUDENT REPORTS ZIP EXPORT
    # =====================================================

    def build_batch_student_reports_zip(
        self,
        batch_id: UUID,
        current_user,
    ):
        """Package one individual Excel report per active student-project membership."""

        batch = self._get_batch(batch_id)
        self._check_batch_access(batch.id, self._now_date(), current_user)

        projects = self.db.scalars(
            select(Project)
            .where(Project.batch_id == batch.id)
            .order_by(Project.title.asc())
        ).all()

        project_ids = [project.id for project in projects]

        if not project_ids:
            raise ValueError(
                "No student project reports are available for this batch."
            )

        memberships = self.db.scalars(
            select(ProjectMember)
            .join(Student, Student.id == ProjectMember.student_id)
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id == Student.id,
            )
            .options(
                joinedload(ProjectMember.student).joinedload(Student.user)
            )
            .where(
                ProjectMember.project_id.in_(project_ids),
                ProjectMember.left_at.is_(None),
                Student.status == "ACTIVE",
                StudentEnrollment.batch_id == batch.id,
                StudentEnrollment.academic_year_id == batch.academic_year_id,
                StudentEnrollment.status == "ACTIVE",
                or_(
                    StudentEnrollment.start_date.is_(None),
                    StudentEnrollment.start_date <= self._now_date(),
                ),
                or_(
                    StudentEnrollment.end_date.is_(None),
                    StudentEnrollment.end_date >= self._now_date(),
                ),
            )
            .order_by(
                Student.student_code.asc(),
                ProjectMember.project_id.asc(),
            )
        ).unique().all()

        if not memberships:
            raise ValueError(
                "No active student project reports were found for this batch."
            )

        project_by_id = {
            project.id: project for project in projects
        }

        output = BytesIO()
        used_filenames = set()

        with ZipFile(
            output,
            mode="w",
            compression=ZIP_DEFLATED,
        ) as archive:

            for membership in memberships:
                project = project_by_id.get(membership.project_id)
                student = membership.student

                if not project or not student:
                    continue

                student_name = (
                    student.user.full_name
                    if student.user and student.user.full_name
                    else f"student_{student.id}"
                )

                safe_student = re.sub(
                    r"[^A-Za-z0-9_-]+",
                    "_",
                    student_name,
                ).strip("_")

                safe_project = re.sub(
                    r"[^A-Za-z0-9_-]+",
                    "_",
                    project.title,
                ).strip("_")

                filename = (
                    f"{safe_student or 'student'}_"
                    f"{safe_project or 'project'}_"
                    f"{str(student.id)[:8]}.xlsx"
                )

                base, extension = filename.rsplit(".", 1)
                candidate = filename
                suffix = 1

                while candidate.casefold() in used_filenames:
                    candidate = f"{base}_{suffix}.{extension}"
                    suffix += 1

                used_filenames.add(candidate.casefold())

                workbook_file = self.build_student_project_workbook(
                    project_id=project.id,
                    student_id=student.id,
                    current_user=current_user,
                )

                archive.writestr(
                    candidate,
                    workbook_file.getvalue(),
                )

        output.seek(0)

        if not used_filenames:
            raise ValueError(
                "No student project reports were generated for this batch."
            )

        return output


    # =====================================================
    # PROJECT ACCESS VALIDATION
    # =====================================================

    def _get_project(
        self,
        project_id: UUID,
        current_user,
    ) -> Project:

        self._require_project_access(current_user)

        project = self.db.scalar(
            select(Project)
            .options(
                selectinload(Project.members)
                .selectinload(ProjectMember.student)
                .joinedload(Student.user)
            )
            .where(Project.id == project_id)
        )

        if not project:
            raise ValueError("Project not found.")

        role = self._role(current_user)

        if role == "STUDENT":
            student = self._get_student(current_user)

            is_member = any(
                member.student_id == student.id
                and member.left_at is None
                for member in project.members
            )

            if not is_member:
                raise PermissionError(
                    "You are not a member of this project."
                )

        elif role in {"FACULTY", "COLLEGE_FACULTY"}:
            self._check_batch_access(
                project.batch_id,
                self._now_date(),
                current_user,
            )

        return project

    # =====================================================
    # CREATE PROJECT
    # =====================================================

    def create_project(
        self,
        data: dict,
        current_user,
    ) -> Project:

        self._require_write_access(current_user)

        data = dict(data)

        role = self._role(current_user)

        batch = self._get_batch(data["batch_id"])

        project_type = data.get(
            "project_type", "INDIVIDUAL"
        ).upper()

        if project_type not in {"INDIVIDUAL", "GROUP"}:
            raise ValueError("Invalid project type.")

        if data["expected_end_date"] < data["start_date"]:
            raise ValueError(
                "Expected end date cannot be before start date."
            )

        # Validate optional guide faculty.
        guide_faculty_id = data.get("guide_faculty_id")

        if guide_faculty_id:
            guide = self.db.get(Faculty, guide_faculty_id)

            if not guide or not guide.is_active:
                raise ValueError(
                    "Selected guide faculty is inactive or unavailable."
                )

        requested_members = data.pop("members", [])

        member_ids = [
            member["student_id"]
            for member in requested_members
        ]

        if len(member_ids) != len(set(member_ids)):
            raise ValueError("Duplicate project members are not allowed.")

        # Student-created project: creator must be the lead.
        if role == "STUDENT":
            creator = self._get_student(current_user)

            self._validate_student_enrollment(
                creator.id,
                batch,
            )

            for member in requested_members:
                if (
                    member.get("member_role", "MEMBER").upper()
                    == "LEAD"
                    and member["student_id"] != creator.id
                ):
                    raise ValueError(
                        "Only the project creator can be the lead."
                    )

            member_ids = [
                student_id
                for student_id in member_ids
                if student_id != creator.id
            ]

            all_member_ids = [creator.id] + member_ids

        else:
            # Admin must explicitly provide the project members.
            if not requested_members:
                raise ValueError(
                    "At least one student must be added to the project."
                )

            lead_ids = [
                member["student_id"]
                for member in requested_members
                if member.get("member_role", "MEMBER").upper() == "LEAD"
            ]

            if len(lead_ids) != 1:
                raise ValueError(
                    "An administrator must assign exactly one project lead."
                )

            all_member_ids = member_ids

        # Individual projects must have exactly one student.
        if project_type == "INDIVIDUAL" and len(all_member_ids) != 1:
            raise ValueError(
                "An individual project must have exactly one student."
            )

        # Group projects must have at least two students.
        if project_type == "GROUP" and len(all_member_ids) < 2:
            raise ValueError(
                "A group project must have at least two students."
            )

        # Validate every member's active enrollment.
        for student_id in all_member_ids:
            self._validate_student_enrollment(
                student_id,
                batch,
            )

        try:
            project = Project(
                batch_id=batch.id,
                created_by=current_user.id,
                guide_faculty_id=guide_faculty_id,
                title=data["title"].strip(),
                description=data.get("description"),
                objectives=data.get("objectives"),
                expected_outcome=data.get("expected_outcome"),
                project_type=project_type,
                technology_stack=data.get("technology_stack"),
                start_date=data["start_date"],
                expected_end_date=data["expected_end_date"],
                progress_percent=0,
                status="PROPOSED",
            )

            self.db.add(project)
            self.db.flush()

            # Assign lead.
            if role == "STUDENT":
                lead_student_id = creator.id
            else:
                lead_student_id = lead_ids[0]

            for student_id in all_member_ids:
                is_lead = student_id == lead_student_id

                member = ProjectMember(
                    project_id=project.id,
                    student_id=student_id,
                    member_role="LEAD" if is_lead else "MEMBER",
                    is_lead=is_lead,
                )

                self.db.add(member)

            self.db.flush()
            StudentNotificationService.notify_student_ids(
                self.db,
                all_member_ids,
                module_slug="project-development",
                notification_type="PROJECT",
                title=f"Project Assigned: {project.title}",
                message=f"You have been added to project {project.title}.",
                reference_id=project.id,
                reference_type="PROJECT",
                exclude_user_id=current_user.id,
            )

            self.db.commit()

            return self._get_project(
                project.id,
                current_user,
            )

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Project could not be created because of a database constraint."
            )

        except Exception:
            self.db.rollback()
            raise

    # =====================================================
    # LIST PROJECTS
    # =====================================================

    def list_projects(
        self,
        current_user,
        batch_id: UUID | None = None,
        project_status: str | None = None,
        project_type: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ):

        self._require_project_access(current_user)
        self._validate_pagination(page, page_size)

        role = self._role(current_user)

        stmt = (
            select(Project)
            .options(
                selectinload(Project.members)
                .selectinload(ProjectMember.student)
                .joinedload(Student.user)
            )
        )

        count_stmt = select(func.count(func.distinct(Project.id)))

        if role == "STUDENT":
            student = self._get_student(current_user)
            today = self._now_date()
            active_batch_ids = list(
                self.db.scalars(
                    select(StudentEnrollment.batch_id).where(
                        StudentEnrollment.student_id == student.id,
                        StudentEnrollment.status == "ACTIVE",
                        or_(
                            StudentEnrollment.start_date.is_(None),
                            StudentEnrollment.start_date <= today,
                        ),
                        or_(
                            StudentEnrollment.end_date.is_(None),
                            StudentEnrollment.end_date >= today,
                        ),
                    )
                ).all()
            )
            if not active_batch_ids:
                return {
                    "items": [],
                    "pagination": {
                        "page": page,
                        "page_size": page_size,
                        "total": 0,
                        "total_pages": 0,
                    },
                }

            member_filter = ProjectMember.student_id == student.id

            stmt = (
                stmt.join(
                    ProjectMember,
                    ProjectMember.project_id == Project.id,
                )
                .where(
                    member_filter,
                    ProjectMember.left_at.is_(None),
                    Project.batch_id.in_(active_batch_ids),
                )
            )

            count_stmt = (
                count_stmt.join(
                    ProjectMember,
                    ProjectMember.project_id == Project.id,
                )
                .where(
                    member_filter,
                    ProjectMember.left_at.is_(None),
                    Project.batch_id.in_(active_batch_ids),
                )
            )

        elif role == "FACULTY":
            faculty = self._get_faculty(current_user)

            assigned_batches = select(
                FacultyBatchAssignment.batch_id
            ).where(
                FacultyBatchAssignment.faculty_id == faculty.id,
                FacultyBatchAssignment.is_active.is_(True),
                or_(
                    FacultyBatchAssignment.assigned_from.is_(None),
                    FacultyBatchAssignment.assigned_from <= self._now_date(),
                ),
                or_(
                    FacultyBatchAssignment.assigned_until.is_(None),
                    FacultyBatchAssignment.assigned_until >= self._now_date(),
                ),
            )

            stmt = stmt.where(
                Project.batch_id.in_(assigned_batches)
            )

            count_stmt = count_stmt.where(
                Project.batch_id.in_(assigned_batches)
            )

        if batch_id:
            if role in {"ADMIN", "SUPER_ADMIN"}:
                self._get_batch(batch_id)

            stmt = stmt.where(Project.batch_id == batch_id)
            count_stmt = count_stmt.where(
                Project.batch_id == batch_id
            )

        if project_status:
            project_status = project_status.upper()
            stmt = stmt.where(Project.status == project_status)
            count_stmt = count_stmt.where(
                Project.status == project_status
            )

        if project_type:
            project_type = project_type.upper()

            if project_type not in {"INDIVIDUAL", "GROUP"}:
                raise ValueError("Invalid project type.")

            stmt = stmt.where(Project.project_type == project_type)
            count_stmt = count_stmt.where(
                Project.project_type == project_type
            )

        total = self.db.scalar(count_stmt) or 0

        skip = (page - 1) * page_size

        projects = self.db.scalars(
            stmt
            .order_by(Project.created_at.desc())
            .offset(skip)
            .limit(page_size)
        ).unique().all()

        return {
            "items": projects,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (
                    total + page_size - 1
                ) // page_size,
            },
        }
    

    # =====================================================
    # PROJECT DETAILS
    # =====================================================

    def get_project_dashboard(
        self,
        project_id: UUID,
        current_user,
    ) -> dict:
        """Return complete read-only project information after access validation."""

        # _get_project validates the user's role and, for College Faculty,
        # verifies an active grant for the project's batch.
        project = self._get_project(project_id, current_user)

        sessions = self.db.scalars(
            select(ProjectSession)
            .options(
                joinedload(ProjectSession.submitted_by)
                .joinedload(Student.user),
                selectinload(ProjectSession.reviews),
            )
            .where(ProjectSession.project_id == project_id)
            .order_by(
                ProjectSession.session_date.desc(),
                ProjectSession.revision_number.desc(),
            )
        ).all()

        tasks = self.db.scalars(
            select(ProjectTask)
            .where(ProjectTask.project_id == project_id)
            .order_by(ProjectTask.created_at.asc())
        ).all()

        milestones = self.db.scalars(
            select(ProjectMilestone)
            .where(ProjectMilestone.project_id == project_id)
            .order_by(ProjectMilestone.display_order.asc())
        ).all()

        issues = self.db.scalars(
            select(ProjectIssue)
            .where(ProjectIssue.project_id == project_id)
            .order_by(ProjectIssue.created_at.desc())
        ).all()

        resources = self.db.scalars(
            select(ProjectResource)
            .where(ProjectResource.project_id == project_id)
            .order_by(ProjectResource.created_at.desc())
        ).all()

        attachments = self.db.scalars(
            select(ProjectAttachment)
            .where(ProjectAttachment.project_id == project_id)
            .order_by(ProjectAttachment.created_at.desc())
        ).all()

        reviews = self.db.scalars(
            select(ProjectReview)
            .where(ProjectReview.project_id == project_id)
            .order_by(ProjectReview.reviewed_at.desc())
        ).all()

        return {
            "project": project,
            "sessions": sessions,
            "tasks": tasks,
            "milestones": milestones,
            "issues": issues,
            "resources": resources,
            "attachments": attachments,
            "reviews": reviews,
        }


    def get_project_detail(
        self,
        project_id: UUID,
        current_user,
    ) -> Project:

        return self._get_project(
            project_id,
            current_user,
        )


    
    # =====================================================
    # ASSIGN PROJECT GUIDE FACULTY
    # =====================================================

    def assign_project_guide(
        self,
        project_id: UUID,
        faculty_id: UUID,
        current_user,
    ) -> Project:

        role = self._role(current_user)

        # Only Admin and Super Admin can assign project guides.
        if role not in {"ADMIN", "SUPER_ADMIN"}:
            raise PermissionError(
                "Only Admin and Super Admin can assign project guides."
            )

        # Verify that the project exists.
        project = self.db.get(Project, project_id)

        if not project:
            raise ValueError("Project not found.")

        # Verify that the faculty exists and is active.
        faculty = self.db.scalar(
            select(Faculty).where(
                Faculty.id == faculty_id,
                Faculty.is_active.is_(True),
            )
        )

        if not faculty:
            raise ValueError(
                "Selected faculty does not exist or is inactive."
            )

        # Verify that faculty is assigned to this project's batch.
        today = self._now_date()

        batch_assignment = self.db.scalar(
            select(FacultyBatchAssignment.id).where(
                FacultyBatchAssignment.faculty_id == faculty.id,
                FacultyBatchAssignment.batch_id == project.batch_id,
                FacultyBatchAssignment.is_active.is_(True),
                or_(
                    FacultyBatchAssignment.assigned_from.is_(None),
                    FacultyBatchAssignment.assigned_from <= today,
                ),
                or_(
                    FacultyBatchAssignment.assigned_until.is_(None),
                    FacultyBatchAssignment.assigned_until >= today,
                ),
            )
        )

        if not batch_assignment:
            raise ValueError(
                "Selected faculty is not actively assigned to this project's batch."
            )

        # Update only the guide faculty.
        project.guide_faculty_id = faculty.id

        try:
            self.db.flush()
            member_student_ids = [
                row[0]
                for row in self.db.execute(
                    select(ProjectMember.student_id).where(
                        ProjectMember.project_id == project.id
                    )
                ).all()
            ]
            StudentNotificationService.notify_student_ids(
                self.db,
                member_student_ids,
                module_slug="project-development",
                notification_type="GUIDE_ASSIGNED",
                title=f"Project Guide Assigned: {project.title}",
                message=f"A faculty guide has been assigned to {project.title}.",
                reference_id=project.id,
                reference_type=f"PROJECT_GUIDE:{faculty.id}",
                exclude_user_id=current_user.id,
            )
            self.db.commit()
            self.db.refresh(project)
        except Exception:
            self.db.rollback()
            raise

        return project



    
    # =====================================================
    # DAILY PROJECT WORK SUBMISSION
    # =====================================================

    def create_session(
        self,
        project_id: UUID,
        data: dict,
        current_user,
    ) -> ProjectSession:

        role = self._role(current_user)

        if role != "STUDENT":
            raise PermissionError(
                "Only students can submit daily project work."
            )

        student = self._get_student(current_user)

        # Verify that the student belongs to this project.
        project = self._get_project(project_id, current_user)

        if project.status not in {"PROPOSED", "ACTIVE"}:
            raise ValueError(
                "Daily work cannot be submitted for this project in its current status."
            )

        data = dict(data)
        session_date = data["session_date"]

        if session_date > date.today():
            raise ValueError(
                "Future-dated project sessions are not allowed."
            )

        if project.start_date and session_date < project.start_date:
            raise ValueError(
                "Session date cannot be before the project start date."
            )

        # Lock the project row to protect concurrent submissions.
        project = self.db.scalar(
            select(Project)
            .where(Project.id == project_id)
            .with_for_update()
        )

        if not project:
            raise ValueError("Project not found.")

        progress = data["progress_percent"]

        if progress < project.progress_percent:
            raise ValueError(
                "Project progress cannot be lower than its current progress."
            )

        try:
            # Find the latest submission by this student for this date.
            previous_session = self.db.scalar(
                select(ProjectSession)
                .where(
                    ProjectSession.project_id == project_id,
                    ProjectSession.submitted_by_student_id == student.id,
                    ProjectSession.session_date == session_date,
                )
                .order_by(
                    ProjectSession.revision_number.desc()
                )
                .limit(1)
                .with_for_update()
            )

            if previous_session:
                if previous_session.status != "NEEDS_CHANGES":
                    raise ValueError(
                        "A submission already exists for this date. "
                        "A new revision is allowed only after faculty requests changes."
                    )

                revision_number = (
                    previous_session.revision_number + 1
                )
            else:
                revision_number = 1

            session = ProjectSession(
                project_id=project_id,
                submitted_by_student_id=student.id,
                session_date=session_date,
                revision_number=revision_number,
                title=data["title"].strip(),
                work_done=data["work_done"].strip(),
                prompt_or_task=data.get("prompt_or_task"),
                response_or_result=data.get("response_or_result"),
                progress_percent=progress,
                issues_faced=data.get("issues_faced"),
                solutions_applied=data.get("solutions_applied"),
                next_day_plan=data.get("next_day_plan"),
                status="SUBMITTED",
            )

            self.db.add(session)

            # Keep the project-level progress synchronized.
            project.progress_percent = progress

            self.db.commit()
            self.db.refresh(session)

            return session

        except Exception:
            self.db.rollback()
            raise

    # =====================================================
    # LIST PROJECT DAILY SESSIONS
    # =====================================================

    def list_project_sessions(
        self,
        project_id: UUID,
        current_user,
        page: int = 1,
        page_size: int = 20,
    ):

        self._validate_pagination(page, page_size)

        # Checks student membership or faculty batch assignment.
        self._get_project(project_id, current_user)

        total = self.db.scalar(
            select(func.count(ProjectSession.id)).where(
                ProjectSession.project_id == project_id
            )
        ) or 0

        skip = (page - 1) * page_size

        sessions = self.db.scalars(
            select(ProjectSession)
            .options(
                joinedload(ProjectSession.submitted_by)
                .joinedload(Student.user),
                selectinload(ProjectSession.reviews),
            )
            .where(
                ProjectSession.project_id == project_id
            )
            .order_by(
                ProjectSession.session_date.desc(),
                ProjectSession.revision_number.desc(),
            )
            .offset(skip)
            .limit(page_size)
        ).all()

        return {
            "items": sessions,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (
                    total + page_size - 1
                ) // page_size,
            },
        }

    
    # =========================================================
    # COLLEGE FACULTY PROJECT MONITORING DASHBOARD (READ ONLY)
    # =========================================================

    def get_college_faculty_project_monitoring_dashboard(
        self,
        current_user,
        batch_id: UUID | None = None,
        project_status: str | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ):
        """Return student-level project progress for explicitly granted batches."""
        if self._role(current_user) != "COLLEGE_FACULTY":
            raise PermissionError(
                "Only College Faculty can access this monitoring dashboard."
            )

        self._validate_pagination(page, page_size)

        authorized_batch_ids = (
            select(CollegeFacultyBatchAccess.batch_id)
            .join(Batch, Batch.id == CollegeFacultyBatchAccess.batch_id)
            .where(
                CollegeFacultyBatchAccess.user_id == current_user.id,
                CollegeFacultyBatchAccess.is_active.is_(True),
                CollegeFacultyBatchAccess.revoked_at.is_(None),
                Batch.is_active.is_(True),
            )
        )

        if batch_id:
            self._check_batch_access(batch_id, self._now_date(), current_user)
            authorized_batch_ids = authorized_batch_ids.where(
                CollegeFacultyBatchAccess.batch_id == batch_id
            )

        allowed_statuses = {
            "PROPOSED", "PENDING_APPROVAL", "ACTIVE", "ON_HOLD",
            "COMPLETED", "REJECTED", "ARCHIVED",
        }
        if project_status:
            project_status = project_status.strip().upper()
            if project_status not in allowed_statuses:
                raise ValueError("Invalid project status.")

        base = (
            select(
                Project.id.label("project_id"),
                Project.title.label("project_title"),
                Project.project_type.label("project_type"),
                Project.status.label("project_status"),
                Project.progress_percent.label("progress_percent"),
                Project.start_date.label("start_date"),
                Project.expected_end_date.label("expected_end_date"),
                Batch.id.label("batch_id"),
                Batch.name.label("batch_name"),
                Batch.code.label("batch_code"),
                AcademicYear.name.label("academic_year_name"),
                Student.id.label("student_id"),
                User.full_name.label("student_name"),
                User.email.label("student_email"),
                Student.student_code.label("student_code"),
                Student.roll_number.label("roll_number"),
                Student.profile_photo_url.label("student_profile_pic_url"),
                Student.profile_photo_url.label("profile_pic_url"),
                Faculty.id.label("guide_faculty_id"),
                ProjectMember.member_role.label("member_role"),
                ProjectMember.is_lead.label("is_project_lead"),
            )
            .join(Batch, Batch.id == Project.batch_id)
            .join(AcademicYear, AcademicYear.id == Batch.academic_year_id)
            .join(ProjectMember, ProjectMember.project_id == Project.id)
            .join(Student, Student.id == ProjectMember.student_id)
            .join(User, User.id == Student.user_id)
            .outerjoin(Faculty, Faculty.id == Project.guide_faculty_id)
            .where(
                Project.batch_id.in_(authorized_batch_ids),
                ProjectMember.left_at.is_(None),
                Student.status == "ACTIVE",
                User.is_active.is_(True),
            )
        )

        # Use a distinct alias for guide's user to avoid conflating it with the student.
        from sqlalchemy.orm import aliased
        GuideUser = aliased(User)
        base = base.outerjoin(GuideUser, GuideUser.id == Faculty.user_id).add_columns(
            GuideUser.full_name.label("guide_faculty_name")
        )

        if project_status:
            base = base.where(Project.status == project_status)

        if search and search.strip():
            term = f"%{search.strip()}%"
            base = base.where(
                or_(
                    User.full_name.ilike(term),
                    User.email.ilike(term),
                    Student.student_code.ilike(term),
                    Student.roll_number.ilike(term),
                    Project.title.ilike(term),
                )
            )

        # Counts are computed from the same filtered student-project rows.
        filtered = base.subquery()
        total = self.db.scalar(
            select(func.count()).select_from(filtered)
        ) or 0

        skip = (page - 1) * page_size
        rows = self.db.execute(
            base.order_by(
                Batch.name.asc(),
                User.full_name.asc(),
                Project.title.asc(),
            ).offset(skip).limit(page_size)
        ).mappings().all()

        summary = self.db.execute(
            select(
                func.count(func.distinct(Project.id)).label("total_projects"),
                func.count(func.distinct(Student.id)).label("total_students"),
                func.coalesce(func.avg(Project.progress_percent), 0).label("average_progress"),
                func.coalesce(
                    select(func.count(ProjectSession.id))
                    .join(Project, Project.id == ProjectSession.project_id)
                    .where(Project.batch_id.in_(authorized_batch_ids))
                    .scalar_subquery(),
                    0,
                ).label("total_submissions"),
                func.coalesce(
                    select(func.count(ProjectReview.id))
                    .join(Project, Project.id == ProjectReview.project_id)
                    .where(Project.batch_id.in_(authorized_batch_ids))
                    .scalar_subquery(),
                    0,
                ).label("total_reviews"),
            )
            .select_from(Project)
            .join(Batch, Batch.id == Project.batch_id)
            .join(ProjectMember, ProjectMember.project_id == Project.id)
            .join(Student, Student.id == ProjectMember.student_id)
            .where(
                Project.batch_id.in_(authorized_batch_ids),
                ProjectMember.left_at.is_(None),
                Student.status == "ACTIVE",
                *([Project.status == project_status] if project_status else []),
            )
        ).mappings().one()

        batches = self.db.execute(
            select(Batch.id.label("id"), Batch.name.label("name"), Batch.code.label("code"))
            .join(CollegeFacultyBatchAccess, CollegeFacultyBatchAccess.batch_id == Batch.id)
            .where(
                CollegeFacultyBatchAccess.user_id == current_user.id,
                CollegeFacultyBatchAccess.is_active.is_(True),
                CollegeFacultyBatchAccess.revoked_at.is_(None),
                Batch.is_active.is_(True),
            )
            .order_by(Batch.name.asc())
        ).mappings().all()

        return {
            "summary": dict(summary),
            "items": [dict(row) for row in rows],
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (total + page_size - 1) // page_size,
            },
            "filters": {"batches": [dict(row) for row in batches]},
        }


    # =========================================================
    # SUPER ADMIN PROJECT MONITORING DASHBOARD
    # =========================================================

    def get_project_monitoring_dashboard(
        self,
        current_user,
        academic_year_id: UUID | None = None,
        batch_id: UUID | None = None,
        guide_faculty_id: UUID | None = None,
        project_status: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ):
        self._require_project_access(current_user)

        if self._role(current_user) != "SUPER_ADMIN":
            raise PermissionError(
                "Only Super Admin can access project monitoring."
            )

        self._validate_pagination(page, page_size)

        allowed_statuses = {
            "PROPOSED",
            "PENDING_APPROVAL",
            "ACTIVE",
            "ON_HOLD",
            "COMPLETED",
            "REJECTED",
            "ARCHIVED",
        }

        if project_status:
            project_status = project_status.strip().upper()

            if project_status not in allowed_statuses:
                raise ValueError("Invalid project status.")

        # -----------------------------------------------------
        # BASE FILTERS
        # -----------------------------------------------------

        base_query = (
            select(Project)
            .join(Batch, Batch.id == Project.batch_id)
            .where(Project.id.is_not(None))
        )

        if academic_year_id:
            base_query = base_query.where(
                Batch.academic_year_id == academic_year_id
            )

        if batch_id:
            base_query = base_query.where(
                Project.batch_id == batch_id
            )

        if guide_faculty_id:
            base_query = base_query.where(
                Project.guide_faculty_id == guide_faculty_id
            )

        if project_status:
            base_query = base_query.where(
                Project.status == project_status
            )

        filtered_projects = base_query.subquery()

        # -----------------------------------------------------
        # KPI SUMMARY
        # -----------------------------------------------------

        summary_query = (
            select(
                func.count(Project.id).label("total_projects"),

                func.count(Project.id).filter(
                    Project.status == "ACTIVE"
                ).label("active_projects"),

                func.count(Project.id).filter(
                    Project.status == "COMPLETED"
                ).label("completed_projects"),

                func.count(Project.id).filter(
                    Project.status == "ON_HOLD"
                ).label("on_hold_projects"),

                func.coalesce(
                    func.sum(
                        select(func.count(ProjectMember.id))
                        .where(
                            ProjectMember.project_id == Project.id,
                            ProjectMember.left_at.is_(None),
                        )
                        .scalar_subquery()
                    ),
                    0,
                ).label("total_student_memberships"),

                func.coalesce(
                    func.sum(
                        select(func.count(ProjectSession.id))
                        .where(
                            ProjectSession.project_id == Project.id
                        )
                        .scalar_subquery()
                    ),
                    0,
                ).label("total_daily_submissions"),

                func.coalesce(
                    func.sum(
                        select(func.count(ProjectReview.id))
                        .where(
                            ProjectReview.project_id == Project.id
                        )
                        .scalar_subquery()
                    ),
                    0,
                ).label("total_faculty_reviews"),

                func.coalesce(
                    func.avg(Project.progress_percent),
                    0,
                ).label("average_progress"),
            )
            .select_from(Project)
            .where(
                Project.id.in_(
                    select(filtered_projects.c.id)
                )
            )
        )

        summary = self.db.execute(
            summary_query
        ).mappings().one()

        # -----------------------------------------------------
        # PROJECT LIST WITH COUNTS
        # -----------------------------------------------------

        member_count = (
            select(func.count(ProjectMember.id))
            .where(
                ProjectMember.project_id == Project.id,
                ProjectMember.left_at.is_(None),
            )
            .correlate(Project)
            .scalar_subquery()
        )

        submission_count = (
            select(func.count(ProjectSession.id))
            .where(ProjectSession.project_id == Project.id)
            .correlate(Project)
            .scalar_subquery()
        )

        review_count = (
            select(func.count(ProjectReview.id))
            .where(ProjectReview.project_id == Project.id)
            .correlate(Project)
            .scalar_subquery()
        )

        project_query = (
            select(
                Project.id.label("id"),
                Project.title.label("title"),
                Project.project_type.label("project_type"),
                Project.status.label("status"),
                Project.progress_percent.label("progress_percent"),

                Batch.id.label("batch_id"),
                Batch.name.label("batch_name"),

                AcademicYear.id.label("academic_year_id"),
                AcademicYear.name.label("academic_year_name"),

                Faculty.id.label("guide_faculty_id"),
                User.full_name.label("guide_faculty_name"),

                member_count.label("student_count"),
                submission_count.label("submission_count"),
                review_count.label("review_count"),

                Project.start_date.label("start_date"),
                Project.expected_end_date.label("expected_end_date"),
                Project.actual_end_date.label("actual_end_date"),
            )
            .join(Batch, Batch.id == Project.batch_id)
            .join(
                AcademicYear,
                AcademicYear.id == Batch.academic_year_id,
            )
            .outerjoin(
                Faculty,
                Faculty.id == Project.guide_faculty_id,
            )
            .outerjoin(
                User,
                User.id == Faculty.user_id,
            )
            .where(
                Project.id.in_(
                    select(filtered_projects.c.id)
                )
            )
            .order_by(Project.created_at.desc())
        )

        total = self.db.scalar(
            select(func.count())
            .select_from(filtered_projects)
        ) or 0

        projects = self.db.execute(
            project_query
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).mappings().all()

        # -----------------------------------------------------
        # FILTER OPTIONS
        # -----------------------------------------------------

        academic_years = self.db.execute(
            select(
                AcademicYear.id.label("id"),
                AcademicYear.name.label("name"),
            ).order_by(AcademicYear.name.desc())
        ).mappings().all()

        batches = self.db.execute(
            select(
                Batch.id.label("id"),
                Batch.name.label("name"),
            )
            .where(Batch.is_active.is_(True))
            .order_by(Batch.name.asc())
        ).mappings().all()

        faculty_options = self.db.execute(
            select(
                Faculty.id.label("id"),
                User.full_name.label("name"),
            )
            .join(User, User.id == Faculty.user_id)
            .where(Faculty.is_active.is_(True))
            .order_by(User.full_name.asc())
        ).mappings().all()

        return {
            "summary": dict(summary),
            "projects": [dict(row) for row in projects],
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (
                    total + page_size - 1
                ) // page_size,
            },
            "filters": {
                "academic_years": [
                    dict(row) for row in academic_years
                ],
                "batches": [
                    dict(row) for row in batches
                ],
                "faculty": [
                    dict(row) for row in faculty_options
                ],
            },
        }


    
    



    # =====================================================
    # CREATE FACULTY PROJECT REVIEW
    # =====================================================

    def create_project_review(
        self,
        project_id: UUID,
        data: dict,
        current_user,
    ):

        role = self._role(current_user)

        if role not in {"FACULTY", "ADMIN"}:
            raise PermissionError(
                "You are not authorized to review projects."
            )

        # Verify project access and faculty batch assignment.
        project = self._get_project(project_id, current_user)

        data = dict(data)

        feedback = (data.get("feedback") or "").strip()
        if not feedback:
            raise ValueError("Feedback is required.")

        decision = (data.get("decision") or "COMMENTED").upper()

        allowed_decisions = {
            "APPROVED",
            "NEEDS_CHANGES",
            "REJECTED",
            "COMMENTED",
        }

        if decision not in allowed_decisions:
            raise ValueError("Invalid review decision.")

        session_id = data.get("session_id")
        session = None

        if session_id:
            session = self.db.scalar(
                select(ProjectSession).where(
                    ProjectSession.id == session_id,
                    ProjectSession.project_id == project_id,
                )
            )

            if not session:
                raise ValueError(
                    "Selected daily submission does not belong to this project."
                )

            revision_number = session.revision_number

        else:
            previous_revision = self.db.scalar(
                select(func.max(ProjectReview.revision_number)).where(
                    ProjectReview.project_id == project_id,
                    ProjectReview.session_id.is_(None),
                )
            ) or 0

            revision_number = previous_revision + 1

        marks_obtained = data.get("marks_obtained")
        max_marks = data.get("max_marks")

        if marks_obtained is not None and max_marks is None:
            raise ValueError(
                "Maximum marks are required when marks are provided."
            )

        if (
            marks_obtained is not None
            and max_marks is not None
            and marks_obtained > max_marks
        ):
            raise ValueError(
                "Marks obtained cannot exceed maximum marks."
            )

        try:
            review = ProjectReview(
                project_id=project.id,
                session_id=session_id,
                reviewer_user_id=current_user.id,
                revision_number=revision_number,
                marks_obtained=marks_obtained,
                max_marks=max_marks,
                feedback=feedback,
                decision=decision,
            )

            self.db.add(review)

            # Update the daily submission status when applicable.
            if session:
                if decision == "APPROVED":
                    session.status = "APPROVED"
                elif decision == "NEEDS_CHANGES":
                    session.status = "NEEDS_CHANGES"
                elif decision == "COMMENTED":
                    session.status = "UNDER_REVIEW"

            self.db.flush()
            member_student_ids = [
                row[0]
                for row in self.db.execute(
                    select(ProjectMember.student_id).where(
                        ProjectMember.project_id == project.id
                    )
                ).all()
            ]
            StudentNotificationService.notify_student_ids(
                self.db,
                member_student_ids,
                module_slug="project-development",
                notification_type="REVIEW",
                title=f"Project Review ({decision}): {project.title}",
                message=feedback[:180],
                reference_id=review.id,
                reference_type="PROJECT_REVIEW",
                exclude_user_id=current_user.id,
            )

            self.db.commit()
            self.db.refresh(review)
            invalidate_leaderboard_cache()

            return review

        except Exception:
            self.db.rollback()
            raise

        # =====================================================
    # LIST PROJECT REVIEWS
    # =====================================================

    def list_project_reviews(
        self,
        project_id: UUID,
        current_user,
    ):
        # Verify project access and faculty batch assignment.
        self._get_project(project_id, current_user)

        reviews = self.db.scalars(
            select(ProjectReview)
            .where(ProjectReview.project_id == project_id)
            .order_by(ProjectReview.reviewed_at.desc())
        ).all()

        return reviews

    
    # =====================================================
    # EXCEL WORKBOOK FORMATTING
    # =====================================================

    @staticmethod
    def _format_excel_sheet(
        worksheet,
        freeze_cell="A4",
        auto_filter=True,
    ):
        """Apply Knowletive-branded, print-ready formatting to every export sheet."""
        from openpyxl.styles import Border, Side
        from openpyxl.worksheet.page import PageMargins

        navy = "17365D"
        blue = "1F4E78"
        light_blue = "D9EAF7"
        pale = "F4F7FB"
        white = "FFFFFF"
        grey = "64748B"

        # Existing first row is the actual table header. Add a branded title area.
        worksheet.insert_rows(1, 2)
        last_col = max(worksheet.max_column, 1)
        last_letter = get_column_letter(last_col)

        worksheet.merge_cells(start_row=1, start_column=1, end_row=1, end_column=last_col)
        title = worksheet.cell(1, 1, f"KNOWLETIVE  |  {worksheet.title.upper()}")
        title.fill = PatternFill("solid", fgColor=navy)
        title.font = Font(name="Aptos Display", size=16, bold=True, color=white)
        title.alignment = Alignment(horizontal="left", vertical="center")
        worksheet.row_dimensions[1].height = 32

        worksheet.merge_cells(start_row=2, start_column=1, end_row=2, end_column=last_col)
        subtitle = worksheet.cell(
            2, 1,
            f"Student Development Management System  •  Generated {date.today().strftime('%d %B %Y')}"
        )
        subtitle.fill = PatternFill("solid", fgColor=light_blue)
        subtitle.font = Font(name="Aptos", size=9, italic=True, color=grey)
        subtitle.alignment = Alignment(horizontal="left", vertical="center")
        worksheet.row_dimensions[2].height = 21

        header_fill = PatternFill("solid", fgColor=blue)
        header_font = Font(name="Aptos", bold=True, color=white, size=10)
        header_alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        thin_grey = Side(style="thin", color="D8E1EB")

        for cell in worksheet[3]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = header_alignment
            cell.border = Border(bottom=Side(style="medium", color=navy))
        worksheet.row_dimensions[3].height = 30

        worksheet.freeze_panes = freeze_cell
        if auto_filter and worksheet.max_row >= 3 and last_col:
            worksheet.auto_filter.ref = f"A3:{last_letter}{worksheet.max_row}"

        for row_idx in range(4, worksheet.max_row + 1):
            worksheet.row_dimensions[row_idx].height = 32
            for cell in worksheet[row_idx]:
                cell.font = Font(name="Aptos", size=10, color="243247")
                cell.alignment = Alignment(vertical="top", wrap_text=True)
                cell.border = Border(bottom=thin_grey)
                if row_idx % 2 == 0:
                    cell.fill = PatternFill("solid", fgColor=pale)

        # Size columns using content but cap very long text columns for readability.
        for column_cells in worksheet.iter_cols(min_row=3):
            column_letter = get_column_letter(column_cells[0].column)
            max_length = 0
            for cell in column_cells:
                if cell.value is not None:
                    max_length = max(max_length, min(len(str(cell.value)), 55))
            worksheet.column_dimensions[column_letter].width = min(max(max_length + 3, 14), 42)

        worksheet.sheet_view.showGridLines = False
        worksheet.sheet_properties.pageSetUpPr.fitToPage = True
        worksheet.page_setup.fitToWidth = 1
        worksheet.page_setup.fitToHeight = 0
        worksheet.page_setup.orientation = "landscape"
        worksheet.page_setup.paperSize = worksheet.PAPERSIZE_A4
        worksheet.page_margins = PageMargins(
            left=0.25, right=0.25, top=0.5, bottom=0.5, header=0.2, footer=0.2
        )
        worksheet.oddHeader.center.text = "&BKNOWLETIVE"
        worksheet.oddFooter.left.text = "Confidential • Knowletive SDMS"
        worksheet.oddFooter.right.text = "Page &P of &N"

    # =====================================================
    # INDIVIDUAL STUDENT PROJECT EXCEL EXPORT
    # =====================================================

    def build_student_project_workbook(
        self,
        project_id: UUID,
        student_id: UUID,
        current_user,
    ):
        """Generate an Excel workbook for one project member."""

        project = self._get_project(project_id, current_user)

        member = self.db.scalar(
            select(ProjectMember).where(
                ProjectMember.project_id == project_id,
                ProjectMember.student_id == student_id,
                ProjectMember.left_at.is_(None),
            )
        )

        if not member:
            raise ValueError("Student is not an active member of this project.")

        student = self.db.get(Student, student_id)

        if not student:
            raise ValueError("Student not found.")

        student_name = (
            student.user.full_name
            if student.user
            else "Unknown Student"
        )

        workbook = Workbook()
        workbook.properties.creator = "Knowletive"
        workbook.properties.title = f"Knowletive Student Project Report - {student_name}"
        workbook.properties.subject = "Student project progress and faculty monitoring report"

        # -------------------------------------------------
        # 1. STUDENT DETAILS
        # -------------------------------------------------

        ws = workbook.active
        ws.title = "Student Details"

        ws.append(["Field", "Details"])
        ws.append(["Student Name", student_name])
        ws.append(["Student Email", student.user.email if student.user else ""])
        ws.append(["Student Code", student.student_code])
        ws.append(["Roll Number", student.roll_number])
        ws.append([
            "Guide / Monitoring Faculty",
            project.guide.user.full_name
            if project.guide and project.guide.user
            else "Not assigned",
        ])
        ws.append(["Project Title", project.title])
        ws.append(["Project Type", project.project_type])
        ws.append(["Project Status", project.status])
        ws.append(["Overall Progress", project.progress_percent])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # 2. DAILY WORK LOG
        # -------------------------------------------------

        ws = workbook.create_sheet("Daily Work Log")

        ws.append([
            "Session Date",
            "Revision",
            "Title",
            "Work Done",
            "Prompt / Task",
            "Result",
            "Progress %",
            "Issues Faced",
            "Solutions Applied",
            "Next Day Plan",
            "Status",
            "Submitted At",
        ])

        sessions = self.db.scalars(
            select(ProjectSession)
            .where(
                ProjectSession.project_id == project_id,
                ProjectSession.submitted_by_student_id == student_id,
            )
            .order_by(ProjectSession.session_date.asc())
        ).all()

        for session in sessions:
            ws.append([
                session.session_date,
                session.revision_number,
                session.title,
                session.work_done,
                session.prompt_or_task,
                session.response_or_result,
                session.progress_percent,
                session.issues_faced,
                session.solutions_applied,
                session.next_day_plan,
                session.status,
                session.submitted_at,
            ])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # 3. TASKS & MILESTONES
        # -------------------------------------------------

        ws = workbook.create_sheet("Tasks & Milestones")

        ws.append([
            "Record Type",
            "Title",
            "Description",
            "Priority",
            "Status",
            "Due Date",
            "Completed At",
        ])

        tasks = self.db.scalars(
            select(ProjectTask)
            .where(
                ProjectTask.project_id == project_id,
                ProjectTask.assigned_to_student_id == student_id,
            )
            .order_by(ProjectTask.created_at.asc())
        ).all()

        for task in tasks:
            ws.append([
                "Task",
                task.title,
                task.description,
                task.priority,
                task.status,
                task.due_date,
                task.completed_at,
            ])

        milestones = self.db.scalars(
            select(ProjectMilestone)
            .where(ProjectMilestone.project_id == project_id)
            .order_by(ProjectMilestone.display_order.asc())
        ).all()

        for milestone in milestones:
            ws.append([
                "Project Milestone",
                milestone.title,
                milestone.description,
                None,
                milestone.status,
                milestone.due_date,
                milestone.completed_at,
            ])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # 4. FACULTY FEEDBACK
        # -------------------------------------------------

        ws = workbook.create_sheet("Faculty Feedback")

        ws.append([
            "Review Date",
            "Faculty Reviewer",
            "Revision",
            "Marks Obtained",
            "Maximum Marks",
            "Feedback",
            "Decision",
        ])

        session_ids = [session.id for session in sessions]

        review_query = select(ProjectReview).where(
            ProjectReview.project_id == project_id
        )

        if session_ids:
            review_query = review_query.where(
                or_(
                    ProjectReview.session_id.is_(None),
                    ProjectReview.session_id.in_(session_ids),
                )
            )
        else:
            review_query = review_query.where(
                ProjectReview.session_id.is_(None)
            )

        reviews = self.db.scalars(
            review_query.options(joinedload(ProjectReview.reviewer))
            .order_by(ProjectReview.reviewed_at.asc())
        ).all()

        for review in reviews:
            reviewer = getattr(review, "reviewer", None)
            ws.append([
                review.reviewed_at,
                getattr(reviewer, "full_name", None) or "Not available",
                review.revision_number,
                review.marks_obtained,
                review.max_marks,
                review.feedback,
                review.decision,
            ])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # 5. PROGRESS SUMMARY
        # -------------------------------------------------

        ws = workbook.create_sheet("Progress Summary")

        completed_tasks = sum(
            1 for task in tasks
            if str(task.status).upper() == "COMPLETED"
        )

        ws.append(["Metric", "Value"])
        ws.append(["Student Name", student_name])
        ws.append(["Project Title", project.title])
        ws.append(["Project Progress (%)", project.progress_percent])
        ws.append(["Total Work Sessions", len(sessions)])
        ws.append(["Total Assigned Tasks", len(tasks)])
        ws.append(["Completed Tasks", completed_tasks])
        ws.append(["Total Faculty Reviews", len(reviews)])

        if sessions:
            ws.append([
                "Latest Work Date",
                max(session.session_date for session in sessions),
            ])

        total_marks = sum(
            review.marks_obtained or 0
            for review in reviews
        )

        maximum_marks = sum(
            review.max_marks or 0
            for review in reviews
        )

        ws.append(["Total Marks Obtained", total_marks])
        ws.append(["Total Maximum Marks", maximum_marks])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # RETURN EXCEL FILE
        # -------------------------------------------------
        # ==========================================
        # RETURN EXCEL FILE
        # ==========================================

        output = BytesIO()

        # Remove timezone information before saving.
        for worksheet in workbook.worksheets:
            for row in worksheet.iter_rows():
                for cell in row:
                    value = cell.value

                    if isinstance(value, (datetime, time)):
                        if value.tzinfo is not None and value.utcoffset() is not None:
                            cell.value = value.replace(tzinfo=None)

        workbook.save(output)
        output.seek(0)

        return output



    # =====================================================
    # COMPLETE PROJECT REPORT EXCEL EXPORT
    # =====================================================

    def build_project_report_workbook(
        self,
        project_id: UUID,
        current_user,
    ):
        """Generate a complete Excel report for one project."""

        project = self._get_project(
            project_id,
            current_user,
        )

        workbook = Workbook()
        workbook.properties.creator = "Knowletive"
        workbook.properties.title = f"Knowletive Project Report - {project.title}"
        workbook.properties.subject = "Project development, members, work logs and faculty reviews"

        # -------------------------------------------------
        # 1. PROJECT DETAILS
        # -------------------------------------------------

        ws = workbook.active
        ws.title = "Project Details"

        ws.append(["Field", "Details"])

        ws.append(["Project Title", project.title])
        ws.append(["Project Type", project.project_type])
        ws.append(["Project Status", project.status])
        ws.append(["Description", project.description])
        ws.append(["Objectives", project.objectives])
        ws.append(["Expected Outcome", project.expected_outcome])
        ws.append(["Technology Stack", project.technology_stack])
        ws.append(["Batch", project.batch.name if project.batch else ""])
        ws.append([
            "Faculty Guide",
            (
                project.guide.user.full_name
                if project.guide and project.guide.user
                else "Not Assigned"
            ),
        ])
        ws.append(["Start Date", project.start_date])
        ws.append(["Expected End Date", project.expected_end_date])
        ws.append(["Actual End Date", project.actual_end_date])
        ws.append(["Progress (%)", project.progress_percent])
        ws.append(["Created At", project.created_at])
        ws.append(["Last Updated", project.updated_at])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # 2. PROJECT MEMBERS
        # -------------------------------------------------

        ws = workbook.create_sheet("Project Members")

        ws.append([
            "Student Name",
            "Student Code",
            "Roll Number",
            "Member Role",
            "Project Lead",
            "Joined At",
        ])

        members = self.db.scalars(
            select(ProjectMember)
            .options(
                joinedload(ProjectMember.student)
                .joinedload(Student.user)
            )
            .where(
                ProjectMember.project_id == project_id
            )
            .order_by(ProjectMember.joined_at.asc())
        ).all()

        for member in members:
            student = member.student

            ws.append([
                (
                    student.user.full_name
                    if student and student.user
                    else "Unknown"
                ),
                student.student_code if student else "",
                student.roll_number if student else "",
                member.member_role,
                "Yes" if member.is_lead else "No",
                member.joined_at,
            ])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # 3. DAILY WORK LOGS
        # -------------------------------------------------

        ws = workbook.create_sheet("Daily Work Logs")

        ws.append([
            "Student Name",
            "Session Date",
            "Revision",
            "Title",
            "Work Done",
            "Prompt / Task",
            "Result",
            "Progress (%)",
            "Issues Faced",
            "Solutions Applied",
            "Next Day Plan",
            "Status",
            "Submitted At",
        ])

        sessions = self.db.scalars(
            select(ProjectSession)
            .options(
                joinedload(ProjectSession.submitted_by)
                .joinedload(Student.user)
            )
            .where(
                ProjectSession.project_id == project_id
            )
            .order_by(
                ProjectSession.session_date.asc(),
                ProjectSession.revision_number.asc(),
            )
        ).all()

        for session in sessions:
            student = session.submitted_by

            ws.append([
                (
                    student.user.full_name
                    if student and student.user
                    else "Unknown"
                ),
                session.session_date,
                session.revision_number,
                session.title,
                session.work_done,
                session.prompt_or_task,
                session.response_or_result,
                session.progress_percent,
                session.issues_faced,
                session.solutions_applied,
                session.next_day_plan,
                session.status,
                session.submitted_at,
            ])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # 4. TASKS & MILESTONES
        # -------------------------------------------------

        ws = workbook.create_sheet("Tasks & Milestones")

        ws.append([
            "Record Type",
            "Assigned Student",
            "Title",
            "Description",
            "Priority",
            "Status",
            "Due Date",
            "Completed At",
        ])

        tasks = self.db.scalars(
            select(ProjectTask)
            .options(
                joinedload(ProjectTask.assignee)
                .joinedload(Student.user)
            )
            .where(
                ProjectTask.project_id == project_id
            )
            .order_by(ProjectTask.created_at.asc())
        ).all()

        for task in tasks:
            student = task.assignee

            ws.append([
                "Task",
                (
                    student.user.full_name
                    if student and student.user
                    else "Unassigned"
                ),
                task.title,
                task.description,
                task.priority,
                task.status,
                task.due_date,
                task.completed_at,
            ])

        milestones = self.db.scalars(
            select(ProjectMilestone)
            .where(
                ProjectMilestone.project_id == project_id
            )
            .order_by(ProjectMilestone.display_order.asc())
        ).all()

        for milestone in milestones:
            ws.append([
                "Milestone",
                "",
                milestone.title,
                milestone.description,
                "",
                milestone.status,
                milestone.due_date,
                milestone.completed_at,
            ])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # 5. FACULTY REVIEWS
        # -------------------------------------------------

        ws = workbook.create_sheet("Faculty Reviews")

        ws.append([
            "Review Date",
            "Reviewer",
            "Revision",
            "Marks Obtained",
            "Maximum Marks",
            "Feedback",
            "Decision",
        ])

        reviews = self.db.scalars(
            select(ProjectReview)
            .options(
                joinedload(ProjectReview.reviewer)
            )
            .where(
                ProjectReview.project_id == project_id
            )
            .order_by(ProjectReview.reviewed_at.asc())
        ).all()

        for review in reviews:
            ws.append([
                review.reviewed_at,
                (
                    review.reviewer.full_name
                    if review.reviewer
                    else "Unknown"
                ),
                review.revision_number,
                review.marks_obtained,
                review.max_marks,
                review.feedback,
                review.decision,
            ])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # 6. ISSUES & RESOURCES
        # -------------------------------------------------

        ws = workbook.create_sheet("Issues & Resources")

        ws.append([
            "Record Type",
            "Title",
            "Description",
            "Solution / URL",
            "Type",
            "Status",
            "Created At",
        ])

        issues = self.db.scalars(
            select(ProjectIssue)
            .where(
                ProjectIssue.project_id == project_id
            )
            .order_by(ProjectIssue.created_at.asc())
        ).all()

        for issue in issues:
            ws.append([
                "Issue",
                issue.title,
                issue.description,
                issue.solution,
                "",
                issue.status,
                issue.created_at,
            ])

        resources = self.db.scalars(
            select(ProjectResource)
            .where(
                ProjectResource.project_id == project_id
            )
            .order_by(ProjectResource.created_at.asc())
        ).all()

        for resource in resources:
            ws.append([
                "Resource",
                resource.title,
                resource.description,
                resource.url,
                resource.resource_type,
                "",
                resource.created_at,
            ])

        attachments = self.db.scalars(
            select(ProjectAttachment)
            .where(
                ProjectAttachment.project_id == project_id
            )
            .order_by(ProjectAttachment.created_at.asc())
        ).all()

        for attachment in attachments:
            ws.append([
                "Attachment",
                attachment.original_filename,
                attachment.content_type,
                attachment.storage_path,
                "File",
                "",
                attachment.created_at,
            ])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # 7. PROJECT PROGRESS SUMMARY
        # -------------------------------------------------

        ws = workbook.create_sheet("Progress Summary")

        completed_tasks = sum(
            1 for task in tasks
            if str(task.status).upper() == "COMPLETED"
        )

        completed_milestones = sum(
            1 for milestone in milestones
            if str(milestone.status).upper() == "COMPLETED"
        )

        total_marks = sum(
            review.marks_obtained or 0
            for review in reviews
        )

        maximum_marks = sum(
            review.max_marks or 0
            for review in reviews
        )

        ws.append(["Metric", "Value"])
        ws.append(["Project Title", project.title])
        ws.append(["Project Status", project.status])
        ws.append(["Overall Progress (%)", project.progress_percent])
        ws.append(["Total Students", len(members)])
        ws.append(["Total Work Submissions", len(sessions)])
        ws.append(["Total Tasks", len(tasks)])
        ws.append(["Completed Tasks", completed_tasks])
        ws.append(["Total Milestones", len(milestones)])
        ws.append(["Completed Milestones", completed_milestones])
        ws.append(["Total Faculty Reviews", len(reviews)])
        ws.append(["Total Issues", len(issues)])
        ws.append(["Total Resources", len(resources)])
        ws.append(["Total Attachments", len(attachments)])
        ws.append(["Total Marks Obtained", total_marks])
        ws.append(["Total Maximum Marks", maximum_marks])

        self._format_excel_sheet(ws)

        # -------------------------------------------------
        # RETURN EXCEL FILE
        # -------------------------------------------------

        output = BytesIO()

        for worksheet in workbook.worksheets:
            for row in worksheet.iter_rows():
                for cell in row:
                    value = cell.value

                    if isinstance(value, (datetime, time)):
                        if (
                            value.tzinfo is not None
                            and value.utcoffset() is not None
                        ):
                            cell.value = value.replace(tzinfo=None)

        workbook.save(output)
        output.seek(0)

        return output


    # =====================================================
    # BATCH COMBINED STUDENT EXCEL EXPORT
    # =====================================================

    def build_batch_combined_workbook(
        self,
        batch_id: UUID,
        current_user,
    ):
        """Generate one workbook containing a summary and one sheet per active batch student."""

        batch = self._get_batch(batch_id)
        self._check_batch_access(batch.id, self._now_date(), current_user)

        projects = self.db.scalars(
            select(Project)
            .where(Project.batch_id == batch.id)
            .order_by(Project.title.asc())
        ).all()
        project_ids = [project.id for project in projects]

        today = self._now_date()
        students = self.db.scalars(
            select(Student)
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id == Student.id,
            )
            .options(joinedload(Student.user))
            .where(
                StudentEnrollment.batch_id == batch.id,
                StudentEnrollment.academic_year_id == batch.academic_year_id,
                StudentEnrollment.status == "ACTIVE",
                Student.status == "ACTIVE",
                or_(
                    StudentEnrollment.start_date.is_(None),
                    StudentEnrollment.start_date <= today,
                ),
                or_(
                    StudentEnrollment.end_date.is_(None),
                    StudentEnrollment.end_date >= today,
                ),
            )
            .distinct()
            .order_by(Student.student_code.asc())
        ).unique().all()

        all_sessions = []
        all_tasks = []
        all_reviews = []
        all_milestones = []

        if project_ids:
            all_sessions = self.db.scalars(
                select(ProjectSession).where(
                    ProjectSession.project_id.in_(project_ids)
                )
            ).all()
            all_tasks = self.db.scalars(
                select(ProjectTask).where(
                    ProjectTask.project_id.in_(project_ids)
                )
            ).all()
            all_reviews = self.db.scalars(
                select(ProjectReview)
                .options(joinedload(ProjectReview.reviewer))
                .where(ProjectReview.project_id.in_(project_ids))
            ).all()
            all_milestones = self.db.scalars(
                select(ProjectMilestone).where(
                    ProjectMilestone.project_id.in_(project_ids)
                )
            ).all()

        completed_tasks = sum(
            1 for task in all_tasks
            if str(task.status).upper() == "COMPLETED"
        )
        completed_milestones = sum(
            1 for item in all_milestones
            if str(item.status).upper() == "COMPLETED"
        )
        active_members = self.db.scalars(
            select(ProjectMember).where(
                ProjectMember.project_id.in_(project_ids),
                ProjectMember.left_at.is_(None),
            )
        ).all() if project_ids else []

        workbook = Workbook()
        workbook.properties.creator = "Knowletive"
        workbook.properties.title = f"Knowletive Batch Project Report - {batch.name}"
        workbook.properties.subject = "Batch-wide student project performance and work history"
        summary = workbook.active
        summary.title = "Batch Summary"
        summary.append(["Metric", "Value"])
        summary.append(["Batch Name", batch.name])
        summary.append(["Batch Code", batch.code])
        summary.append(["Total Active Students", len(students)])
        summary.append(["Total Projects", len(projects)])
        summary.append(["Total Active Project Memberships", len(active_members)])
        summary.append(["Total Work Submissions", len(all_sessions)])
        summary.append(["Total Tasks", len(all_tasks)])
        summary.append(["Completed Tasks", completed_tasks])
        summary.append(["Total Milestones", len(all_milestones)])
        summary.append(["Completed Milestones", completed_milestones])
        summary.append(["Total Faculty Reviews", len(all_reviews)])
        summary.append([
            "Average Project Progress (%)",
            round(
                sum(project.progress_percent or 0 for project in projects)
                / len(projects),
                2,
            ) if projects else 0,
        ])
        self._format_excel_sheet(summary, auto_filter=False)

        project_by_id = {project.id: project for project in projects}
        used_sheet_names = {"Batch Summary"}

        def make_sheet_name(student, index):
            raw_name = (
                student.user.full_name
                if student.user and student.user.full_name
                else f"Student {index}"
            )
            cleaned = "".join(
                "_" if char in r'[]:*?/\\' else char
                for char in str(raw_name)
            ).strip().strip("'")
            base = cleaned[:31] or f"Student {index}"
            candidate = base
            suffix = 1
            while candidate.casefold() in used_sheet_names:
                suffix_text = f"_{suffix}"
                candidate = f"{base[:31 - len(suffix_text)]}{suffix_text}"
                suffix += 1
            used_sheet_names.add(candidate.casefold())
            return candidate

        for index, student in enumerate(students, start=1):
            student_name = (
                student.user.full_name
                if student.user and student.user.full_name
                else "Unknown Student"
            )

            memberships = self.db.scalars(
                select(ProjectMember)
                .where(
                    ProjectMember.student_id == student.id,
                    ProjectMember.project_id.in_(project_ids),
                    ProjectMember.left_at.is_(None),
                )
                .order_by(ProjectMember.joined_at.asc())
            ).all() if project_ids else []

            student_project_ids = list(dict.fromkeys(
                member.project_id for member in memberships
            ))
            student_projects = [
                project_by_id[pid]
                for pid in student_project_ids
                if pid in project_by_id
            ]

            student_sessions = [
                session for session in all_sessions
                if session.project_id in student_project_ids
                and session.submitted_by_student_id == student.id
            ]
            session_ids = [session.id for session in student_sessions]
            student_tasks = [
                task for task in all_tasks
                if task.project_id in student_project_ids
                and task.assigned_to_student_id == student.id
            ]
            student_milestones = [
                item for item in all_milestones
                if item.project_id in student_project_ids
            ]
            student_reviews = [
                review for review in all_reviews
                if review.project_id in student_project_ids
                and (
                    review.session_id is None
                    or review.session_id in session_ids
                )
            ]

            ws = workbook.create_sheet(make_sheet_name(student, index))
            ws.append([
                "Record Type", "Project", "Date", "Title / Metric",
                "Details", "Status", "Progress (%)", "Marks",
            ])
            ws.append([
                "Student Profile", "", "", "Student Name",
                student_name, "", "", "",
            ])
            ws.append([
                "Student Profile", "", "", "Student Email",
                student.user.email if student.user else "", "", "", "",
            ])
            ws.append([
                "Student Profile", "", "", "Student Code",
                student.student_code, "", "", "",
            ])
            ws.append([
                "Student Profile", "", "", "Roll Number",
                student.roll_number, "", "", "",
            ])
            ws.append([
                "Student Profile", "", "", "Batch",
                batch.name, "", "", "",
            ])
            ws.append([
                "Student Summary", "", "", "Total Projects",
                len(student_projects), "", "", "",
            ])
            ws.append([
                "Student Summary", "", "", "Work Submissions",
                len(student_sessions), "", "", "",
            ])
            ws.append([
                "Student Summary", "", "", "Assigned Tasks",
                len(student_tasks), "", "", "",
            ])
            ws.append([
                "Student Summary", "", "", "Completed Tasks",
                sum(
                    1 for task in student_tasks
                    if str(task.status).upper() == "COMPLETED"
                ), "", "", "",
            ])
            ws.append([
                "Student Summary", "", "", "Faculty Reviews",
                len(student_reviews), "", "", "",
            ])

            for project in student_projects:
                ws.append([
                    "Project",
                    project.title,
                    project.start_date,
                    "Project Details",
                    (
                        f"Type: {project.project_type}; "
                        f"Guide: {project.guide.user.full_name if project.guide and project.guide.user else 'Not assigned'}"
                    ),
                    project.status,
                    project.progress_percent,
                    "",
                ])

            for session in sorted(
                student_sessions,
                key=lambda item: (item.session_date, item.revision_number),
            ):
                project = project_by_id.get(session.project_id)
                ws.append([
                    "Daily Work Log",
                    project.title if project else "",
                    session.session_date,
                    session.title,
                    (
                        f"Work: {session.work_done or ''}\n"
                        f"Prompt/Task: {session.prompt_or_task or ''}\n"
                        f"Result: {session.response_or_result or ''}\n"
                        f"Issues: {session.issues_faced or ''}\n"
                        f"Solutions: {session.solutions_applied or ''}\n"
                        f"Next plan: {session.next_day_plan or ''}"
                    ),
                    session.status,
                    session.progress_percent,
                    "",
                ])

            for task in student_tasks:
                project = project_by_id.get(task.project_id)
                ws.append([
                    "Task",
                    project.title if project else "",
                    task.due_date,
                    task.title,
                    task.description,
                    task.status,
                    "",
                    "",
                ])

            for milestone in student_milestones:
                project = project_by_id.get(milestone.project_id)
                ws.append([
                    "Project Milestone",
                    project.title if project else "",
                    milestone.due_date,
                    milestone.title,
                    milestone.description,
                    milestone.status,
                    "",
                    "",
                ])

            for review in student_reviews:
                project = project_by_id.get(review.project_id)
                ws.append([
                    "Faculty Feedback",
                    project.title if project else "",
                    review.reviewed_at,
                    f"Revision {review.revision_number}",
                    review.feedback,
                    review.decision,
                    "",
                    (
                        f"{review.marks_obtained}/{review.max_marks}"
                        if review.marks_obtained is not None
                        and review.max_marks is not None
                        else ""
                    ),
                ])

            self._format_excel_sheet(ws)

        output = BytesIO()
        for worksheet in workbook.worksheets:
            for row in worksheet.iter_rows():
                for cell in row:
                    value = cell.value
                    if isinstance(value, (datetime, time)):
                        if value.tzinfo is not None and value.utcoffset() is not None:
                            cell.value = value.replace(tzinfo=None)

        workbook.save(output)
        output.seek(0)
        return output

