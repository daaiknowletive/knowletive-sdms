import calendar
from datetime import date, datetime, time as dt_time, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
import threading
import time
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.roles import RoleCode
from app.models.attendance import AttendanceRecord, AttendanceSession
from app.models.identity import User
from app.models.leaderboard import StudentLeaderboardSnapshot
from app.models.organization import (
    AcademicYear,
    Batch,
    Course,
    EducationalInstitution,
)
from app.models.people import (
    CollegeFacultyBatchAccess,
    ExternalFacultyInstitutionAssignment,
    ExternalFacultyStudentAccess,
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEducationRecord,
    StudentEnrollment,
)
from app.models.project_development import Project, ProjectMember, ProjectReview
from app.models.scoring import ScoringPeriod, StudentScore
from app.models.work_submissions import WorkAssignment, WorkSubmission
from app.repositories.attendance_repository import AttendanceRepository


WEIGHT_ATTENDANCE = 0.20
WEIGHT_ASSIGNMENT = 0.25
WEIGHT_ASSESSMENT = 0.30
WEIGHT_PROJECT = 0.25

_CACHE_LOCK = threading.Lock()
_LEADERBOARD_CACHE: dict[tuple, tuple[float, dict]] = {}
_CACHE_TTL_SECONDS = 5.0


def invalidate_leaderboard_cache() -> None:
    """Clear in-memory leaderboard cache entries."""
    with _CACHE_LOCK:
        _LEADERBOARD_CACHE.clear()


