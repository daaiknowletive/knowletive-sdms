
from datetime import date
from typing import Optional
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.activities import (
    Activity,
    ActivityParticipant,
    ActivityStatus,
    ParticipationStatus,
)
from app.models.people import StudentEnrollment
from app.repositories.activity_repository import ActivityRepository


class ActivityService:
    def __init__(self, db: Session):
        self.db = db
        self.repository = ActivityRepository(db)

    # --------------------------------------------------
    # AUTHORIZATION
    # --------------------------------------------------

    @staticmethod
    def _role_code(current_user) -> str:
        return (
            current_user.role.code.upper()
            if current_user.role
            else ""
        )

    def _faculty_id(self, current_user) -> UUID:
        faculty = self.repository.get_faculty_by_user_id(
            current_user.id
        )

        if not faculty:
            raise PermissionError(
                "Active faculty profile not found."
            )

        return faculty.id

    def _check_activity_access(
        self,
        activity: Activity,
        current_user,
    ):
        role = self._role_code(current_user)

        if role in {"SUPER_ADMIN", "ADMIN"}:
            return

        if role != "FACULTY":
            raise PermissionError(
                "You are not authorized to access this activity."
            )

        faculty_id = self._faculty_id(current_user)

        if activity.coordinator_id == faculty_id:
            return

        assigned_batch_ids = (
            self.repository.get_faculty_assigned_batch_ids(
                faculty_id,
                activity.start_date,
            )
        )

        activity_batch_ids = {
            batch.id for batch in activity.batches
        }

        if not assigned_batch_ids.intersection(activity_batch_ids):
            raise PermissionError(
                "This activity is outside your assigned batches."
            )

    @staticmethod
    def _validate_date_range(
        start_date: date,
        end_date: Optional[date],
    ):
        if end_date and end_date < start_date:
            raise ValueError(
                "Activity end date cannot be before start date."
            )

    # --------------------------------------------------
    # LIST ACTIVITIES
    # --------------------------------------------------

    def list_activities(
        self,
        current_user,
        activity_type: Optional[str] = None,
        activity_status: Optional[str] = None,
        batch_id: Optional[UUID] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        page: int = 1,
        page_size: int = 20,
    ):
        role = self._role_code(current_user)

        if role not in {"SUPER_ADMIN", "ADMIN", "FACULTY"}:
            raise PermissionError(
                "You are not authorized to view activities."
            )

        if page < 1 or page_size < 1:
            raise ValueError(
                "Page and page size must be positive."
            )

        faculty_id = (
            self._faculty_id(current_user)
            if role == "FACULTY"
            else None
        )

        skip = (page - 1) * page_size

        filters = {
            "activity_type": activity_type,
            "activity_status": activity_status,
            "batch_id": batch_id,
            "start_date": start_date,
            "end_date": end_date,
            "faculty_id": faculty_id,
        }

        items = self.repository.get_activities(
            **filters,
            skip=skip,
            limit=page_size,
        )

        total = self.repository.count_activities(
            **filters
        )

        return {
            "items": items,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (
                    (total + page_size - 1) // page_size
                ),
            },
        }

    # --------------------------------------------------
    # GET ACTIVITY
    # --------------------------------------------------

    def get_activity(
        self,
        activity_id: UUID,
        current_user,
    ):
        activity = self.repository.get_activity_by_id(
            activity_id
        )

        if not activity:
            raise ValueError("Activity not found.")

        self._check_activity_access(
            activity,
            current_user,
        )

        return activity

    # --------------------------------------------------
    # CREATE ACTIVITY
    # --------------------------------------------------

    def create_activity(
        self,
        data: dict,
        current_user,
    ):
        role = self._role_code(current_user)

        if role not in {"SUPER_ADMIN", "ADMIN", "FACULTY"}:
            raise PermissionError(
                "You are not authorized to create activities."
            )

        activity_data = dict(data)
        batch_ids = activity_data.pop("batch_ids", None) or []

        if not batch_ids:
            raise ValueError(
                "Select at least one batch for the activity."
            )

        batch_ids = list(set(batch_ids))

        batches = self.repository.get_batches_by_ids(
            batch_ids
        )

        if len(batches) != len(batch_ids):
            raise ValueError(
                "One or more selected batches are invalid or inactive."
            )

        start_date = activity_data.get("start_date")
        end_date = activity_data.get("end_date")

        if not start_date:
            raise ValueError("Activity start date is required.")

        self._validate_date_range(start_date, end_date)

        if role == "FACULTY":
            faculty_id = self._faculty_id(current_user)

            if activity_data.get("coordinator_id") not in (
                None,
                faculty_id,
            ):
                raise PermissionError(
                    "Faculty can create activities only as their own coordinator."
                )

            assigned_batch_ids = (
                self.repository.get_faculty_assigned_batch_ids(
                    faculty_id,
                    start_date,
                )
            )

            if not set(batch_ids).issubset(assigned_batch_ids):
                raise PermissionError(
                    "You can create activities only for your assigned batches."
                )

            activity_data["coordinator_id"] = faculty_id

        activity_data["created_by"] = current_user.id
        activity_data["batches"] = batches

        try:
            activity = Activity(**activity_data)

            self.repository.create_activity(activity)

            self.db.commit()
            self.db.refresh(activity)

            return activity

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Activity could not be created because one or more references are invalid."
            )

        except Exception:
            self.db.rollback()
            raise

    # --------------------------------------------------
    # UPDATE ACTIVITY
    # --------------------------------------------------

    def update_activity(
        self,
        activity_id: UUID,
        data: dict,
        current_user,
    ):
        activity = self.get_activity(
            activity_id,
            current_user,
        )

        role = self._role_code(current_user)

        if role == "FACULTY":
            faculty_id = self._faculty_id(current_user)

            if activity.coordinator_id != faculty_id:
                raise PermissionError(
                    "Only the activity coordinator can update this activity."
                )

        update_data = dict(data)
        batch_ids = update_data.pop("batch_ids", None)

        new_start_date = update_data.get(
            "start_date",
            activity.start_date,
        )

        new_end_date = update_data.get(
            "end_date",
            activity.end_date,
        )

        self._validate_date_range(
            new_start_date,
            new_end_date,
        )

        try:
            if batch_ids is not None:
                batch_ids = list(set(batch_ids))

                if not batch_ids:
                    raise ValueError(
                        "Select at least one batch for the activity."
                    )

                batches = self.repository.get_batches_by_ids(
                    batch_ids
                )

                if len(batches) != len(batch_ids):
                    raise ValueError(
                        "One or more selected batches are invalid or inactive."
                    )

                if role == "FACULTY":
                    faculty_id = self._faculty_id(current_user)

                    assigned_batch_ids = (
                        self.repository.get_faculty_assigned_batch_ids(
                            faculty_id,
                            new_start_date,
                        )
                    )

                    if not set(batch_ids).issubset(
                        assigned_batch_ids
                    ):
                        raise PermissionError(
                            "You can assign only your currently assigned batches."
                        )

                activity.batches = batches

            for key, value in update_data.items():
                if hasattr(activity, key):
                    setattr(activity, key, value)

            self.db.commit()
            self.db.refresh(activity)

            return activity

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Activity update failed due to invalid data."
            )

        except Exception:
            self.db.rollback()
            raise

    # --------------------------------------------------
    # CHANGE ACTIVITY STATUS
    # --------------------------------------------------

    def change_activity_status(
        self,
        activity_id: UUID,
        new_status: str,
        current_user,
    ):
        activity = self.get_activity(
            activity_id,
            current_user,
        )

        role = self._role_code(current_user)

        if role == "FACULTY":
            faculty_id = self._faculty_id(current_user)

            if activity.coordinator_id != faculty_id:
                raise PermissionError(
                    "Only the activity coordinator can change its status."
                )

        try:
            activity.status = ActivityStatus(
                new_status
            ).value

        except ValueError:
            raise ValueError("Invalid activity status.")

        self.db.commit()
        self.db.refresh(activity)

        return activity

    # --------------------------------------------------
    # REGISTER STUDENT
    # --------------------------------------------------

    def register_student(
        self,
        activity_id: UUID,
        student_id: UUID,
        current_user,
    ):
        activity = self.get_activity(
            activity_id,
            current_user,
        )

        if activity.status not in {
            ActivityStatus.PLANNED.value,
            ActivityStatus.ONGOING.value,
        }:
            raise ValueError(
                "Students cannot be registered for this activity."
            )

        student = self.repository.get_active_student(
            student_id
        )

        if not student:
            raise ValueError("Active student not found.")

        activity_batch_ids = {
            batch.id for batch in activity.batches
        }

        if not activity_batch_ids:
            raise ValueError(
                "This activity has no assigned batches."
            )

        active_enrollment = (
            self.db.query(StudentEnrollment)
            .join(
                # Join Batch to verify the academic year.
                __import__(
                    "app.models.organization",
                    fromlist=["Batch"],
                ).Batch,
                StudentEnrollment.batch_id
                == __import__(
                    "app.models.organization",
                    fromlist=["Batch"],
                ).Batch.id,
            )
            .filter(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.batch_id.in_(
                    activity_batch_ids
                ),
                StudentEnrollment.academic_year_id
                == __import__(
                    "app.models.organization",
                    fromlist=["Batch"],
                ).Batch.academic_year_id,
                StudentEnrollment.status == "ACTIVE",
                (
                    StudentEnrollment.start_date.is_(None)
                    | (
                        StudentEnrollment.start_date
                        <= activity.start_date
                    )
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (
                        StudentEnrollment.end_date
                        >= activity.start_date
                    )
                ),
            )
            .first()
        )

        if not active_enrollment:
            raise ValueError(
                "Student is not actively enrolled in any batch assigned to this activity."
            )

        existing = self.repository.get_participant(
            activity_id,
            student_id,
        )

        if existing:
            raise ValueError(
                "Student is already registered for this activity."
            )

        participant_count = (
            self.repository.get_participant_count(
                activity_id
            )
        )

        if (
            activity.maximum_participants is not None
            and participant_count >= activity.maximum_participants
        ):
            raise ValueError(
                "Activity has reached its maximum participant limit."
            )

        try:
            participant = ActivityParticipant(
                activity_id=activity_id,
                student_id=student_id,
                status=ParticipationStatus.REGISTERED.value,
            )

            self.repository.create_participant(
                participant
            )

            self.db.commit()
            self.db.refresh(participant)

            return participant

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Student registration failed. The student may already be registered."
            )

        except Exception:
            self.db.rollback()
            raise

    # --------------------------------------------------
    # UPDATE PARTICIPANT
    # --------------------------------------------------

    def update_participant(
        self,
        activity_id: UUID,
        student_id: UUID,
        data: dict,
        current_user,
    ):
        activity = self.get_activity(
            activity_id,
            current_user,
        )

        role = self._role_code(current_user)

        if role == "FACULTY":
            faculty_id = self._faculty_id(current_user)

            if activity.coordinator_id != faculty_id:
                raise PermissionError(
                    "Only the activity coordinator can update participants."
                )

        participant = self.repository.get_participant(
            activity_id,
            student_id,
        )

        if not participant:
            raise ValueError(
                "Activity participant not found."
            )

        update_data = dict(data)

        if "status" in update_data:
            try:
                update_data["status"] = ParticipationStatus(
                    update_data["status"]
                ).value
            except ValueError:
                raise ValueError(
                    "Invalid participation status."
                )

        if (
            "score" in update_data
            and update_data["score"] is not None
            and update_data["score"] < 0
        ):
            raise ValueError(
                "Participant score cannot be negative."
            )

        for key, value in update_data.items():
            if key in {"status", "score", "feedback"}:
                setattr(participant, key, value)

        try:
            self.db.commit()
            self.db.refresh(participant)

            return participant

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Participant update failed due to invalid data."
            )

        except Exception:
            self.db.rollback()
            raise

    # --------------------------------------------------
    # LIST PARTICIPANTS
    # --------------------------------------------------

    def list_participants(
        self,
        activity_id: UUID,
        current_user,
    ):
        activity = self.get_activity(
            activity_id,
            current_user,
        )

        return self.repository.get_participants(
            activity.id
        )
