
from datetime import date
from uuid import UUID

from sqlalchemy import and_, or_
from sqlalchemy.orm import Session, selectinload

from app.models.activities import (
    Activity,
    ActivityParticipant,
)
from app.models.organization import Batch
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)


class ActivityRepository:
    """Database operations for Activities Management."""

    def __init__(self, db: Session):
        self.db = db

    # --------------------------------------------------
    # FACULTY
    # --------------------------------------------------

    def get_faculty_by_user_id(
        self,
        user_id: UUID,
    ) -> Faculty | None:
        return (
            self.db.query(Faculty)
            .filter(
                Faculty.user_id == user_id,
                Faculty.is_active.is_(True),
            )
            .first()
        )

    def get_faculty_assigned_batch_ids(
        self,
        faculty_id: UUID,
        activity_date: date | None = None,
    ) -> set[UUID]:
        query = self.db.query(
            FacultyBatchAssignment.batch_id
        ).filter(
            FacultyBatchAssignment.faculty_id == faculty_id,
            FacultyBatchAssignment.is_active.is_(True),
        )

        if activity_date is not None:
            query = query.filter(
                or_(
                    FacultyBatchAssignment.assigned_from.is_(None),
                    FacultyBatchAssignment.assigned_from <= activity_date,
                ),
                or_(
                    FacultyBatchAssignment.assigned_until.is_(None),
                    FacultyBatchAssignment.assigned_until >= activity_date,
                ),
            )

        return {row[0] for row in query.distinct().all()}

    # --------------------------------------------------
    # ACTIVITIES
    # --------------------------------------------------

    def get_activity_by_id(
        self,
        activity_id: UUID,
    ) -> Activity | None:
        return (
            self.db.query(Activity)
            .filter(Activity.id == activity_id)
            .first()
        )

    def _build_activity_query(
        self,
        activity_type: str | None = None,
        activity_status: str | None = None,
        batch_id: UUID | None = None,
        start_date: date | None = None,
        end_date: date | None = None,
        faculty_id: UUID | None = None,
    ):
        query = self.db.query(Activity)

        if activity_type:
            query = query.filter(
                Activity.activity_type == activity_type
            )

        if activity_status:
            query = query.filter(
                Activity.status == activity_status
            )

        if batch_id:
            query = query.filter(
                Activity.batches.any(Batch.id == batch_id)
            )

        if start_date:
            query = query.filter(
                Activity.start_date >= start_date
            )

        if end_date:
            query = query.filter(
                Activity.start_date <= end_date
            )

        if faculty_id:
            assigned_activity_ids = (
                self.db.query(Activity.id)
                .join(Activity.batches)
                .join(
                    FacultyBatchAssignment,
                    FacultyBatchAssignment.batch_id == Batch.id,
                )
                .filter(
                    FacultyBatchAssignment.faculty_id == faculty_id,
                    FacultyBatchAssignment.is_active.is_(True),
                    or_(
                        FacultyBatchAssignment.assigned_from.is_(None),
                        FacultyBatchAssignment.assigned_from
                        <= Activity.start_date,
                    ),
                    or_(
                        FacultyBatchAssignment.assigned_until.is_(None),
                        FacultyBatchAssignment.assigned_until
                        >= Activity.start_date,
                    ),
                )
                .distinct()
                .subquery()
            )

            query = query.filter(
                or_(
                    Activity.coordinator_id == faculty_id,
                    Activity.id.in_(
                        self.db.query(assigned_activity_ids.c.id)
                    ),
                )
            )

        return query

    def get_activities(
        self,
        activity_type: str | None = None,
        activity_status: str | None = None,
        batch_id: UUID | None = None,
        start_date: date | None = None,
        end_date: date | None = None,
        skip: int = 0,
        limit: int = 20,
        faculty_id: UUID | None = None,
    ) -> list[Activity]:

        query = self._build_activity_query(
            activity_type=activity_type,
            activity_status=activity_status,
            batch_id=batch_id,
            start_date=start_date,
            end_date=end_date,
            faculty_id=faculty_id,
        )

        return (
            query.options(selectinload(Activity.batches))
            .distinct()
            .order_by(
                Activity.start_date.desc(),
                Activity.created_at.desc(),
            )
            .offset(skip)
            .limit(limit)
            .all()
        )

    def count_activities(
        self,
        activity_type: str | None = None,
        activity_status: str | None = None,
        batch_id: UUID | None = None,
        start_date: date | None = None,
        end_date: date | None = None,
        faculty_id: UUID | None = None,
    ) -> int:

        query = self._build_activity_query(
            activity_type=activity_type,
            activity_status=activity_status,
            batch_id=batch_id,
            start_date=start_date,
            end_date=end_date,
            faculty_id=faculty_id,
        )

        return query.distinct().count()

    def create_activity(
        self,
        activity: Activity,
    ) -> Activity:
        self.db.add(activity)
        self.db.flush()
        self.db.refresh(activity)
        return activity

    def flush(self) -> None:
        self.db.flush()

    # --------------------------------------------------
    # BATCHES
    # --------------------------------------------------

    def get_batch_by_id(
        self,
        batch_id: UUID,
    ) -> Batch | None:
        return (
            self.db.query(Batch)
            .filter(Batch.id == batch_id)
            .first()
        )

    def get_active_batches(self) -> list[Batch]:
        return (
            self.db.query(Batch)
            .filter(Batch.is_active.is_(True))
            .order_by(Batch.name.asc())
            .all()
        )

    def get_batches_by_ids(
        self,
        batch_ids: list[UUID],
    ) -> list[Batch]:

        if not batch_ids:
            return []

        return (
            self.db.query(Batch)
            .filter(
                Batch.id.in_(batch_ids),
                Batch.is_active.is_(True),
            )
            .all()
        )

    # --------------------------------------------------
    # STUDENTS
    # --------------------------------------------------

    def get_active_student(
        self,
        student_id: UUID,
    ) -> Student | None:
        return (
            self.db.query(Student)
            .filter(
                Student.id == student_id,
                Student.status == "ACTIVE",
            )
            .first()
        )

    def get_active_students_by_batch(
        self,
        batch_id: UUID,
        activity_date: date,
    ) -> list[Student]:

        return (
            self.db.query(Student)
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id == Student.id,
            )
            .join(
                Batch,
                Batch.id == StudentEnrollment.batch_id,
            )
            .filter(
                Batch.id == batch_id,
                StudentEnrollment.academic_year_id
                == Batch.academic_year_id,
                StudentEnrollment.status == "ACTIVE",
                Student.status == "ACTIVE",
                or_(
                    StudentEnrollment.start_date.is_(None),
                    StudentEnrollment.start_date <= activity_date,
                ),
                or_(
                    StudentEnrollment.end_date.is_(None),
                    StudentEnrollment.end_date >= activity_date,
                ),
            )
            .order_by(
                Student.roll_number.asc().nullslast(),
                Student.student_code.asc(),
            )
            .all()
        )

    # --------------------------------------------------
    # ACTIVITY PARTICIPANTS
    # --------------------------------------------------

    def get_participant(
        self,
        activity_id: UUID,
        student_id: UUID,
    ) -> ActivityParticipant | None:

        return (
            self.db.query(ActivityParticipant)
            .filter(
                ActivityParticipant.activity_id == activity_id,
                ActivityParticipant.student_id == student_id,
            )
            .first()
        )

    def get_participants(
        self,
        activity_id: UUID,
    ) -> list[ActivityParticipant]:

        return (
            self.db.query(ActivityParticipant)
            .filter(
                ActivityParticipant.activity_id == activity_id,
            )
            .order_by(
                ActivityParticipant.registered_at.asc()
            )
            .all()
        )

    def create_participant(
        self,
        participant: ActivityParticipant,
    ) -> ActivityParticipant:

        self.db.add(participant)
        self.db.flush()
        self.db.refresh(participant)

        return participant

    def get_participant_count(
        self,
        activity_id: UUID,
    ) -> int:

        return (
            self.db.query(ActivityParticipant)
            .filter(
                ActivityParticipant.activity_id == activity_id,
                ActivityParticipant.status != "WITHDRAWN",
            )
            .count()
        )
