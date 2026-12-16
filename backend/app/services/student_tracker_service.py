
from datetime import datetime, timezone
from math import ceil
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError

from app.core.roles import RoleCode
from app.models.identity import User
from app.models.student_tracker import (
    StudentDailyTracker,
    StudentTrackerTask,
    TrackerStatus,
)
from app.repositories.student_tracker_repository import (
    StudentTrackerRepository,
)
from app.schemas.student_tracker import (
    StudentTrackerCreate,
    StudentTrackerUpdate,
)


class StudentTrackerService:

    def __init__(self, db):
        self.db = db
        self.repository = StudentTrackerRepository(db)

    @staticmethod
    def _role(user: User):
        return user.role.code

    @staticmethod
    def _require_permission(user: User, permission: str):
        permissions = {
            item.code for item in user.role.permissions
        }

        if permission not in permissions:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )

    def _get_student(self, user: User):
        student = self.repository.get_student_by_user_id(user.id)

        if not student:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student profile not found.",
            )

        return student

    def _get_accessible_tracker(
        self,
        tracker_id: UUID,
        user: User,
    ):
        self._require_permission(user, "student_tracker.view")

        tracker = self.repository.get_tracker_by_id(tracker_id)

        if not tracker:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student tracker not found.",
            )

        role = self._role(user)

        if role == RoleCode.STUDENT:
            student = self._get_student(user)

            if tracker.student_id != student.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You cannot access another student's tracker.",
                )

        elif role == RoleCode.FACULTY:
            faculty = self.repository.get_faculty_by_user_id(user.id)

            if not faculty or not self.repository.can_faculty_access_student(
                faculty.id,
                tracker.student_id,
                tracker.tracking_date,
            ):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You cannot access this student's tracker.",
                )

        elif role == RoleCode.COLLEGE_FACULTY:
            if (
                not user.is_active
                or not self.repository.can_college_faculty_access_tracker(
                    user.id,
                    tracker.student_id,
                    tracker.tracking_date,
                )
            ):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You do not have access to this student's tracker.",
                )

        elif role not in (
            RoleCode.ADMIN,
            RoleCode.SUPER_ADMIN,
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied.",
            )

        return tracker

    # ============================================================
    # STUDENT: CREATE TRACKER
    # ============================================================

    def create_tracker(
        self,
        payload: StudentTrackerCreate,
        user: User,
    ):
        self._require_permission(user, "student_tracker.manage")

        if self._role(user) != RoleCode.STUDENT:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only students can create their daily tracker.",
            )

        student = self._get_student(user)

        existing = self.repository.get_tracker_by_student_date(
            student.id,
            payload.tracking_date,
        )

        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A tracker already exists for this date.",
            )

        tracker = StudentDailyTracker(
            student_id=student.id,
            tracking_date=payload.tracking_date,
            learning_hours=payload.learning_hours,
            daily_summary=payload.daily_summary,
            achievements=payload.achievements,
            challenges=payload.challenges,
            tomorrow_plan=payload.tomorrow_plan,
            status=TrackerStatus.DRAFT.value,
            tasks=[
                StudentTrackerTask(
                    title=task.title,
                    description=task.description,
                    status=task.status.value,
                )
                for task in payload.tasks
            ],
        )

        try:
            self.repository.create(tracker)
            self.db.commit()
            self.db.refresh(tracker)

            return self.repository.get_tracker_by_id(tracker.id)

        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A tracker already exists for this date.",
            )

        except Exception:
            self.db.rollback()
            raise

    # ============================================================
    # STUDENT: LIST MY TRACKERS
    # ============================================================

    def list_my_trackers(
        self,
        user: User,
        page: int = 1,
        page_size: int = 10,
    ):
        self._require_permission(user, "student_tracker.view")

        if self._role(user) != RoleCode.STUDENT:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This endpoint is for students.",
            )

        student = self._get_student(user)

        items, total = self.repository.list_by_student(
            student.id,
            page,
            page_size,
        )

        return {
            "items": items,
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": ceil(total / page_size) if total else 0,
        }

    # ============================================================
    # FACULTY: LIST SUBMISSIONS
    # ============================================================

    def list_faculty_submissions(
        self,
        user: User,
        page: int = 1,
        page_size: int = 10,
    ):
        self._require_permission(user, "student_tracker.view")

        if self._role(user) != RoleCode.FACULTY:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only faculty can view student submissions.",
            )

        faculty = self.repository.get_faculty_by_user_id(user.id)

        if not faculty:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Active faculty profile not found.",
            )

        items, total = self.repository.list_submitted_by_faculty(
            faculty.id,
            page,
            page_size,
        )

        return {
            "items": [
                {
                    "tracker": tracker,
                    "student": {
                        "id": student.id,
                        "student_code": student.student_code,
                        "roll_number": student.roll_number,
                        "full_name": student.user.full_name,
                        "email": student.user.email,
                        "profile_photo_url": student.profile_photo_url,
                        "profile_pic_url": student.profile_photo_url,
                    },
                }
                for tracker, student in items
            ],
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": ceil(total / page_size) if total else 0,
        }

    # ============================================================
    # FACULTY: TRACKER HISTORY
    # ============================================================

    def list_faculty_history(
        self,
        user: User,
        page: int = 1,
        page_size: int = 100,
    ):
        """List all submitted/reviewed tracker history available to faculty."""

        self._require_permission(user, "student_tracker.view")

        if self._role(user) != RoleCode.FACULTY:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only faculty can view student tracker history.",
            )

        faculty = self.repository.get_faculty_by_user_id(user.id)

        if not faculty:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Active faculty profile not found.",
            )

        items, total = self.repository.list_history_by_faculty(
            faculty.id,
            page,
            page_size,
        )

        return {
            "items": [
                {
                    "tracker": tracker,
                    "student": {
                        "id": student.id,
                        "student_code": student.student_code,
                        "roll_number": student.roll_number,
                        "full_name": student.user.full_name,
                        "email": student.user.email,
                        "profile_photo_url": student.profile_photo_url,
                        "profile_pic_url": student.profile_photo_url,
                    },
                }
                for tracker, student in items
            ],
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": ceil(total / page_size) if total else 0,
        }

    # ============================================================
    # COLLEGE FACULTY: TRACKERS WITH BATCH FILTER
    # ============================================================

    def list_college_faculty_trackers(
        self,
        user: User,
        page: int = 1,
        page_size: int = 20,
        status_filter: str | None = None,
        search: str | None = None,
        batch_id: UUID | None = None,
    ):
        """Read-only tracker list scoped to explicitly authorized batches."""

        self._require_permission(user, "student_tracker.view")

        if self._role(user) != RoleCode.COLLEGE_FACULTY:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only College Faculty can use this endpoint.",
            )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

        allowed_statuses = {item.value for item in TrackerStatus}

        if status_filter and status_filter.upper() not in allowed_statuses:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid tracker status filter.",
            )

        items, total = self.repository.list_trackers_for_college_faculty(
            college_faculty_user_id=user.id,
            page=page,
            page_size=page_size,
            status_filter=status_filter,
            search=search,
            batch_id=batch_id,
        )

        return {
            "items": [
                {
                    "tracker": tracker,
                    "student": {
                        "id": student.id,
                        "student_code": student.student_code,
                        "roll_number": student.roll_number,
                        "full_name": student.user.full_name,
                        "email": student.user.email,
                        "profile_photo_url": student.profile_photo_url,
                        "profile_pic_url": student.profile_photo_url,
                    },
                }
                for tracker, student in items
            ],
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": ceil(total / page_size) if total else 0,
        }

    # ============================================================
    # COLLEGE FACULTY: AUTHORIZED BATCH LIST
    # ============================================================

    def list_college_faculty_batches(self, user: User):
        """Return batches explicitly assigned to College Faculty."""

        self._require_permission(user, "student_tracker.view")

        if self._role(user) != RoleCode.COLLEGE_FACULTY:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only College Faculty can access this endpoint.",
            )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

        batches = self.repository.get_college_faculty_batches(user.id)

        return [
            {
                "id": batch.id,
                "name": batch.name,
                "code": batch.code,
            }
            for batch in batches
        ]

    # ============================================================
    # COLLEGE FACULTY: EXCEL EXPORT DATA
    # ============================================================

    def export_college_faculty_trackers(
        self,
        user: User,
        batch_id: UUID | None = None,
        status_filter: str | None = None,
        search: str | None = None,
    ):
        """Fetch all authorized tracker records for Excel export."""

        self._require_permission(user, "student_tracker.view")

        if self._role(user) != RoleCode.COLLEGE_FACULTY:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only College Faculty can export these records.",
            )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

        allowed_statuses = {item.value for item in TrackerStatus}

        if status_filter and status_filter.upper() not in allowed_statuses:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid tracker status filter.",
            )

        rows = self.repository.list_college_faculty_tracker_export(
            college_faculty_user_id=user.id,
            batch_id=batch_id,
            status_filter=status_filter,
            search=search,
        )

        return [
            {
                "tracker": tracker,
                "student": {
                    "id": student.id,
                    "student_code": student.student_code,
                    "roll_number": student.roll_number,
                    "full_name": student.user.full_name,
                    "email": student.user.email,
                },
                "batch": {
                    "id": batch.id,
                    "name": batch.name,
                    "code": batch.code,
                },
                "reviewer_name": (
                    reviewer.full_name if reviewer else None
                ),
            }
            for tracker, student, batch, reviewer in rows
        ]

    # ============================================================
    # GET TRACKER
    # ============================================================

    def get_tracker(
        self,
        tracker_id: UUID,
        user: User,
    ):
        return self._get_accessible_tracker(tracker_id, user)

    # ============================================================
    # STUDENT: UPDATE TRACKER
    # ============================================================

    def update_tracker(
        self,
        tracker_id: UUID,
        payload: StudentTrackerUpdate,
        user: User,
    ):
        self._require_permission(user, "student_tracker.manage")

        if self._role(user) != RoleCode.STUDENT:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only students can update their trackers.",
            )

        tracker = self._get_accessible_tracker(tracker_id, user)

        if tracker.status != TrackerStatus.DRAFT.value:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only draft trackers can be edited.",
            )

        for field, value in payload.model_dump(
            exclude_unset=True
        ).items():
            setattr(tracker, field, value)

        try:
            self.db.commit()
            self.db.refresh(tracker)

            return self.repository.get_tracker_by_id(tracker.id)

        except Exception:
            self.db.rollback()
            raise

    # ============================================================
    # STUDENT: SUBMIT TRACKER
    # ============================================================

    def submit_tracker(
        self,
        tracker_id: UUID,
        user: User,
    ):
        self._require_permission(user, "student_tracker.manage")

        if self._role(user) != RoleCode.STUDENT:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only students can submit their trackers.",
            )

        tracker = self._get_accessible_tracker(tracker_id, user)

        if tracker.status != TrackerStatus.DRAFT.value:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only draft trackers can be submitted.",
            )

        tracker.status = TrackerStatus.SUBMITTED.value
        tracker.submitted_at = datetime.now(timezone.utc)

        try:
            self.db.commit()
            self.db.refresh(tracker)

            return self.repository.get_tracker_by_id(tracker.id)

        except Exception:
            self.db.rollback()
            raise

    # ============================================================
    # FACULTY: REVIEW TRACKER
    # ============================================================

    def review_tracker(
        self,
        tracker_id: UUID,
        faculty_feedback: str,
        user: User,
    ):
        self._require_permission(user, "student_tracker.view")

        if self._role(user) != RoleCode.FACULTY:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only assigned faculty can review student trackers.",
            )

        faculty = self.repository.get_faculty_by_user_id(user.id)

        if not faculty:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Faculty profile not found.",
            )

        tracker = self._get_accessible_tracker(tracker_id, user)

        if tracker.status != TrackerStatus.SUBMITTED.value:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only submitted trackers can be reviewed.",
            )

        tracker.status = TrackerStatus.REVIEWED.value
        tracker.reviewed_by = faculty.id
        tracker.faculty_feedback = faculty_feedback
        tracker.reviewed_at = datetime.now(timezone.utc)

        try:
            self.db.commit()
            self.db.refresh(tracker)

            return self.repository.get_tracker_by_id(tracker.id)

        except Exception:
            self.db.rollback()
            raise
