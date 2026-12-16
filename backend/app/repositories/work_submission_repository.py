
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.people import Student
from app.models.work_submissions import (
    WorkAssignment,
    WorkAssignmentAttachment,
    WorkSubmission,
    WorkSubmissionAttachment,
    WorkSubmissionEvaluation,
)


class WorkSubmissionRepository:

    def __init__(self, db: Session):
        self.db = db

    # =====================================================
    # ASSIGNMENTS
    # =====================================================

    def get_assignment_by_id(
        self,
        assignment_id: UUID,
    ) -> WorkAssignment | None:

        stmt = (
            select(WorkAssignment)
            .where(WorkAssignment.id == assignment_id)
            .options(
                selectinload(WorkAssignment.attachments)
            )
        )

        return self.db.scalar(stmt)

    def get_assignment_for_update(
        self,
        assignment_id: UUID,
    ) -> WorkAssignment | None:
        """
        Lock assignment row while calculating a new
        submission attempt number.
        """

        stmt = (
            select(WorkAssignment)
            .where(WorkAssignment.id == assignment_id)
            .with_for_update()
        )

        return self.db.scalar(stmt)

    def get_assignments(
        self,
        batch_id: UUID | None = None,
        status: str | None = None,
        skip: int = 0,
        limit: int = 100,
        batch_ids: list[UUID] | None = None,
    ) -> list[WorkAssignment]:

        stmt = select(WorkAssignment)

        if batch_ids is not None:
            stmt = stmt.where(
                WorkAssignment.batch_id.in_(batch_ids)
            )
        elif batch_id is not None:
            stmt = stmt.where(
                WorkAssignment.batch_id == batch_id
            )

        if status is not None:
            stmt = stmt.where(
                WorkAssignment.status == status
            )

        stmt = (
            stmt.options(
                selectinload(WorkAssignment.attachments)
            )
            .order_by(
                WorkAssignment.created_at.desc()
            )
            .offset(skip)
            .limit(limit)
        )

        return list(
            self.db.scalars(stmt).unique().all()
        )

    def count_assignments(
        self,
        batch_id: UUID | None = None,
        status: str | None = None,
        batch_ids: list[UUID] | None = None,
    ) -> int:

        stmt = select(
            func.count(WorkAssignment.id)
        )

        if batch_ids is not None:
            stmt = stmt.where(
                WorkAssignment.batch_id.in_(batch_ids)
            )
        elif batch_id is not None:
            stmt = stmt.where(
                WorkAssignment.batch_id == batch_id
            )

        if status is not None:
            stmt = stmt.where(
                WorkAssignment.status == status
            )

        return self.db.scalar(stmt) or 0

    def create_assignment(
        self,
        assignment_data: dict,
    ) -> WorkAssignment:

        assignment = WorkAssignment(**assignment_data)

        self.db.add(assignment)
        self.db.flush()
        self.db.refresh(assignment)

        return assignment

    def update_assignment(
        self,
        assignment: WorkAssignment,
        update_data: dict,
    ) -> WorkAssignment:

        for key, value in update_data.items():
            if hasattr(assignment, key):
                setattr(assignment, key, value)

        self.db.flush()
        self.db.refresh(assignment)

        return assignment

    # =====================================================
    # ASSIGNMENT ATTACHMENTS
    # =====================================================

    def create_assignment_attachment(
        self,
        attachment_data: dict,
    ) -> WorkAssignmentAttachment:

        attachment = WorkAssignmentAttachment(
            **attachment_data
        )

        self.db.add(attachment)
        self.db.flush()
        self.db.refresh(attachment)

        return attachment

    def get_assignment_attachment_by_id(
        self,
        attachment_id: UUID,
    ) -> WorkAssignmentAttachment | None:
        stmt = select(WorkAssignmentAttachment).where(
            WorkAssignmentAttachment.id == attachment_id
        )
        return self.db.scalar(stmt)

    def delete_assignment_attachment(
        self,
        attachment: WorkAssignmentAttachment,
    ) -> None:
        self.db.delete(attachment)
        self.db.flush()

    # =====================================================
    # STUDENT SUBMISSIONS
    # =====================================================

    def get_submission_by_id(
        self,
        submission_id: UUID,
    ) -> WorkSubmission | None:

        stmt = (
            select(WorkSubmission)
            .where(WorkSubmission.id == submission_id)
            .options(
                selectinload(WorkSubmission.attachments),
                selectinload(WorkSubmission.evaluations),
                joinedload(
                    WorkSubmission.student
                ).joinedload(Student.user),
                joinedload(
                    WorkSubmission.assignment
                ).joinedload(WorkAssignment.batch),
            )
        )

        return self.db.scalar(stmt)

    def get_student_submissions(
        self,
        student_id: UUID,
        assignment_id: UUID | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[WorkSubmission]:
        """
        Get a student's submission attempts.

        Optionally filter by assignment and support pagination.
        """

        stmt = select(WorkSubmission).where(
            WorkSubmission.student_id == student_id
        )

        if assignment_id is not None:
            stmt = stmt.where(
                WorkSubmission.assignment_id == assignment_id
            )

        stmt = (
            stmt.options(
                selectinload(WorkSubmission.attachments),
                selectinload(WorkSubmission.evaluations),
                joinedload(
                    WorkSubmission.assignment
                ).joinedload(WorkAssignment.batch),
            )
            .order_by(
                WorkSubmission.submitted_at.desc(),
                WorkSubmission.attempt_number.desc(),
            )
            .offset(skip)
            .limit(limit)
        )

        return list(
            self.db.scalars(stmt).unique().all()
        )

    def get_latest_submission(
        self,
        assignment_id: UUID,
        student_id: UUID,
    ) -> WorkSubmission | None:

        stmt = (
            select(WorkSubmission)
            .where(
                WorkSubmission.assignment_id == assignment_id,
                WorkSubmission.student_id == student_id,
            )
            .options(
                selectinload(WorkSubmission.evaluations),
                selectinload(WorkSubmission.attachments),
            )
            .order_by(
                WorkSubmission.attempt_number.desc()
            )
            .limit(1)
        )

        return self.db.scalar(stmt)

    def get_latest_submissions_for_student(
        self,
        student_id: UUID,
        assignment_ids: list[UUID],
    ) -> dict[UUID, WorkSubmission]:
        if not assignment_ids:
            return {}

        stmt = (
            select(WorkSubmission)
            .where(
                WorkSubmission.student_id == student_id,
                WorkSubmission.assignment_id.in_(assignment_ids),
            )
            .order_by(
                WorkSubmission.assignment_id.asc(),
                WorkSubmission.attempt_number.desc(),
                WorkSubmission.submitted_at.desc(),
            )
        )

        rows = list(self.db.scalars(stmt).all())
        latest_by_assignment: dict[UUID, WorkSubmission] = {}
        for row in rows:
            if row.assignment_id not in latest_by_assignment:
                latest_by_assignment[row.assignment_id] = row
        return latest_by_assignment

    def get_submissions(
        self,
        assignment_id: UUID | None = None,
        batch_id: UUID | None = None,
        student_id: UUID | None = None,
        status: str | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[WorkSubmission]:
        """
        List submissions with optional assignment,
        batch, student and status filters.
        """

        stmt = select(WorkSubmission)

        if batch_id is not None:
            stmt = (
                stmt.join(
                    WorkAssignment,
                    WorkSubmission.assignment_id
                    == WorkAssignment.id,
                )
                .where(
                    WorkAssignment.batch_id == batch_id
                )
            )

        if assignment_id is not None:
            stmt = stmt.where(
                WorkSubmission.assignment_id == assignment_id
            )

        if student_id is not None:
            stmt = stmt.where(
                WorkSubmission.student_id == student_id
            )

        if status is not None:
            stmt = stmt.where(
                WorkSubmission.status == status
            )

        stmt = (
            stmt.options(
                selectinload(WorkSubmission.attachments),
                selectinload(WorkSubmission.evaluations),
                joinedload(
                    WorkSubmission.student
                ).joinedload(Student.user),
                joinedload(
                    WorkSubmission.assignment
                ).joinedload(WorkAssignment.batch),
            )
            .order_by(
                WorkSubmission.submitted_at.desc()
            )
            .offset(skip)
            .limit(limit)
        )

        return list(
            self.db.scalars(stmt).unique().all()
        )

    def count_submissions(
        self,
        assignment_id: UUID | None = None,
        batch_id: UUID | None = None,
        student_id: UUID | None = None,
        status: str | None = None,
    ) -> int:
        """
        Count submissions using the same filters
        as get_submissions().
        """

        stmt = select(
            func.count(WorkSubmission.id)
        ).select_from(WorkSubmission)

        if batch_id is not None:
            stmt = (
                stmt.join(
                    WorkAssignment,
                    WorkSubmission.assignment_id
                    == WorkAssignment.id,
                )
                .where(
                    WorkAssignment.batch_id == batch_id
                )
            )

        if assignment_id is not None:
            stmt = stmt.where(
                WorkSubmission.assignment_id == assignment_id
            )

        if student_id is not None:
            stmt = stmt.where(
                WorkSubmission.student_id == student_id
            )

        if status is not None:
            stmt = stmt.where(
                WorkSubmission.status == status
            )

        return self.db.scalar(stmt) or 0

    def get_attempt_count(
        self,
        assignment_id: UUID,
        student_id: UUID,
    ) -> int:

        stmt = select(
            func.count(WorkSubmission.id)
        ).where(
            WorkSubmission.assignment_id == assignment_id,
            WorkSubmission.student_id == student_id,
        )

        return self.db.scalar(stmt) or 0

    def create_submission(
        self,
        submission_data: dict,
    ) -> WorkSubmission:

        submission = WorkSubmission(**submission_data)

        self.db.add(submission)
        self.db.flush()
        self.db.refresh(submission)

        return submission

    def update_submission(
        self,
        submission: WorkSubmission,
        update_data: dict,
    ) -> WorkSubmission:

        for key, value in update_data.items():
            if hasattr(submission, key):
                setattr(submission, key, value)

        self.db.flush()
        self.db.refresh(submission)

        return submission

    # =====================================================
    # SUBMISSION ATTACHMENTS
    # =====================================================

    def create_submission_attachment(
        self,
        attachment_data: dict,
    ) -> WorkSubmissionAttachment:

        attachment = WorkSubmissionAttachment(
            **attachment_data
        )

        self.db.add(attachment)
        self.db.flush()
        self.db.refresh(attachment)

        return attachment

    # =====================================================
    # EVALUATION HISTORY
    # =====================================================

    def get_submissions_for_assignment(
        self,
        assignment_id: UUID,
    ) -> list[WorkSubmission]:
        stmt = (
            select(WorkSubmission)
            .where(WorkSubmission.assignment_id == assignment_id)
            .options(
                selectinload(WorkSubmission.attachments),
            )
            .order_by(
                WorkSubmission.attempt_number.desc(),
                WorkSubmission.submitted_at.desc(),
            )
        )
        return list(self.db.scalars(stmt).unique().all())

    def get_evaluation_count(
        self,
        submission_id: UUID,
    ) -> int:

        stmt = select(
            func.count(WorkSubmissionEvaluation.id)
        ).where(
            WorkSubmissionEvaluation.submission_id == submission_id
        )

        return self.db.scalar(stmt) or 0

    def create_evaluation(
        self,
        evaluation_data: dict,
    ) -> WorkSubmissionEvaluation:

        evaluation = WorkSubmissionEvaluation(
            **evaluation_data
        )

        self.db.add(evaluation)
        self.db.flush()
        self.db.refresh(evaluation)

        return evaluation
