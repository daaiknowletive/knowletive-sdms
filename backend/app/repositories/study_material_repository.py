
from datetime import date, datetime, timezone
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session, joinedload

from app.models.identity import User
from app.models.organization import Batch
from app.models.people import (
    Student,
    StudentEnrollment,
    Faculty,
    FacultyBatchAssignment,
)
from app.models.study_material import (
    AssignmentSubmission,
    AssignmentSubmissionFile,
    StudyMaterial,
    StudyMaterialNotification,
    study_material_batches,
)
from app.models.work_submissions import WorkAssignment, WorkSubmission


class StudyMaterialRepository:
    def __init__(self, db: Session):
        self.db = db

    # ---------------------------------------------------------
    # USER AND ROLE PROFILES
    # ---------------------------------------------------------

    def get_student(self, user_id: UUID):
        return (
            self.db.query(Student)
            .filter(Student.user_id == user_id)
            .first()
        )

    def get_faculty(self, user_id: UUID):
        return (
            self.db.query(Faculty)
            .filter(
                Faculty.user_id == user_id,
                Faculty.is_active.is_(True),
            )
            .first()
        )

    # ---------------------------------------------------------
    # BATCH ACCESS
    # ---------------------------------------------------------

    def get_active_student_batch_ids(self, student_id: UUID):
        today = date.today()

        rows = (
            self.db.query(StudentEnrollment.batch_id)
            .filter(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.status == "ACTIVE",
                (
                    StudentEnrollment.start_date.is_(None)
                    | (StudentEnrollment.start_date <= today)
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (StudentEnrollment.end_date >= today)
                ),
            )
            .all()
        )

        return [row[0] for row in rows]

    def get_assigned_faculty_batch_ids(self, faculty_id: UUID):
        today = date.today()

        rows = (
            self.db.query(FacultyBatchAssignment.batch_id)
            .filter(
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= today)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= today)
                ),
            )
            .all()
        )

        return [row[0] for row in rows]

    def validate_batches(self, batch_ids: list[UUID]) -> bool:
        if not batch_ids:
            return False

        unique_ids = set(batch_ids)

        count = (
            self.db.query(Batch.id)
            .filter(Batch.id.in_(unique_ids))
            .count()
        )

        return count == len(unique_ids)

    def faculty_can_access_batches(
        self,
        faculty_id: UUID,
        batch_ids: list[UUID],
    ) -> bool:
        if not batch_ids:
            return False

        assigned_ids = set(
            self.get_assigned_faculty_batch_ids(faculty_id)
        )

        return set(batch_ids).issubset(assigned_ids)

    # ---------------------------------------------------------
    # CREATE AND UPDATE
    # ---------------------------------------------------------

    def create_material(self, material: StudyMaterial):
        self.db.add(material)
        self.db.flush()
        return material

    def update_material(self, material: StudyMaterial):
        self.db.add(material)
        self.db.flush()
        return material

    def set_material_batches(
        self,
        material: StudyMaterial,
        batch_ids: list[UUID],
    ):
        batches = (
            self.db.query(Batch)
            .filter(Batch.id.in_(set(batch_ids)))
            .all()
        )

        material.batches = batches
        self.db.flush()

        return material

    # ---------------------------------------------------------
    # MATERIAL LOOKUPS
    # ---------------------------------------------------------

    def get_material_by_id(self, material_id: UUID):
        return (
            self.db.query(StudyMaterial)
            .options(
                joinedload(StudyMaterial.batches),
                joinedload(StudyMaterial.uploader),
            )
            .filter(StudyMaterial.id == material_id)
            .first()
        )

    def get_material_for_faculty(
        self,
        material_id: UUID,
        faculty_id: UUID,
    ):
        assigned_batch_ids = self.get_assigned_faculty_batch_ids(
            faculty_id
        )

        if not assigned_batch_ids:
            return None

        return (
            self.db.query(StudyMaterial)
            .options(
                joinedload(StudyMaterial.batches),
                joinedload(StudyMaterial.uploader),
            )
            .filter(
                StudyMaterial.id == material_id,
                StudyMaterial.batches.any(
                    Batch.id.in_(assigned_batch_ids)
                ),
            )
            .first()
        )

    # ---------------------------------------------------------
    # LIST MATERIALS
    # ---------------------------------------------------------

    def list_materials(
        self,
        offset: int = 0,
        limit: int = 20,
        search: str | None = None,
        category: str | None = None,
        status: str | None = None,
        batch_ids: list[UUID] | None = None,
        uploaded_by: UUID | None = None,
    ):
        query = self.db.query(StudyMaterial).options(
            joinedload(StudyMaterial.batches),
            joinedload(StudyMaterial.uploader),
        )

        if search:
            search_term = f"%{search.strip()}%"
            query = query.filter(
                StudyMaterial.title.ilike(search_term)
                | StudyMaterial.subject.ilike(search_term)
                | StudyMaterial.topic.ilike(search_term)
                | StudyMaterial.description.ilike(search_term)
            )

        if category:
            query = query.filter(
                StudyMaterial.category == category
            )

        if status:
            query = query.filter(
                StudyMaterial.status == status
            )

        if batch_ids is not None:
            if not batch_ids:
                return [], 0

            query = query.filter(
                StudyMaterial.batches.any(
                    Batch.id.in_(batch_ids)
                )
            )

        if uploaded_by:
            query = query.filter(
                StudyMaterial.uploaded_by == uploaded_by
            )

        total = query.count()

        items = (
            query
            .order_by(StudyMaterial.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        return items, total

    # ---------------------------------------------------------
    # STUDENT MATERIALS
    # ---------------------------------------------------------

    def list_student_materials(
        self,
        student_id: UUID,
        offset: int = 0,
        limit: int = 20,
        search: str | None = None,
        category: str | None = None,
    ):
        batch_ids = self.get_active_student_batch_ids(student_id)

        if not batch_ids:
            return [], 0

        return self.list_materials(
            offset=offset,
            limit=limit,
            search=search,
            category=category,
            status="PUBLISHED",
            batch_ids=batch_ids,
        )

    # ---------------------------------------------------------
    # DOWNLOAD COUNT
    # ---------------------------------------------------------

    def increment_download_count(
        self,
        material: StudyMaterial,
    ):
        material.download_count = (
            material.download_count or 0
        ) + 1

        self.db.add(material)
        self.db.flush()

        return material

    # ---------------------------------------------------------
    # DELETE
    # ---------------------------------------------------------

    def delete_material(self, material: StudyMaterial):
        self.db.delete(material)
        self.db.flush()

    # ---------------------------------------------------------
    # ASSIGNMENT SUBMISSIONS
    # ---------------------------------------------------------

    def get_student_submissions_map(
        self,
        student_id: UUID,
        assignment_ids: list[UUID],
    ) -> dict[UUID, list[AssignmentSubmission]]:
        if not assignment_ids:
            return {}

        rows = (
            self.db.query(AssignmentSubmission)
            .options(
                joinedload(AssignmentSubmission.files),
                joinedload(AssignmentSubmission.evaluator),
            )
            .filter(
                AssignmentSubmission.student_id == student_id,
                AssignmentSubmission.assignment_id.in_(assignment_ids),
            )
            .order_by(
                AssignmentSubmission.assignment_id.asc(),
                AssignmentSubmission.attempt_number.desc(),
            )
            .all()
        )

        grouped: dict[UUID, list[AssignmentSubmission]] = {}
        for row in rows:
            grouped.setdefault(row.assignment_id, []).append(row)
        return grouped

    def get_assignment_submission_counts_map(
        self,
        assignment_ids: list[UUID],
    ) -> dict[UUID, int]:
        if not assignment_ids:
            return {}

        rows = (
            self.db.query(
                AssignmentSubmission.assignment_id,
                func.count(func.distinct(AssignmentSubmission.student_id)),
            )
            .filter(AssignmentSubmission.assignment_id.in_(assignment_ids))
            .group_by(AssignmentSubmission.assignment_id)
            .all()
        )
        return {row[0]: int(row[1] or 0) for row in rows}

    def get_student_assignment_submissions(
        self,
        assignment_id: UUID,
        student_id: UUID,
    ) -> list[AssignmentSubmission]:
        return (
            self.db.query(AssignmentSubmission)
            .options(
                joinedload(AssignmentSubmission.files),
                joinedload(AssignmentSubmission.evaluator),
            )
            .filter(
                AssignmentSubmission.assignment_id == assignment_id,
                AssignmentSubmission.student_id == student_id,
            )
            .order_by(AssignmentSubmission.attempt_number.desc())
            .all()
        )

    def get_latest_student_assignment_submission(
        self,
        assignment_id: UUID,
        student_id: UUID,
    ) -> AssignmentSubmission | None:
        return (
            self.db.query(AssignmentSubmission)
            .options(
                joinedload(AssignmentSubmission.files),
                joinedload(AssignmentSubmission.evaluator),
            )
            .filter(
                AssignmentSubmission.assignment_id == assignment_id,
                AssignmentSubmission.student_id == student_id,
            )
            .order_by(AssignmentSubmission.attempt_number.desc())
            .first()
        )

    def create_submission(self, submission: AssignmentSubmission) -> AssignmentSubmission:
        self.db.add(submission)
        self.db.flush()
        return submission

    def get_submission_by_id(
        self,
        submission_id: UUID,
    ) -> AssignmentSubmission | None:
        return (
            self.db.query(AssignmentSubmission)
            .options(
                joinedload(AssignmentSubmission.files),
                joinedload(AssignmentSubmission.evaluator),
                joinedload(AssignmentSubmission.student).joinedload(Student.user),
                joinedload(AssignmentSubmission.assignment).joinedload(StudyMaterial.batches),
            )
            .filter(AssignmentSubmission.id == submission_id)
            .first()
        )

    def get_submission_file_by_id(
        self,
        submission_id: UUID,
        file_id: UUID,
    ) -> AssignmentSubmissionFile | None:
        return (
            self.db.query(AssignmentSubmissionFile)
            .filter(
                AssignmentSubmissionFile.id == file_id,
                AssignmentSubmissionFile.submission_id == submission_id,
            )
            .first()
        )

    def get_all_submissions_for_material(
        self,
        assignment_id: UUID,
    ) -> list[AssignmentSubmission]:
        return (
            self.db.query(AssignmentSubmission)
            .options(
                joinedload(AssignmentSubmission.files),
                joinedload(AssignmentSubmission.evaluator),
            )
            .filter(AssignmentSubmission.assignment_id == assignment_id)
            .order_by(
                AssignmentSubmission.student_id.asc(),
                AssignmentSubmission.attempt_number.desc(),
            )
            .all()
        )

    def get_assigned_students_for_batches(
        self,
        batch_ids: list[UUID],
    ):
        if not batch_ids:
            return []

        today = date.today()
        return (
            self.db.query(Student, User, Batch)
            .join(User, User.id == Student.user_id)
            .join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
            .join(Batch, Batch.id == StudentEnrollment.batch_id)
            .filter(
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
            )
            .order_by(User.full_name.asc(), Batch.name.asc())
            .all()
        )

    # ---------------------------------------------------------
    # STUDY MATERIAL NOTIFICATIONS
    # ---------------------------------------------------------

    def get_student_user_ids_for_batches(
        self,
        batch_ids: list[UUID],
    ) -> list[tuple[UUID, UUID]]:
        if not batch_ids:
            return []

        today = date.today()
        return (
            self.db.query(User.id, StudentEnrollment.batch_id)
            .join(Student, Student.user_id == User.id)
            .join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
            .filter(
                User.is_active.is_(True),
                Student.status == "ACTIVE",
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
            )
            .distinct()
            .all()
        )

    def get_faculty_user_ids_for_batches(
        self,
        batch_ids: list[UUID],
    ) -> list[tuple[UUID, UUID]]:
        if not batch_ids:
            return []

        return (
            self.db.query(User.id, FacultyBatchAssignment.batch_id)
            .join(Faculty, Faculty.user_id == User.id)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.faculty_id == Faculty.id,
            )
            .filter(
                User.is_active.is_(True),
                Faculty.is_active.is_(True),
                FacultyBatchAssignment.batch_id.in_(batch_ids),
                FacultyBatchAssignment.is_active.is_(True),
            )
            .distinct()
            .all()
        )

    def bulk_insert_study_material_notifications(self, rows: list[dict]) -> int:
        if not rows:
            return 0

        stmt = (
            pg_insert(StudyMaterialNotification)
            .values(rows)
            .on_conflict_do_nothing(
                index_elements=["recipient_user_id", "dedup_key"]
            )
        )
        result = self.db.execute(stmt)
        self.db.flush()
        return int(result.rowcount or 0)

    def get_notification_counts_by_category(
        self,
        user_id: UUID,
    ) -> tuple[dict[str, int], int]:
        counts = {
            "NOTES": 0,
            "ASSIGNMENTS": 0,
            "PRESENTATIONS": 0,
            "PRACTICALS": 0,
            "REFERENCE": 0,
            "QUESTION_PAPERS": 0,
            "OTHER": 0,
        }
        rows = (
            self.db.query(
                StudyMaterialNotification.category,
                func.count(StudyMaterialNotification.id),
            )
            .filter(
                StudyMaterialNotification.recipient_user_id == user_id,
                StudyMaterialNotification.is_read.is_(False),
            )
            .group_by(StudyMaterialNotification.category)
            .all()
        )
        for cat, cnt in rows:
            if cat in counts:
                counts[cat] = int(cnt or 0)
        return counts, sum(counts.values())

    def list_user_notifications(
        self,
        user_id: UUID,
        *,
        category: str | None = None,
        unread_only: bool = False,
        limit: int = 50,
    ) -> list[StudyMaterialNotification]:
        query = self.db.query(StudyMaterialNotification).filter(
            StudyMaterialNotification.recipient_user_id == user_id
        )
        if category:
            query = query.filter(StudyMaterialNotification.category == category)
        if unread_only:
            query = query.filter(StudyMaterialNotification.is_read.is_(False))
        return (
            query.order_by(StudyMaterialNotification.created_at.desc())
            .limit(limit)
            .all()
        )

    def mark_user_notifications_read(
        self,
        user_id: UUID,
        *,
        notification_id: UUID | None = None,
        material_id: UUID | None = None,
        category: str | None = None,
        mark_all: bool = False,
    ) -> int:
        query = self.db.query(StudyMaterialNotification).filter(
            StudyMaterialNotification.recipient_user_id == user_id,
            StudyMaterialNotification.is_read.is_(False),
        )
        if notification_id is not None:
            query = query.filter(StudyMaterialNotification.id == notification_id)
        elif material_id is not None:
            query = query.filter(StudyMaterialNotification.material_id == material_id)
        elif category is not None:
            query = query.filter(StudyMaterialNotification.category == category)
        elif not mark_all:
            return 0

        now = datetime.now(timezone.utc)
        updated = query.update(
            {
                StudyMaterialNotification.is_read: True,
                StudyMaterialNotification.read_at: now,
            },
            synchronize_session=False,
        )
        self.db.flush()
        return int(updated or 0)

    # ---------------------------------------------------------
    # STUDENT ASSIGNMENT PROGRESS SUMMARY
    # ---------------------------------------------------------

    def get_student_assignment_progress(self, user_id: UUID) -> dict:
        student = self.get_student(user_id)
        if student is None or student.status.upper() != "ACTIVE":
            return {
                "submittedAssignments": 0,
                "totalAssignments": 0,
                "pendingAssignments": 0,
                "progressPercent": 0.0,
            }

        batch_ids = self.get_active_student_batch_ids(student.id)
        if not batch_ids:
            return {
                "submittedAssignments": 0,
                "totalAssignments": 0,
                "pendingAssignments": 0,
                "progressPercent": 0.0,
            }

        # 1. Daily Work Submission assignments assigned to student's active batches
        daily_work_total = (
            self.db.query(func.count(func.distinct(WorkAssignment.id)))
            .filter(
                WorkAssignment.batch_id.in_(batch_ids),
                WorkAssignment.status == "PUBLISHED",
            )
            .scalar()
            or 0
        )

        daily_work_submitted = 0
        if daily_work_total > 0:
            daily_work_submitted = (
                self.db.query(func.count(func.distinct(WorkSubmission.assignment_id)))
                .join(
                    WorkAssignment,
                    WorkAssignment.id == WorkSubmission.assignment_id,
                )
                .filter(
                    WorkSubmission.student_id == student.id,
                    WorkAssignment.batch_id.in_(batch_ids),
                    WorkAssignment.status == "PUBLISHED",
                )
                .scalar()
                or 0
            )

        # 2. Study Material Assignments assigned to student's active batches
        study_material_total = (
            self.db.query(func.count(func.distinct(StudyMaterial.id)))
            .join(
                study_material_batches,
                study_material_batches.c.material_id == StudyMaterial.id,
            )
            .filter(
                StudyMaterial.category == "ASSIGNMENTS",
                StudyMaterial.status == "PUBLISHED",
                study_material_batches.c.batch_id.in_(batch_ids),
            )
            .scalar()
            or 0
        )

        study_material_submitted = 0
        if study_material_total > 0:
            study_material_submitted = (
                self.db.query(func.count(func.distinct(AssignmentSubmission.assignment_id)))
                .join(
                    StudyMaterial,
                    StudyMaterial.id == AssignmentSubmission.assignment_id,
                )
                .join(
                    study_material_batches,
                    study_material_batches.c.material_id == StudyMaterial.id,
                )
                .filter(
                    AssignmentSubmission.student_id == student.id,
                    StudyMaterial.category == "ASSIGNMENTS",
                    StudyMaterial.status == "PUBLISHED",
                    study_material_batches.c.batch_id.in_(batch_ids),
                )
                .scalar()
                or 0
            )

        safe_daily_total = int(daily_work_total)
        safe_daily_submitted = min(safe_daily_total, int(daily_work_submitted))
        safe_sm_total = int(study_material_total)
        safe_sm_submitted = min(safe_sm_total, int(study_material_submitted))

        safe_total = safe_daily_total + safe_sm_total
        if safe_total == 0:
            return {
                "submittedAssignments": 0,
                "totalAssignments": 0,
                "pendingAssignments": 0,
                "progressPercent": 0.0,
            }

        safe_submitted = min(safe_total, safe_daily_submitted + safe_sm_submitted)
        pending = max(0, safe_total - safe_submitted)
        progress_percent = round((safe_submitted / safe_total) * 100, 2)

        return {
            "submittedAssignments": safe_submitted,
            "totalAssignments": safe_total,
            "pendingAssignments": pending,
            "progressPercent": progress_percent,
        }