class LeaderboardService:
    """Centralized real-time weighted academic leaderboard service across portals."""

    def __init__(self, db: Session):
        self.db = db

    @staticmethod
    def _role(user: User) -> str:
        if user.role is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User role is not configured.",
            )
        return user.role.code.upper()

    @staticmethod
    def _is_admin(user: User) -> bool:
        return LeaderboardService._role(user) in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }

    def _get_active_student(self, user: User) -> Student:
        if self._role(user) != RoleCode.STUDENT.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only active students can access student leaderboard rank.",
            )
        student = (
            self.db.query(Student)
            .filter(Student.user_id == user.id, Student.status == "ACTIVE")
            .first()
        )
        if student is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Active student profile not found.",
            )
        return student

    def _get_student_enrollments(self, student_id: UUID):
        today = date.today()
        return (
            self.db.query(StudentEnrollment, Batch, Course, AcademicYear)
            .join(Batch, Batch.id == StudentEnrollment.batch_id)
            .join(Course, Course.id == Batch.course_id)
            .join(AcademicYear, AcademicYear.id == Batch.academic_year_id)
            .filter(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.status == "ACTIVE",
                Batch.is_active.is_(True),
                (
                    StudentEnrollment.start_date.is_(None)
                    | (StudentEnrollment.start_date <= today)
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (StudentEnrollment.end_date >= today)
                ),
            )
            .order_by(StudentEnrollment.enrollment_date.desc(), Batch.name.asc())
            .all()
        )

    def _get_faculty_batch_ids(self, current_user: User) -> list[UUID]:
        today = date.today()
        faculty = (
            self.db.query(Faculty)
            .filter(
                Faculty.user_id == current_user.id,
                Faculty.is_active.is_(True),
            )
            .first()
        )
        if faculty is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Active faculty profile not found.",
            )
        rows = (
            self.db.query(FacultyBatchAssignment.batch_id)
            .join(Batch, Batch.id == FacultyBatchAssignment.batch_id)
            .filter(
                FacultyBatchAssignment.faculty_id == faculty.id,
                FacultyBatchAssignment.is_active.is_(True),
                Batch.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= today)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= today)
                ),
            )
            .distinct()
            .all()
        )
        return [row[0] for row in rows]

    def _get_college_faculty_access(
        self,
        user_id: UUID,
    ) -> tuple[set[UUID], set[UUID], set[UUID]]:
        """
        Return (batch_grant_ids, explicit_student_grant_ids, assigned_institution_ids)
        combining batch-level and institution-scoped external student grants.
        """
        today = date.today()

        batch_grant_ids = {
            row[0]
            for row in (
                self.db.query(CollegeFacultyBatchAccess.batch_id)
                .join(Batch, Batch.id == CollegeFacultyBatchAccess.batch_id)
                .filter(
                    CollegeFacultyBatchAccess.user_id == user_id,
                    CollegeFacultyBatchAccess.is_active.is_(True),
                    CollegeFacultyBatchAccess.revoked_at.is_(None),
                    Batch.is_active.is_(True),
                )
                .distinct()
                .all()
            )
        }

        assigned_institution_ids = {
            row[0]
            for row in (
                self.db.query(ExternalFacultyInstitutionAssignment.institution_id)
                .join(
                    EducationalInstitution,
                    EducationalInstitution.id
                    == ExternalFacultyInstitutionAssignment.institution_id,
                )
                .filter(
                    ExternalFacultyInstitutionAssignment.user_id == user_id,
                    ExternalFacultyInstitutionAssignment.is_active.is_(True),
                    EducationalInstitution.is_active.is_(True),
                    (
                        ExternalFacultyInstitutionAssignment.assigned_from.is_(None)
                        | (ExternalFacultyInstitutionAssignment.assigned_from <= today)
                    ),
                    (
                        ExternalFacultyInstitutionAssignment.assigned_until.is_(None)
                        | (ExternalFacultyInstitutionAssignment.assigned_until >= today)
                    ),
                )
                .distinct()
                .all()
            )
        }

        explicit_student_grant_ids: set[UUID] = set()
        if assigned_institution_ids:
            ext_rows = (
                self.db.query(ExternalFacultyStudentAccess.student_id)
                .join(
                    StudentEducationRecord,
                    StudentEducationRecord.student_id
                    == ExternalFacultyStudentAccess.student_id,
                )
                .filter(
                    ExternalFacultyStudentAccess.user_id == user_id,
                    ExternalFacultyStudentAccess.is_active.is_(True),
                    ExternalFacultyStudentAccess.revoked_at.is_(None),
                    ExternalFacultyStudentAccess.access_scope == "READ_ONLY",
                    (
                        ExternalFacultyStudentAccess.valid_from.is_(None)
                        | (ExternalFacultyStudentAccess.valid_from <= today)
                    ),
                    (
                        ExternalFacultyStudentAccess.valid_until.is_(None)
                        | (ExternalFacultyStudentAccess.valid_until >= today)
                    ),
                    StudentEducationRecord.is_current.is_(True),
                    StudentEducationRecord.institution_id.in_(assigned_institution_ids),
                )
                .distinct()
                .all()
            )
            explicit_student_grant_ids = {row[0] for row in ext_rows}

        return batch_grant_ids, explicit_student_grant_ids, assigned_institution_ids

    def _resolve_period_window(
        self,
        *,
        period_type: str | None,
        month: str | None,
        semester: str | None,
        academic_year_id: UUID | None,
        date_from: date | None,
        date_to: date | None,
    ) -> tuple[str, date | None, date | None, str]:
        normalized = (period_type or "OVERALL").strip().upper()
        if normalized == "OVERALL" and (date_from is not None or date_to is not None):
            normalized = "CUSTOM"

        if normalized not in {"OVERALL", "MONTHLY", "SEMESTER", "CUSTOM"}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid period_type. Choose OVERALL, MONTHLY, SEMESTER, or CUSTOM.",
            )

        if date_from is not None and date_to is not None and date_to < date_from:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="date_to must be on or after date_from.",
            )

        if normalized == "OVERALL":
            return "OVERALL", None, None, "Overall Academic Performance"

        if normalized == "MONTHLY":
            if month and month.strip():
                try:
                    parsed = datetime.strptime(month.strip(), "%Y-%m")
                    year_num, month_num = parsed.year, parsed.month
                except ValueError:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="month must follow YYYY-MM format.",
                    )
            else:
                today = date.today()
                year_num, month_num = today.year, today.month
            last_day = calendar.monthrange(year_num, month_num)[1]
            start_d = date(year_num, month_num, 1)
            end_d = date(year_num, month_num, last_day)
            return "MONTHLY", start_d, end_d, f"Monthly · {start_d.strftime('%B %Y')}"

        if normalized == "SEMESTER":
            ay: AcademicYear | None = None
            if academic_year_id is not None:
                ay = (
                    self.db.query(AcademicYear)
                    .filter(AcademicYear.id == academic_year_id)
                    .first()
                )
                if ay is None:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="Academic year not found.",
                    )
            else:
                ay = (
                    self.db.query(AcademicYear)
                    .filter(AcademicYear.is_current.is_(True))
                    .first()
                )

            if ay is not None:
                ay_start, ay_end, ay_name = ay.start_date, ay.end_date, ay.name
            else:
                cur_year = date.today().year
                ay_start = date(cur_year, 1, 1)
                ay_end = date(cur_year, 12, 31)
                ay_name = str(cur_year)

            mid = ay_start + timedelta(days=(ay_end - ay_start).days // 2)
            raw_sem = (semester or "").strip().upper()
            if not raw_sem:
                sem_code = "SEM_1" if date.today() <= mid else "SEM_2"
            elif raw_sem in {"SEM_1", "1", "FIRST", "SEMESTER_1"}:
                sem_code = "SEM_1"
            elif raw_sem in {"SEM_2", "2", "SECOND", "SEMESTER_2"}:
                sem_code = "SEM_2"
            elif raw_sem in {"FULL", "ALL", "YEAR"}:
                sem_code = "FULL"
            else:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid semester. Choose SEM_1, SEM_2, or FULL.",
                )

            if sem_code == "SEM_1":
                return "SEMESTER", ay_start, mid, f"Semester 1 · {ay_name}"
            if sem_code == "SEM_2":
                sem2_start = min(ay_end, mid + timedelta(days=1))
                return "SEMESTER", sem2_start, ay_end, f"Semester 2 · {ay_name}"
            return "SEMESTER", ay_start, ay_end, f"Academic Year · {ay_name}"

        # CUSTOM
        if date_from is None and date_to is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Provide date_from or date_to for custom date range filtering.",
            )
        from_txt = date_from.strftime("%d %b %Y") if date_from else "Start"
        to_txt = date_to.strftime("%d %b %Y") if date_to else "Present"
        return "CUSTOM", date_from, date_to, f"{from_txt} – {to_txt}"

    def _resolve_scope(
        self,
        current_user: User,
        requested_scope_type: str | None,
        requested_scope_id: UUID | None,
        *,
        course_id: UUID | None = None,
        batch_id: UUID | None = None,
        academic_year_id: UUID | None = None,
        institution_id: UUID | None = None,
        department: str | None = None,
    ) -> dict:
        role = self._role(current_user)
        normalized_scope = (requested_scope_type or "").strip().upper()

        if role == RoleCode.STUDENT.value:
            scope_choice = normalized_scope or "BATCH"
            if scope_choice != "BATCH":
                if scope_choice in {"INSTITUTE", "ASSIGNED", "COLLEGE", "ALL"}:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Leaderboard rankings display only students from your enrolled batch.",
                    )
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid leaderboard scope. Choose BATCH.",
                )
            if (
                institution_id is not None
                or (department and department.strip())
                or course_id is not None
            ):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Students cannot query cross-institutional or administrative filters.",
                )

            student = self._get_active_student(current_user)
            enrollments = self._get_student_enrollments(student.id)
            if academic_year_id is not None:
                enrolled_ay_ids = {ay.id for _, _, _, ay in enrollments}
                if academic_year_id not in enrolled_ay_ids:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Students can view academic periods only for their enrolled academic years.",
                    )
            if not enrollments:
                return {
                    "viewer_role": role,
                    "scope_type": "BATCH",
                    "scope_id": UUID(int=0),
                    "scope_label": "No active batch",
                    "authorized_batch_ids": [],
                    "batch_ids": [],
                    "allowed_student_ids": None,
                    "available_scopes": [],
                    "student": student,
                    "assigned_institution_ids": set(),
                }

            available_scopes: list[dict] = []
            enrolled_batch_map: dict[UUID, tuple[Batch, Course]] = {}

            for _, batch, course, _ in enrollments:
                if batch.id not in enrolled_batch_map:
                    enrolled_batch_map[batch.id] = (batch, course)
                    available_scopes.append(
                        {
                            "scope_type": "BATCH",
                            "scope_id": batch.id,
                            "label": batch.name,
                        }
                    )

            target_id = batch_id or requested_scope_id
            if target_id is not None:
                if target_id not in enrolled_batch_map:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="You can view leaderboards only for your enrolled batches.",
                    )
                target_batch, _ = enrolled_batch_map[target_id]
            else:
                target_batch = enrollments[0][1]

            return {
                "viewer_role": role,
                "scope_type": "BATCH",
                "scope_id": target_batch.id,
                "scope_label": target_batch.name,
                "authorized_batch_ids": [target_batch.id],
                "batch_ids": [target_batch.id],
                "allowed_student_ids": None,
                "available_scopes": available_scopes,
                "student": student,
                "assigned_institution_ids": set(),
            }

        if role == RoleCode.FACULTY.value:
            scope_choice = normalized_scope or ("BATCH" if requested_scope_id else "ASSIGNED")
            if scope_choice not in {"ASSIGNED", "BATCH"}:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Faculty can view leaderboards only for their assigned batches.",
                )

            authorized_batch_ids = self._get_faculty_batch_ids(current_user)
            return self._finalize_management_scope(
                viewer_role=role,
                scope_choice=scope_choice,
                requested_scope_id=requested_scope_id,
                default_label="Assigned Students Leaderboard",
                authorized_batch_ids=authorized_batch_ids,
                allowed_student_ids=None,
                assigned_institution_ids=set(),
                course_id=course_id,
                batch_id=batch_id,
                academic_year_id=academic_year_id,
                institution_id=institution_id,
                department=department,
                strict_batch_forbidden=True,
            )

        if role == RoleCode.COLLEGE_FACULTY.value:
            scope_choice = normalized_scope or ("BATCH" if requested_scope_id else "COLLEGE")
            if scope_choice not in {"COLLEGE", "BATCH", "INSTITUTE"}:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid leaderboard scope for College Faculty.",
                )

            batch_grant_ids, ext_student_ids, assigned_inst_ids = (
                self._get_college_faculty_access(current_user.id)
            )
            today = date.today()
            ext_batch_ids: set[UUID] = set()
            if ext_student_ids:
                ext_batch_ids = {
                    row[0]
                    for row in (
                        self.db.query(StudentEnrollment.batch_id)
                        .join(Batch, Batch.id == StudentEnrollment.batch_id)
                        .filter(
                            StudentEnrollment.student_id.in_(ext_student_ids),
                            StudentEnrollment.status == "ACTIVE",
                            Batch.is_active.is_(True),
                            (
                                StudentEnrollment.start_date.is_(None)
                                | (StudentEnrollment.start_date <= today)
                            ),
                            (
                                StudentEnrollment.end_date.is_(None)
                                | (StudentEnrollment.end_date >= today)
                            ),
                        )
                        .distinct()
                        .all()
                    )
                }

            all_authorized_batch_ids = list(batch_grant_ids | ext_batch_ids)
            # If user also has batch_grant_ids, allow all students in those batches + explicit ext_student_ids
            allowed_student_ids: set[UUID] | None = None
            if ext_student_ids and not batch_grant_ids:
                allowed_student_ids = ext_student_ids
            elif ext_student_ids and batch_grant_ids:
                batch_member_ids = {
                    row[0]
                    for row in (
                        self.db.query(StudentEnrollment.student_id)
                        .filter(
                            StudentEnrollment.batch_id.in_(batch_grant_ids),
                            StudentEnrollment.status == "ACTIVE",
                        )
                        .distinct()
                        .all()
                    )
                }
                allowed_student_ids = batch_member_ids | ext_student_ids

            return self._finalize_management_scope(
                viewer_role=role,
                scope_choice=scope_choice,
                requested_scope_id=requested_scope_id,
                default_label="College-Wide Student Leaderboard",
                authorized_batch_ids=all_authorized_batch_ids,
                allowed_student_ids=allowed_student_ids,
                assigned_institution_ids=assigned_inst_ids,
                course_id=course_id,
                batch_id=batch_id,
                academic_year_id=academic_year_id,
                institution_id=institution_id,
                department=department,
                strict_batch_forbidden=True,
            )

        if self._is_admin(current_user):
            scope_choice = normalized_scope or (
                "BATCH" if requested_scope_id else "ALL"
            )
            if scope_choice not in {"ALL", "INSTITUTE", "COLLEGE", "BATCH", "ASSIGNED"}:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid leaderboard scope.",
                )
            all_active_batch_ids = [
                row[0]
                for row in self.db.query(Batch.id).filter(Batch.is_active.is_(True)).all()
            ]
            return self._finalize_management_scope(
                viewer_role=RoleCode.SUPER_ADMIN.value,
                scope_choice=scope_choice,
                requested_scope_id=requested_scope_id,
                default_label="Institution-Wide Leaderboard",
                authorized_batch_ids=all_active_batch_ids,
                allowed_student_ids=None,
                assigned_institution_ids=set(),
                course_id=course_id,
                batch_id=batch_id,
                academic_year_id=academic_year_id,
                institution_id=institution_id,
                department=department,
                strict_batch_forbidden=False,
            )

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to view the student leaderboard.",
        )

    def _finalize_management_scope(
        self,
        *,
        viewer_role: str,
        scope_choice: str,
        requested_scope_id: UUID | None,
        default_label: str,
        authorized_batch_ids: list[UUID],
        allowed_student_ids: set[UUID] | None,
        assigned_institution_ids: set[UUID],
        course_id: UUID | None,
        batch_id: UUID | None,
        academic_year_id: UUID | None,
        institution_id: UUID | None,
        department: str | None = None,
        strict_batch_forbidden: bool,
    ) -> dict:
        authorized_set = set(authorized_batch_ids)

        if authorized_batch_ids:
            batch_rows = (
                self.db.query(Batch, Course, AcademicYear)
                .join(Course, Course.id == Batch.course_id)
                .join(AcademicYear, AcademicYear.id == Batch.academic_year_id)
                .filter(Batch.id.in_(authorized_batch_ids), Batch.is_active.is_(True))
                .order_by(Batch.name.asc())
                .all()
            )
        else:
            batch_rows = []

        batch_meta = {b.id: (b, c, ay) for b, c, ay in batch_rows}
        available_scopes: list[dict] = [
            {
                "scope_type": "BATCH",
                "scope_id": b.id,
                "label": f"{b.name} ({c.name})",
            }
            for b, c, _ in batch_rows
        ]

        target_batch_id = batch_id or (
            requested_scope_id if scope_choice == "BATCH" else None
        )
        target_course_id = course_id or (
            requested_scope_id if scope_choice == "INSTITUTE" else None
        )

        if target_batch_id is not None:
            if target_batch_id not in authorized_set:
                if strict_batch_forbidden:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="You are not authorized to access this batch leaderboard.",
                    )
                exists = (
                    self.db.query(Batch.id)
                    .filter(Batch.id == target_batch_id, Batch.is_active.is_(True))
                    .first()
                )
                if exists is None:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="Batch not found.",
                    )
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You are not authorized to access this batch leaderboard.",
                )

        if target_course_id is not None and not strict_batch_forbidden:
            course_exists = (
                self.db.query(Course.id).filter(Course.id == target_course_id).first()
            )
            if course_exists is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Course not found.",
                )

        if institution_id is not None and viewer_role in {
            RoleCode.FACULTY.value,
            RoleCode.COLLEGE_FACULTY.value,
        }:
            permitted_inst_ids = set(assigned_institution_ids)
            if authorized_batch_ids:
                stu_inst_rows = (
                    self.db.query(StudentEducationRecord.institution_id)
                    .join(
                        StudentEnrollment,
                        StudentEnrollment.student_id == StudentEducationRecord.student_id,
                    )
                    .filter(
                        StudentEnrollment.batch_id.in_(authorized_batch_ids),
                        StudentEnrollment.status == "ACTIVE",
                        StudentEducationRecord.is_current.is_(True),
                    )
                    .distinct()
                    .all()
                )
                permitted_inst_ids.update(row[0] for row in stu_inst_rows)
            if institution_id not in permitted_inst_ids:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You are not authorized to view rankings for this institution.",
                )

        candidate_rows = [
            (b, c, ay)
            for b, c, ay in batch_rows
            if (target_course_id is None or c.id == target_course_id)
            and (academic_year_id is None or ay.id == academic_year_id)
        ]

        # Enforce strict single-batch leaderboard: never mix students from different batches.
        if target_batch_id is None and candidate_rows:
            candidate_ids = [b.id for b, _, _ in candidate_rows]
            today = date.today()
            pop_q = (
                self.db.query(StudentEnrollment.batch_id)
                .join(Student, Student.id == StudentEnrollment.student_id)
                .join(User, User.id == Student.user_id)
                .filter(
                    StudentEnrollment.batch_id.in_(candidate_ids),
                    StudentEnrollment.status == "ACTIVE",
                    Student.status == "ACTIVE",
                    User.is_active.is_(True),
                    (
                        StudentEnrollment.start_date.is_(None)
                        | (StudentEnrollment.start_date <= today)
                    ),
                    (
                        StudentEnrollment.end_date.is_(None)
                        | (StudentEnrollment.end_date >= today)
                    ),
                )
            )
            if allowed_student_ids is not None:
                pop_q = pop_q.filter(Student.id.in_(allowed_student_ids))
            clean_dept = department.strip() if department and department.strip() else None
            if institution_id is not None or clean_dept is not None:
                pop_q = pop_q.join(
                    StudentEducationRecord,
                    StudentEducationRecord.student_id == Student.id,
                ).filter(StudentEducationRecord.is_current.is_(True))
                if institution_id is not None:
                    pop_q = pop_q.filter(
                        StudentEducationRecord.institution_id == institution_id
                    )
                if clean_dept is not None:
                    pop_q = pop_q.filter(
                        func.lower(func.trim(StudentEducationRecord.department))
                        == clean_dept.lower()
                    )
            populated_set = {row[0] for row in pop_q.distinct().all()}
            chosen = next(
                (b.id for b, _, _ in candidate_rows if b.id in populated_set),
                candidate_rows[0][0].id,
            )
            target_batch_id = chosen

        filtered_batch_ids: list[UUID] = []
        if target_batch_id is not None and target_batch_id in batch_meta:
            b, c, ay = batch_meta[target_batch_id]
            matches_course = target_course_id is None or c.id == target_course_id
            matches_ay = academic_year_id is None or ay.id == academic_year_id
            if matches_course and matches_ay:
                filtered_batch_ids = [b.id]

        if target_batch_id is not None and target_batch_id in batch_meta:
            b, _, _ = batch_meta[target_batch_id]
            resolved_scope_type = "BATCH"
            resolved_scope_id = b.id
            scope_label = b.name
        else:
            resolved_scope_type = "BATCH"
            resolved_scope_id = UUID(int=0)
            scope_label = default_label

        return {
            "viewer_role": viewer_role,
            "scope_type": resolved_scope_type,
            "scope_id": resolved_scope_id,
            "scope_label": scope_label,
            "authorized_batch_ids": authorized_batch_ids,
            "selected_course_id": target_course_id,
            "selected_academic_year_id": academic_year_id,
            "batch_ids": filtered_batch_ids,
            "allowed_student_ids": allowed_student_ids,
            "available_scopes": available_scopes,
            "student": None,
            "assigned_institution_ids": assigned_institution_ids,
        }

    def _aggregate_assignment_percentages(
        self,
        student_ids: list[UUID],
        batch_ids: list[UUID],
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> dict[UUID, float]:
        """Calculate Daily Work submission percentages strictly from WorkSubmission."""
        if not student_ids or not batch_ids:
            return {}

        filters = [
            WorkSubmission.student_id.in_(student_ids),
            WorkAssignment.batch_id.in_(batch_ids),
            WorkAssignment.status.in_(("PUBLISHED", "CLOSED")),
            WorkAssignment.max_marks > 0,
            WorkSubmission.status == "EVALUATED",
            WorkSubmission.marks_obtained.is_not(None),
        ]
        if start_date is not None:
            filters.append(
                WorkSubmission.submitted_at
                >= datetime.combine(start_date, dt_time.min, tzinfo=timezone.utc)
            )
        if end_date is not None:
            filters.append(
                WorkSubmission.submitted_at
                <= datetime.combine(end_date, dt_time.max, tzinfo=timezone.utc)
            )

        work_rows = (
            self.db.query(
                WorkSubmission.student_id,
                WorkSubmission.assignment_id,
                WorkSubmission.marks_obtained,
                WorkAssignment.max_marks,
            )
            .join(WorkAssignment, WorkAssignment.id == WorkSubmission.assignment_id)
            .filter(*filters)
            .order_by(
                WorkSubmission.student_id.asc(),
                WorkSubmission.assignment_id.asc(),
                WorkSubmission.attempt_number.desc(),
                WorkSubmission.evaluated_at.desc().nullslast(),
            )
            .all()
        )

        totals: dict[UUID, list[Decimal]] = {}
        seen_work: set[tuple[UUID, UUID]] = set()
        for stu_id, asgn_id, marks, max_marks in work_rows:
            if (stu_id, asgn_id) in seen_work:
                continue
            seen_work.add((stu_id, asgn_id))
            max_val = Decimal(str(max_marks))
            if max_val <= 0:
                continue
            obtained = min(max_val, max(Decimal("0"), Decimal(str(marks))))
            acc = totals.setdefault(stu_id, [Decimal("0"), Decimal("0")])
            acc[0] += obtained
            acc[1] += max_val

        return {
            stu_id: float(
                ((acc[0] / acc[1]) * Decimal("100")).quantize(
                    Decimal("0.1"),
                    rounding=ROUND_HALF_UP,
                )
            )
            for stu_id, acc in totals.items()
            if acc[1] > 0
        }

    def _aggregate_assessment_percentages(
        self,
        student_ids: list[UUID],
        batch_ids: list[UUID],
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> dict[UUID, float]:
        if not student_ids or not batch_ids:
            return {}

        filters = [
            StudentScore.student_id.in_(student_ids),
            StudentScore.status == "PUBLISHED",
            ScoringPeriod.batch_id.in_(batch_ids),
        ]
        if start_date is not None:
            filters.append(ScoringPeriod.end_date >= start_date)
        if end_date is not None:
            filters.append(ScoringPeriod.start_date <= end_date)

        rows = (
            self.db.query(StudentScore.student_id, StudentScore.total_score)
            .join(ScoringPeriod, ScoringPeriod.id == StudentScore.period_id)
            .filter(*filters)
            .all()
        )

        acc: dict[UUID, list[float]] = {}
        for stu_id, total_score in rows:
            bucket = acc.setdefault(stu_id, [0.0, 0.0])
            bucket[0] += max(0.0, min(100.0, float(total_score)))
            bucket[1] += 1.0

        return {
            stu_id: round(bucket[0] / bucket[1], 1)
            for stu_id, bucket in acc.items()
            if bucket[1] > 0
        }

    def _aggregate_project_percentages(
        self,
        student_ids: list[UUID],
        batch_ids: list[UUID],
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> dict[UUID, float]:
        if not student_ids or not batch_ids:
            return {}

        filters = [
            Project.batch_id.in_(batch_ids),
            ProjectMember.student_id.in_(student_ids),
            ProjectMember.left_at.is_(None),
            ProjectReview.marks_obtained.is_not(None),
            ProjectReview.max_marks.is_not(None),
            ProjectReview.max_marks > 0,
        ]
        if start_date is not None:
            filters.append(
                ProjectReview.reviewed_at
                >= datetime.combine(start_date, dt_time.min, tzinfo=timezone.utc)
            )
        if end_date is not None:
            filters.append(
                ProjectReview.reviewed_at
                <= datetime.combine(end_date, dt_time.max, tzinfo=timezone.utc)
            )

        rows = (
            self.db.query(
                ProjectMember.student_id,
                ProjectReview.project_id,
                ProjectReview.marks_obtained,
                ProjectReview.max_marks,
            )
            .join(Project, Project.id == ProjectReview.project_id)
            .join(ProjectMember, ProjectMember.project_id == Project.id)
            .filter(*filters)
            .order_by(
                ProjectMember.student_id.asc(),
                ProjectReview.project_id.asc(),
                ProjectReview.revision_number.desc(),
                ProjectReview.reviewed_at.desc(),
            )
            .all()
        )

        seen_projects: set[tuple[UUID, UUID]] = set()
        totals: dict[UUID, list[float]] = {}
        for stu_id, proj_id, marks, max_marks in rows:
            if (stu_id, proj_id) in seen_projects:
                continue
            seen_projects.add((stu_id, proj_id))
            max_val = float(max_marks)
            obtained = min(max_val, max(0.0, float(marks)))
            acc = totals.setdefault(stu_id, [0.0, 0.0])
            acc[0] += obtained
            acc[1] += max_val

        return {
            stu_id: round((acc[0] / acc[1]) * 100, 1)
            for stu_id, acc in totals.items()
            if acc[1] > 0
        }

    def _load_education_metadata(
        self,
        student_ids: list[UUID],
    ) -> dict[UUID, tuple[UUID | None, str | None, str | None]]:
        """Map student_id -> (institution_id, institution_name, department)."""
        if not student_ids:
            return {}

        rows = (
            self.db.query(
                StudentEducationRecord.student_id,
                EducationalInstitution.id,
                EducationalInstitution.name,
                StudentEducationRecord.department,
            )
            .join(
                EducationalInstitution,
                EducationalInstitution.id == StudentEducationRecord.institution_id,
            )
            .filter(
                StudentEducationRecord.student_id.in_(student_ids),
                EducationalInstitution.is_active.is_(True),
            )
            .order_by(
                StudentEducationRecord.is_current.desc(),
                StudentEducationRecord.created_at.desc(),
            )
            .all()
        )
        mapping: dict[UUID, tuple[UUID | None, str | None, str | None]] = {}
        for stu_id, inst_id, inst_name, dept in rows:
            if stu_id not in mapping:
                clean_dept = dept.strip() if dept and dept.strip() else None
                mapping[stu_id] = (inst_id, inst_name, clean_dept)
        return mapping

    def _build_filter_options(
        self,
        *,
        viewer_role: str,
        authorized_batch_ids: list[UUID],
        allowed_student_ids: set[UUID] | None,
        assigned_institution_ids: set[UUID],
        selected_course_id: UUID | None = None,
        selected_academic_year_id: UUID | None = None,
    ) -> dict:
        if viewer_role == RoleCode.STUDENT.value:
            return {
                "institutions": [],
                "departments": [],
                "courses": [],
                "batches": [],
                "academic_years": [],
            }

        batch_rows = (
            self.db.query(Batch, Course, AcademicYear)
            .join(Course, Course.id == Batch.course_id)
            .join(AcademicYear, AcademicYear.id == Batch.academic_year_id)
            .filter(Batch.id.in_(authorized_batch_ids), Batch.is_active.is_(True))
            .order_by(Course.name.asc(), Batch.name.asc())
            .all()
            if authorized_batch_ids
            else []
        )

        courses_map: dict[UUID, dict] = {}
        batches_list: list[dict] = []
        ay_map: dict[UUID, dict] = {}
        for batch, course, ay in batch_rows:
            if (
                (selected_course_id is None or course.id == selected_course_id)
                and (
                    selected_academic_year_id is None
                    or ay.id == selected_academic_year_id
                )
            ):
                batches_list.append(
                    {
                        "id": str(batch.id),
                        "label": batch.name,
                        "secondary_label": course.name,
                    }
                )
            if course.id not in courses_map:
                courses_map[course.id] = {
                    "id": str(course.id),
                    "label": course.name,
                    "secondary_label": course.code,
                }
            if ay.id not in ay_map:
                ay_map[ay.id] = {
                    "id": str(ay.id),
                    "label": ay.name,
                    "secondary_label": "Current" if ay.is_current else None,
                }

        institutions_map: dict[UUID, dict] = {}
        departments_set: set[str] = set()

        if viewer_role == RoleCode.SUPER_ADMIN.value:
            inst_rows = (
                self.db.query(EducationalInstitution)
                .filter(EducationalInstitution.is_active.is_(True))
                .order_by(EducationalInstitution.name.asc())
                .all()
            )
            for inst in inst_rows:
                institutions_map[inst.id] = {
                    "id": str(inst.id),
                    "label": inst.name,
                    "secondary_label": inst.city or inst.institution_type,
                }

        if authorized_batch_ids:
            today = date.today()
            stu_filter = [
                Student.status == "ACTIVE",
                User.is_active.is_(True),
                StudentEnrollment.batch_id.in_(authorized_batch_ids),
                StudentEnrollment.status == "ACTIVE",
                (
                    StudentEnrollment.start_date.is_(None)
                    | (StudentEnrollment.start_date <= today)
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (StudentEnrollment.end_date >= today)
                ),
            ]
            if allowed_student_ids is not None:
                stu_filter.append(Student.id.in_(allowed_student_ids))
            edu_rows = (
                self.db.query(
                    EducationalInstitution.id,
                    EducationalInstitution.name,
                    EducationalInstitution.city,
                    EducationalInstitution.institution_type,
                    StudentEducationRecord.department,
                )
                .join(
                    StudentEducationRecord,
                    StudentEducationRecord.institution_id == EducationalInstitution.id,
                )
                .join(Student, Student.id == StudentEducationRecord.student_id)
                .join(User, User.id == Student.user_id)
                .join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
                .filter(
                    *stu_filter,
                    EducationalInstitution.is_active.is_(True),
                )
                .distinct()
                .all()
            )
            for inst_id, inst_name, city, inst_type, dept in edu_rows:
                if inst_id not in institutions_map:
                    institutions_map[inst_id] = {
                        "id": str(inst_id),
                        "label": inst_name,
                        "secondary_label": city or inst_type,
                    }
                if dept and dept.strip():
                    departments_set.add(dept.strip())

        if assigned_institution_ids:
            extra_insts = (
                self.db.query(EducationalInstitution)
                .filter(
                    EducationalInstitution.id.in_(assigned_institution_ids),
                    EducationalInstitution.is_active.is_(True),
                )
                .all()
            )
            for inst in extra_insts:
                if inst.id not in institutions_map:
                    institutions_map[inst.id] = {
                        "id": str(inst.id),
                        "label": inst.name,
                        "secondary_label": inst.city or inst.institution_type,
                    }

        return {
            "institutions": sorted(
                institutions_map.values(), key=lambda item: item["label"].lower()
            ),
            "departments": sorted(departments_set, key=lambda d: d.lower()),
            "courses": sorted(
                courses_map.values(), key=lambda item: item["label"].lower()
            ),
            "batches": batches_list,
            "academic_years": sorted(
                ay_map.values(), key=lambda item: item["label"], reverse=True
            ),
        }

    @staticmethod
    def _classify_performance(
        overall_score: float,
        att_pct: float | None,
    ) -> tuple[str, str | None]:
        low_att = att_pct is not None and att_pct < 75.0
        low_score = overall_score < 60.0
        if overall_score >= 85.0 and not low_att:
            return "TOP_PERFORMER", None
        if low_score and low_att:
            return "NEEDS_SUPPORT", "Overall score below 60% & low attendance (<75%)"
        if low_score:
            return "NEEDS_SUPPORT", "Overall score below 60%"
        if low_att:
            return "NEEDS_SUPPORT", "Low attendance (<75%)"
        return "ON_TRACK", None

    @staticmethod
    def _aggregate_comparison_group(
        entries: list[dict],
        key_fn,
        name_fn,
        secondary_fn,
    ) -> list[dict]:
        grouped: dict[str, dict] = {}
        for entry in entries:
            gid = key_fn(entry)
            gname = name_fn(entry)
            if not gid or not gname:
                continue
            bucket = grouped.setdefault(
                gid,
                {
                    "id": gid,
                    "name": gname,
                    "secondary_label": secondary_fn(entry),
                    "scores": [],
                    "att": [],
                    "asgn": [],
                    "assess": [],
                    "proj": [],
                    "top_student_name": None,
                    "top_student_score": None,
                    "needs_support_count": 0,
                },
            )
            bucket["scores"].append(entry["overall_score"])
            if entry["attendance_percent"] is not None:
                bucket["att"].append(entry["attendance_percent"])
            if entry["assignment_percent"] is not None:
                bucket["asgn"].append(entry["assignment_percent"])
            if entry["assessment_percent"] is not None:
                bucket["assess"].append(entry["assessment_percent"])
            if entry["project_percent"] is not None:
                bucket["proj"].append(entry["project_percent"])
            if entry["performance_tier"] == "NEEDS_SUPPORT":
                bucket["needs_support_count"] += 1
            if (
                bucket["top_student_score"] is None
                or entry["overall_score"] > bucket["top_student_score"]
            ):
                bucket["top_student_name"] = entry["display_name"]
                bucket["top_student_score"] = entry["overall_score"]

        items: list[dict] = []
        for g in grouped.values():
            avg = lambda vals: round(sum(vals) / len(vals), 1) if vals else None
            items.append(
                {
                    "id": g["id"],
                    "name": g["name"],
                    "secondary_label": g["secondary_label"],
                    "student_count": len(g["scores"]),
                    "average_score": avg(g["scores"]) or 0.0,
                    "average_attendance": avg(g["att"]),
                    "average_assignment": avg(g["asgn"]),
                    "average_assessment": avg(g["assess"]),
                    "average_project": avg(g["proj"]),
                    "top_student_name": g["top_student_name"],
                    "top_student_score": g["top_student_score"],
                    "needs_support_count": g["needs_support_count"],
                }
            )
        items.sort(key=lambda item: (-item["average_score"], -item["student_count"], item["name"].lower()))
        return items

    def _compute_and_sync_scope(
        self,
        scope_type: str,
        scope_id: UUID,
        batch_ids: list[UUID],
        *,
        allowed_student_ids: set[UUID] | None = None,
        institution_id: UUID | None = None,
        department: str | None = None,
        period_type: str = "OVERALL",
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> tuple[list[dict], int, datetime]:
        now = datetime.now(timezone.utc)
        use_cache = settings.APP_ENV.lower() == "production"
        allowed_key = (
            hash(frozenset(allowed_student_ids))
            if allowed_student_ids is not None
            else None
        )
        batch_key = hash(frozenset(batch_ids))
        cache_key = (
            scope_type,
            str(scope_id),
            batch_key,
            allowed_key,
            str(institution_id) if institution_id else None,
            department.strip().lower() if department and department.strip() else None,
            period_type,
            str(start_date) if start_date else None,
            str(end_date) if end_date else None,
        )

        if use_cache:
            with _CACHE_LOCK:
                cached = _LEADERBOARD_CACHE.get(cache_key)
                if cached and (time.monotonic() - cached[0]) < _CACHE_TTL_SECONDS:
                    payload = cached[1]
                    return payload["entries"], payload["total_students"], payload["updated_at"]

        if not batch_ids:
            return [], 0, now

        today = date.today()
        roster_filters = [
            Student.status == "ACTIVE",
            User.is_active.is_(True),
            StudentEnrollment.batch_id.in_(batch_ids),
            StudentEnrollment.status == "ACTIVE",
            (
                StudentEnrollment.start_date.is_(None)
                | (StudentEnrollment.start_date <= today)
            ),
            (
                StudentEnrollment.end_date.is_(None)
                | (StudentEnrollment.end_date >= today)
            ),
        ]
        if allowed_student_ids is not None:
            if not allowed_student_ids:
                return [], 0, now
            roster_filters.append(Student.id.in_(allowed_student_ids))

        roster_rows = (
            self.db.query(Student, User, Batch, Course, AcademicYear)
            .join(User, User.id == Student.user_id)
            .join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
            .join(Batch, Batch.id == StudentEnrollment.batch_id)
            .join(Course, Course.id == Batch.course_id)
            .join(AcademicYear, AcademicYear.id == Batch.academic_year_id)
            .filter(*roster_filters)
            .order_by(User.full_name.asc(), StudentEnrollment.enrollment_date.desc())
            .all()
        )

        raw_student_ids = list({row[0].id for row in roster_rows})
        edu_map = self._load_education_metadata(raw_student_ids)

        normalized_dept = department.strip().lower() if department and department.strip() else None

        # Deduplicate students enrolled across multiple batches while applying optional institution/department filters
        students_by_id: dict[UUID, tuple[Student, User, Batch, Course, AcademicYear]] = {}
        students_by_batch: dict[UUID, list[UUID]] = {}
        for student, user, batch, course, ay in roster_rows:
            if student.id in students_by_id:
                continue
            inst_id, _, stu_dept = edu_map.get(student.id, (None, None, None))
            if institution_id is not None and inst_id != institution_id:
                continue
            if normalized_dept is not None and (stu_dept or "").lower() != normalized_dept:
                continue
            students_by_id[student.id] = (student, user, batch, course, ay)
            students_by_batch.setdefault(batch.id, []).append(student.id)

        all_student_ids = list(students_by_id.keys())
        total_roster = len(all_student_ids)
        if not all_student_ids:
            return [], 0, now

        target_att_end = end_date or today
        att_record_filters = [
            AttendanceSession.batch_id.in_(batch_ids),
            AttendanceSession.is_submitted.is_(True),
            AttendanceSession.attendance_date <= target_att_end,
            AttendanceRecord.student_id.in_(all_student_ids),
        ]
        if start_date is not None:
            att_record_filters.append(AttendanceSession.attendance_date >= start_date)

        students_with_att_records = {
            row[0]
            for row in self.db.query(AttendanceRecord.student_id)
            .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
            .filter(*att_record_filters)
            .distinct()
            .all()
        }
        attendance_repo = AttendanceRepository(self.db)
        attendance_pct_map: dict[UUID, float | None] = {}
        for bid, b_student_ids in students_by_batch.items():
            summaries = attendance_repo.get_batch_attendance_summaries(
                bid,
                b_student_ids,
                as_of=target_att_end,
                start_date=start_date,
            )
            for sid, summary in summaries.items():
                if summary.get("totalLectures", 0) > 0 and sid in students_with_att_records:
                    attendance_pct_map[sid] = float(summary.get("attendancePercent", 0.0))
                else:
                    attendance_pct_map[sid] = None

        assignment_map = self._aggregate_assignment_percentages(
            all_student_ids, batch_ids, start_date=start_date, end_date=end_date
        )
        assessment_map = self._aggregate_assessment_percentages(
            all_student_ids, batch_ids, start_date=start_date, end_date=end_date
        )
        project_map = self._aggregate_project_percentages(
            all_student_ids, batch_ids, start_date=start_date, end_date=end_date
        )

        candidates: list[dict] = []
        for sid, (student, user, batch, course, ay) in students_by_id.items():
            att_pct = attendance_pct_map.get(sid)
            asgn_pct = assignment_map.get(sid)
            assess_pct = assessment_map.get(sid)
            proj_pct = project_map.get(sid)

            weighted_sum = Decimal("0")
            active_weight = Decimal("0")
            metrics_available_count = 0
            for val, weight in (
                (att_pct, WEIGHT_ATTENDANCE),
                (asgn_pct, WEIGHT_ASSIGNMENT),
                (assess_pct, WEIGHT_ASSESSMENT),
                (proj_pct, WEIGHT_PROJECT),
            ):
                if val is not None:
                    metrics_available_count += 1
                    weighted_sum += Decimal(str(val)) * Decimal(str(weight))
                    active_weight += Decimal(str(weight))

            if active_weight <= 0:
                continue

            overall_score = float(
                (weighted_sum / active_weight).quantize(
                    Decimal("0.1"), rounding=ROUND_HALF_UP
                )
            )
            tie_key = (
                overall_score,
                assess_pct if assess_pct is not None else -1.0,
                proj_pct if proj_pct is not None else -1.0,
                asgn_pct if asgn_pct is not None else -1.0,
            )
            tier, attention_reason = self._classify_performance(overall_score, att_pct)
            inst_id, inst_name, stu_dept = edu_map.get(sid, (None, None, None))
            full_name = (user.full_name or "Student").strip()

            candidates.append(
                {
                    "student_id": sid,
                    "display_name": full_name,
                    "student_code": student.student_code,
                    "avatar_initial": full_name[:1].upper() or "S",
                    "profile_photo_url": student.profile_photo_url,
                    "profile_pic_url": student.profile_photo_url,
                    "batch_id": batch.id,
                    "batch_name": batch.name,
                    "course_id": course.id,
                    "course_name": course.name,
                    "academic_year_id": ay.id,
                    "academic_year_name": ay.name,
                    "institution_id": inst_id,
                    "institution_name": inst_name,
                    "department": stu_dept,
                    "attendance_percent": att_pct,
                    "assignment_percent": asgn_pct,
                    "assessment_percent": assess_pct,
                    "project_percent": proj_pct,
                    "overall_score": overall_score,
                    "metrics_available_count": metrics_available_count,
                    "performance_tier": tier,
                    "needs_attention_reason": attention_reason,
                    "_tie_key": tie_key,
                }
            )

        candidates.sort(
            key=lambda c: (
                -c["_tie_key"][0],
                -c["_tie_key"][1],
                -c["_tie_key"][2],
                -c["_tie_key"][3],
                c["display_name"].lower(),
            )
        )

        prev_tie_key = None
        current_rank = 0
        for idx, item in enumerate(candidates):
            if prev_tie_key is None or item["_tie_key"] != prev_tie_key:
                current_rank = idx + 1
                prev_tie_key = item["_tie_key"]
            item["rank"] = current_rank

        can_sync_snapshot = (
            scope_type in {"BATCH", "INSTITUTE"}
            and scope_id != UUID(int=0)
            and period_type == "OVERALL"
            and start_date is None
            and end_date is None
            and institution_id is None
            and normalized_dept is None
            and allowed_student_ids is None
        )

        if can_sync_snapshot:
            existing_snapshots = (
                self.db.query(StudentLeaderboardSnapshot)
                .filter(
                    StudentLeaderboardSnapshot.scope_type == scope_type,
                    StudentLeaderboardSnapshot.scope_id == scope_id,
                )
                .all()
            )
            snapshot_by_student = {s.student_id: s for s in existing_snapshots}
            eligible_ids = {c["student_id"] for c in candidates}
            changed_db = False

            for stale_sid, stale_snap in snapshot_by_student.items():
                if stale_sid not in eligible_ids:
                    self.db.delete(stale_snap)
                    changed_db = True

            eligible_count = len(candidates)
            for item in candidates:
                sid = item["student_id"]
                new_rank = item["rank"]
                snap = snapshot_by_student.get(sid)
                if snap is None:
                    prev_rank = None
                    snap = StudentLeaderboardSnapshot(
                        scope_type=scope_type,
                        scope_id=scope_id,
                        student_id=sid,
                        current_rank=new_rank,
                        previous_rank=None,
                        overall_score=item["overall_score"],
                        attendance_percent=item["attendance_percent"],
                        assignment_percent=item["assignment_percent"],
                        assessment_percent=item["assessment_percent"],
                        project_percent=item["project_percent"],
                        total_students=eligible_count,
                        updated_at=now,
                    )
                    self.db.add(snap)
                    changed_db = True
                else:
                    if snap.current_rank != new_rank:
                        snap.previous_rank = snap.current_rank
                        snap.current_rank = new_rank
                        changed_db = True
                    prev_rank = snap.previous_rank

                    snap_metrics = (
                        float(snap.overall_score),
                        float(snap.attendance_percent)
                        if snap.attendance_percent is not None
                        else None,
                        float(snap.assignment_percent)
                        if snap.assignment_percent is not None
                        else None,
                        float(snap.assessment_percent)
                        if snap.assessment_percent is not None
                        else None,
                        float(snap.project_percent)
                        if snap.project_percent is not None
                        else None,
                        snap.total_students,
                    )
                    current_metrics = (
                        item["overall_score"],
                        item["attendance_percent"],
                        item["assignment_percent"],
                        item["assessment_percent"],
                        item["project_percent"],
                        eligible_count,
                    )
                    if snap_metrics != current_metrics:
                        snap.overall_score = item["overall_score"]
                        snap.attendance_percent = item["attendance_percent"]
                        snap.assignment_percent = item["assignment_percent"]
                        snap.assessment_percent = item["assessment_percent"]
                        snap.project_percent = item["project_percent"]
                        snap.total_students = eligible_count
                        snap.updated_at = now
                        changed_db = True

                item["previous_rank"] = prev_rank
                item["rank_change"] = (
                    (prev_rank - new_rank) if prev_rank is not None else 0
                )
                del item["_tie_key"]

            if changed_db:
                try:
                    self.db.commit()
                except Exception:
                    self.db.rollback()
        else:
            # Read-only lookup from primary batch snapshots when helpful (no DB mutation!)
            primary_batch_ids = list({item["batch_id"] for item in candidates})
            batch_snaps = {}
            if period_type == "OVERALL" and not start_date and not end_date and primary_batch_ids:
                for s in (
                    self.db.query(StudentLeaderboardSnapshot)
                    .filter(
                        StudentLeaderboardSnapshot.scope_type == "BATCH",
                        StudentLeaderboardSnapshot.scope_id.in_(primary_batch_ids),
                    )
                    .all()
                ):
                    batch_snaps[(s.scope_id, s.student_id)] = s
            for item in candidates:
                snap = batch_snaps.get((item["batch_id"], item["student_id"]))
                if snap is not None and snap.previous_rank is not None:
                    item["previous_rank"] = snap.previous_rank
                    item["rank_change"] = snap.previous_rank - snap.current_rank
                else:
                    item["previous_rank"] = None
                    item["rank_change"] = 0
                del item["_tie_key"]

        if use_cache:
            with _CACHE_LOCK:
                _LEADERBOARD_CACHE[cache_key] = (
                    time.monotonic(),
                    {
                        "entries": [dict(c) for c in candidates],
                        "total_students": total_roster,
                        "updated_at": now,
                    },
                )

        return candidates, total_roster, now

    def get_leaderboard(
        self,
        current_user: User,
        *,
        scope_type: str | None = None,
        scope_id: UUID | None = None,
        institution_id: UUID | None = None,
        department: str | None = None,
        course_id: UUID | None = None,
        batch_id: UUID | None = None,
        academic_year_id: UUID | None = None,
        period_type: str | None = None,
        month: str | None = None,
        semester: str | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
    ) -> dict:
        resolved_period_type, start_d, end_d, period_label = (
            self._resolve_period_window(
                period_type=period_type,
                month=month,
                semester=semester,
                academic_year_id=academic_year_id,
                date_from=date_from,
                date_to=date_to,
            )
        )

        ctx = self._resolve_scope(
            current_user,
            scope_type,
            scope_id,
            course_id=course_id,
            batch_id=batch_id,
            academic_year_id=academic_year_id,
            institution_id=institution_id,
            department=department,
        )

        resolved_type = ctx["scope_type"]
        resolved_id = ctx["scope_id"]
        scope_label = ctx["scope_label"]
        batch_ids = ctx["batch_ids"]
        available_scopes = ctx["available_scopes"]
        student = ctx["student"]
        viewer_role = ctx["viewer_role"]

        raw_entries, total_roster, updated_at = self._compute_and_sync_scope(
            resolved_type,
            resolved_id,
            batch_ids,
            allowed_student_ids=ctx["allowed_student_ids"],
            institution_id=institution_id,
            department=department,
            period_type=resolved_period_type,
            start_date=start_d,
            end_date=end_d,
        )

        entries: list[dict] = []
        my_entry: dict | None = None
        top_performers_count = 0
        on_track_count = 0
        needs_support_count = 0
        score_sum = 0.0

        for row in raw_entries:
            is_me = student is not None and row["student_id"] == student.id
            formatted = {
                **row,
                "is_current_student": is_me,
            }
            entries.append(formatted)
            score_sum += row["overall_score"]
            if row["performance_tier"] == "TOP_PERFORMER":
                top_performers_count += 1
            elif row["performance_tier"] == "NEEDS_SUPPORT":
                needs_support_count += 1
            else:
                on_track_count += 1
            if is_me:
                my_entry = formatted

        eligible_count = len(entries)
        top_three = [e for e in entries if e["rank"] <= 3][:3]

        if my_entry is not None:
            my_rank_payload = {
                "rank": my_entry["rank"],
                "previous_rank": my_entry["previous_rank"],
                "rank_change": my_entry["rank_change"],
                "crown_tier": my_entry["rank"] if my_entry["rank"] <= 3 else None,
                "profile_photo_url": student.profile_photo_url if student is not None else None,
                "profile_pic_url": student.profile_photo_url if student is not None else None,
                "total_students": total_roster,
                "eligible_students": eligible_count,
                "attendance_percent": my_entry["attendance_percent"],
                "assignment_percent": my_entry["assignment_percent"],
                "assessment_percent": my_entry["assessment_percent"],
                "project_percent": my_entry["project_percent"],
                "overall_score": my_entry["overall_score"],
                "batch_id": my_entry["batch_id"],
                "batch_name": my_entry["batch_name"],
                "is_ranked": True,
                "status_note": None,
            }
        else:
            my_rank_payload = {
                "rank": None,
                "previous_rank": None,
                "rank_change": 0,
                "crown_tier": None,
                "profile_photo_url": student.profile_photo_url if student is not None else None,
                "profile_pic_url": student.profile_photo_url if student is not None else None,
                "total_students": total_roster,
                "eligible_students": eligible_count,
                "attendance_percent": None,
                "assignment_percent": None,
                "assessment_percent": None,
                "project_percent": None,
                "overall_score": None,
                "batch_id": resolved_id if resolved_type == "BATCH" and batch_ids else None,
                "batch_name": scope_label if batch_ids else None,
                "is_ranked": False,
                "status_note": (
                    "Your ranking will appear once at least one attendance, daily work, assessment, or project evaluation is recorded."
                    if student is not None
                    else None
                ),
            }

        filter_options = self._build_filter_options(
            viewer_role=viewer_role,
            authorized_batch_ids=ctx["authorized_batch_ids"],
            allowed_student_ids=ctx["allowed_student_ids"],
            assigned_institution_ids=ctx["assigned_institution_ids"],
            selected_course_id=ctx.get("selected_course_id"),
            selected_academic_year_id=ctx.get("selected_academic_year_id"),
        )

        if viewer_role != RoleCode.STUDENT.value:
            institution_comparisons = self._aggregate_comparison_group(
                entries,
                lambda e: str(e["institution_id"]) if e.get("institution_id") else None,
                lambda e: e.get("institution_name"),
                lambda _e: "College / Institution",
            )
            department_comparisons = self._aggregate_comparison_group(
                entries,
                lambda e: e.get("department"),
                lambda e: e.get("department"),
                lambda e: e.get("institution_name"),
            )
            course_comparisons = self._aggregate_comparison_group(
                entries,
                lambda e: str(e["course_id"]) if e.get("course_id") else None,
                lambda e: e.get("course_name"),
                lambda _e: "Course / Program",
            )
            batch_comparisons = self._aggregate_comparison_group(
                entries,
                lambda e: str(e["batch_id"]) if e.get("batch_id") else None,
                lambda e: e.get("batch_name"),
                lambda e: e.get("course_name"),
            )
        else:
            institution_comparisons = []
            department_comparisons = []
            course_comparisons = []
            batch_comparisons = []

        return {
            "scope_type": resolved_type,
            "scope_id": resolved_id if resolved_id != UUID(int=0) and batch_ids else None,
            "scope_label": scope_label,
            "viewer_role": viewer_role,
            "period_type": resolved_period_type,
            "period_label": period_label,
            "date_from": start_d,
            "date_to": end_d,
            "available_scopes": available_scopes,
            "filter_options": filter_options,
            "summary": {
                "total_students": total_roster,
                "eligible_students": eligible_count,
                "average_overall_score": round(score_sum / eligible_count, 1)
                if eligible_count > 0
                else None,
                "top_performers_count": top_performers_count,
                "on_track_count": on_track_count,
                "needs_support_count": needs_support_count,
            },
            "top_three": top_three,
            "entries": entries,
            "my_rank": my_rank_payload,
            "total_students": eligible_count,
            "institution_comparisons": institution_comparisons,
            "department_comparisons": department_comparisons,
            "course_comparisons": course_comparisons,
            "batch_comparisons": batch_comparisons,
            "last_updated_at": updated_at,
        }

    def get_my_rank(self, current_user: User) -> dict:
        self._get_active_student(current_user)
        board = self.get_leaderboard(current_user, scope_type="BATCH")
        return board["my_rank"]

    def get_student_breakdown(
        self,
        current_user: User,
        student_id: UUID,
        *,
        scope_type: str | None = None,
        scope_id: UUID | None = None,
        institution_id: UUID | None = None,
        department: str | None = None,
        course_id: UUID | None = None,
        batch_id: UUID | None = None,
        period_type: str | None = None,
        month: str | None = None,
        semester: str | None = None,
        academic_year_id: UUID | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
    ) -> dict:
        ctx = self._resolve_scope(
            current_user,
            scope_type,
            scope_id,
            course_id=course_id,
            batch_id=batch_id,
            academic_year_id=academic_year_id,
            institution_id=institution_id,
            department=department,
        )
        board = self.get_leaderboard(
            current_user,
            scope_type=scope_type,
            scope_id=scope_id,
            institution_id=institution_id,
            department=department,
            course_id=course_id,
            batch_id=batch_id,
            academic_year_id=academic_year_id,
            period_type=period_type,
            month=month,
            semester=semester,
            date_from=date_from,
            date_to=date_to,
        )

        role = self._role(current_user)
        if role == RoleCode.STUDENT.value:
            me = self._get_active_student(current_user)
            if me.id != student_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Students can view detailed performance reports only for themselves.",
                )

        target_entry = next(
            (e for e in board["entries"] if e["student_id"] == student_id),
            None,
        )
        if target_entry is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student leaderboard record not found in your authorized scope.",
            )

        student_obj = (
            self.db.query(Student).filter(Student.id == student_id).first()
        )
        primary_batch_id = target_entry["batch_id"]
        scoped_batch_ids = ctx["batch_ids"] or [primary_batch_id]
        start_d = board["date_from"]
        end_d = board["date_to"]
        target_att_end = end_d or date.today()

        att_summary = AttendanceRepository(self.db).get_batch_attendance_summaries(
            primary_batch_id,
            [student_id],
            as_of=target_att_end,
            start_date=start_d,
        ).get(student_id, {"presentDays": 0, "totalLectures": 0})

        # Daily Work items scoped strictly to authorized batches
        dw_filters = [
            WorkSubmission.student_id == student_id,
            WorkAssignment.batch_id.in_(scoped_batch_ids),
            WorkAssignment.status.in_(("PUBLISHED", "CLOSED")),
            WorkAssignment.max_marks > 0,
            WorkSubmission.status == "EVALUATED",
            WorkSubmission.marks_obtained.is_not(None),
        ]
        if start_d is not None:
            dw_filters.append(
                WorkSubmission.submitted_at
                >= datetime.combine(start_d, dt_time.min, tzinfo=timezone.utc)
            )
        if end_d is not None:
            dw_filters.append(
                WorkSubmission.submitted_at
                <= datetime.combine(end_d, dt_time.max, tzinfo=timezone.utc)
            )

        dw_rows = (
            self.db.query(
                WorkAssignment.id,
                WorkAssignment.title,
                WorkSubmission.marks_obtained,
                WorkAssignment.max_marks,
                WorkSubmission.evaluated_at,
                WorkSubmission.attempt_number,
            )
            .join(WorkAssignment, WorkAssignment.id == WorkSubmission.assignment_id)
            .filter(*dw_filters)
            .order_by(
                WorkAssignment.id.asc(),
                WorkSubmission.attempt_number.desc(),
                WorkSubmission.evaluated_at.desc().nullslast(),
            )
            .all()
        )
        seen_dw: set[UUID] = set()
        daily_work_items: list[dict] = []
        for asgn_id, title, marks, max_marks, evaluated_at, attempt_no in dw_rows:
            if asgn_id in seen_dw:
                continue
            seen_dw.add(asgn_id)
            max_f = float(max_marks)
            obt_f = min(max_f, max(0.0, float(marks)))
            daily_work_items.append(
                {
                    "title": title,
                    "marks_obtained": obt_f,
                    "max_marks": max_f,
                    "percent": round((obt_f / max_f) * 100, 1) if max_f > 0 else 0.0,
                    "attempt_number": attempt_no,
                    "evaluated_at": evaluated_at.isoformat() if evaluated_at else None,
                }
            )

        # Assessment items scoped strictly to authorized batches
        assess_filters = [
            StudentScore.student_id == student_id,
            StudentScore.status == "PUBLISHED",
            ScoringPeriod.batch_id.in_(scoped_batch_ids),
        ]
        if start_d is not None:
            assess_filters.append(ScoringPeriod.end_date >= start_d)
        if end_d is not None:
            assess_filters.append(ScoringPeriod.start_date <= end_d)

        assess_rows = (
            self.db.query(
                ScoringPeriod.name,
                StudentScore.total_score,
                ScoringPeriod.start_date,
                ScoringPeriod.end_date,
            )
            .join(ScoringPeriod, ScoringPeriod.id == StudentScore.period_id)
            .filter(*assess_filters)
            .order_by(ScoringPeriod.end_date.desc())
            .all()
        )
        assessment_items = [
            {
                "period_name": pname,
                "total_score": round(float(score), 1),
                "start_date": pstart.isoformat(),
                "end_date": pend.isoformat(),
            }
            for pname, score, pstart, pend in assess_rows
        ]

        # Project items scoped strictly to authorized batches
        proj_filters = [
            Project.batch_id.in_(scoped_batch_ids),
            ProjectMember.student_id == student_id,
            ProjectMember.left_at.is_(None),
            ProjectReview.marks_obtained.is_not(None),
            ProjectReview.max_marks.is_not(None),
            ProjectReview.max_marks > 0,
        ]
        if start_d is not None:
            proj_filters.append(
                ProjectReview.reviewed_at
                >= datetime.combine(start_d, dt_time.min, tzinfo=timezone.utc)
            )
        if end_d is not None:
            proj_filters.append(
                ProjectReview.reviewed_at
                <= datetime.combine(end_d, dt_time.max, tzinfo=timezone.utc)
            )

        proj_rows = (
            self.db.query(
                Project.id,
                Project.title,
                ProjectReview.marks_obtained,
                ProjectReview.max_marks,
                ProjectReview.reviewed_at,
                ProjectReview.revision_number,
            )
            .join(Project, Project.id == ProjectReview.project_id)
            .join(ProjectMember, ProjectMember.project_id == Project.id)
            .filter(*proj_filters)
            .order_by(
                Project.id.asc(),
                ProjectReview.revision_number.desc(),
                ProjectReview.reviewed_at.desc(),
            )
            .all()
        )
        seen_proj: set[UUID] = set()
        project_items: list[dict] = []
        for pid, ptitle, marks, max_marks, reviewed_at, _ in proj_rows:
            if pid in seen_proj:
                continue
            seen_proj.add(pid)
            max_f = float(max_marks)
            obt_f = min(max_f, max(0.0, float(marks)))
            project_items.append(
                {
                    "project_title": ptitle,
                    "marks_obtained": obt_f,
                    "max_marks": max_f,
                    "percent": round((obt_f / max_f) * 100, 1) if max_f > 0 else 0.0,
                    "reviewed_at": reviewed_at.isoformat() if reviewed_at else None,
                }
            )

        return {
            "entry": target_entry,
            "scope_label": board["scope_label"],
            "period_type": board["period_type"],
            "period_label": board["period_label"],
            "date_from": board["date_from"],
            "date_to": board["date_to"],
            "weights": {
                "attendance": 20,
                "daily_work": 25,
                "assessments": 30,
                "projects": 25,
            },
            "roll_number": student_obj.roll_number if student_obj else None,
            "admission_date": student_obj.admission_date if student_obj else None,
            "attendance_present": att_summary.get("presentDays", 0),
            "attendance_total_lectures": att_summary.get("totalLectures", 0),
            "evaluated_daily_work_count": len(daily_work_items),
            "published_assessments_count": len(assessment_items),
            "reviewed_projects_count": len(project_items),
            "daily_work_items": daily_work_items,
            "assessment_items": assessment_items,
            "project_items": project_items,
        }

    def recalculate_all_snapshots(
        self,
        current_user: User | None = None,
    ) -> dict:
        """
        Recalculate and persist baseline leaderboard snapshots across all active
        batches and courses directly from historical attendance and marks.
        Safe and idempotent for post-deployment backfill or admin refresh.
        """
        if current_user is not None and not self._is_admin(current_user):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only administrators can trigger platform-wide leaderboard recalculation.",
            )

        invalidate_leaderboard_cache()

        active_batches = (
            self.db.query(Batch.id)
            .filter(Batch.is_active.is_(True))
            .all()
        )
        batches_recalculated = 0
        for (bid,) in active_batches:
            self._compute_and_sync_scope("BATCH", bid, [bid])
            batches_recalculated += 1

        # Remove any stale cross-batch INSTITUTE snapshots so rankings remain strictly per batch.
        self.db.query(StudentLeaderboardSnapshot).filter(
            StudentLeaderboardSnapshot.scope_type == "INSTITUTE"
        ).delete(synchronize_session=False)
        self.db.commit()

        snapshot_rows = (
            self.db.query(func.count(StudentLeaderboardSnapshot.id)).scalar() or 0
        )

        return {
            "batches_recalculated": batches_recalculated,
            "courses_recalculated": 0,
            "snapshot_rows": int(snapshot_rows),
            "recalculated_at": datetime.now(timezone.utc),
        }
