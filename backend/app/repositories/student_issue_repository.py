
from datetime import date
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload
from app.models.identity import User
from app.models.student_issues import StudentIssue, StudentIssueMessage

from app.models.people import (
    Student,
    StudentEnrollment,
    Faculty,
    FacultyBatchAssignment,
)


class StudentIssueRepository:
    def __init__(self, db: Session):
        self.db = db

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

    def get_student_active_batch(self, student_id: UUID):
        today = date.today()

        enrollment = (
            self.db.query(StudentEnrollment)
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
            .order_by(StudentEnrollment.enrollment_date.desc())
            .first()
        )

        return enrollment.batch_id if enrollment else None

    def create_issue(self, issue: StudentIssue):
        self.db.add(issue)
        self.db.flush()
        return issue

    def get_issue_by_id(self, issue_id: UUID):
        return (
            self.db.query(StudentIssue)
            .filter(StudentIssue.id == issue_id)
            .first()
        )


    def list_student_issues(
        self,
        student_id: UUID,
        offset: int = 0,
        limit: int = 20,
        status: str | None = None,
    ):
        query = self.db.query(StudentIssue).filter(
            StudentIssue.student_id == student_id
        )

        if status:
            query = query.filter(StudentIssue.status == status)

        total = query.count()

        items = (
            query.options(
                joinedload(StudentIssue.student).joinedload(Student.user),
                joinedload(StudentIssue.batch),
            )
            .order_by(StudentIssue.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        return items, total

    def get_faculty_names_for_batches(
        self, batch_ids: list[UUID]
    ) -> dict[UUID, list[str]]:
        """Batch-fetch active assigned faculty names keyed by batch_id."""
        if not batch_ids:
            return {}
        today = date.today()
        rows = (
            self.db.query(
                FacultyBatchAssignment.batch_id,
                User.full_name,
            )
            .join(Faculty, Faculty.id == FacultyBatchAssignment.faculty_id)
            .join(User, Faculty.user_id == User.id)
            .filter(
                FacultyBatchAssignment.batch_id.in_(batch_ids),
                FacultyBatchAssignment.is_active.is_(True),
                Faculty.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= today)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= today)
                ),
            )
            .order_by(User.full_name)
            .all()
        )
        by_batch: dict[UUID, list[str]] = {}
        for batch_id, full_name in rows:
            by_batch.setdefault(batch_id, []).append(full_name)
        return by_batch

    def get_faculty_names_for_batch(self, batch_id: UUID) -> list[str]:
        today = date.today()

        rows = (
            self.db.query(User.full_name)
            .join(Faculty, Faculty.user_id == User.id)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.faculty_id == Faculty.id,
            )
            .filter(
                FacultyBatchAssignment.batch_id == batch_id,
                FacultyBatchAssignment.is_active.is_(True),
                Faculty.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= today)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= today)
                ),
            )
            .order_by(User.full_name)
            .all()
        )

        return [row[0] for row in rows]



    def list_faculty_issues(
        self,
        faculty_id: UUID,
        offset: int = 0,
        limit: int = 20,
        status: str | None = None,
    ):
        today = date.today()

        assigned_batches = (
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
            .subquery()
        )

        query = (
            self.db.query(StudentIssue)
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id == StudentIssue.student_id,
            )
            .filter(
                StudentIssue.batch_id.in_(
                    self.db.query(assigned_batches.c.batch_id)
                ),
                StudentEnrollment.batch_id == StudentIssue.batch_id,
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
        )

        if status:
            query = query.filter(StudentIssue.status == status)

        query = query.distinct()

        total = query.count()

        items = (
            query.options(
                joinedload(StudentIssue.student).joinedload(Student.user),
                joinedload(StudentIssue.batch),
            )
            .order_by(StudentIssue.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        return items, total

    def list_all_issues(
        self,
        offset: int = 0,
        limit: int = 20,
        status: str | None = None,
    ):
        query = self.db.query(StudentIssue)

        if status:
            query = query.filter(StudentIssue.status == status)

        total = query.count()

        items = (
            query.options(
                joinedload(StudentIssue.student).joinedload(Student.user),
                joinedload(StudentIssue.batch),
            )
            .order_by(StudentIssue.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        return items, total

    def add_message(self, message: StudentIssueMessage):
        self.db.add(message)
        self.db.flush()
        return message

    def list_messages(self, issue_id: UUID):
        return (
            self.db.query(StudentIssueMessage)
            .filter(StudentIssueMessage.issue_id == issue_id)
            .order_by(StudentIssueMessage.created_at.asc())
            .all()
        )

    def faculty_can_access_issue(
        self,
        faculty_id: UUID,
        issue: StudentIssue,
    ) -> bool:
        today = date.today()

        return (
            self.db.query(FacultyBatchAssignment)
            .join(
                StudentEnrollment,
                StudentEnrollment.batch_id == FacultyBatchAssignment.batch_id,
            )
            .filter(
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.batch_id == issue.batch_id,
                FacultyBatchAssignment.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= today)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= today)
                ),
                StudentEnrollment.student_id == issue.student_id,
                StudentEnrollment.batch_id == issue.batch_id,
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
            .first()
            is not None
        )



    def count_by_status(self):
        return (
            self.db.query(
                StudentIssue.status,
                func.count(StudentIssue.id),
            )
            .group_by(StudentIssue.status)
            .all()
        )
