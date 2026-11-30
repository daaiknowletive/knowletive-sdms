
from datetime import date
from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.orm import (
    Session,
    selectinload,
    joinedload,
    aliased,
)

from app.models.identity import User
from app.models.organization import Batch
from app.models.student_tracker import (
    StudentDailyTracker,
    TrackerStatus,
)
from app.models.people import (
    Student,
    Faculty,
    StudentEnrollment,
    FacultyBatchAssignment,
    CollegeFacultyBatchAccess,
)


class StudentTrackerRepository:

    def __init__(self, db: Session):
        self.db = db

    # ============================================================
    # STUDENT AND FACULTY LOOKUPS
    # ============================================================

    def get_student_by_user_id(self, user_id: UUID):
        return (
            self.db.query(Student)
            .filter(Student.user_id == user_id)
            .first()
        )

    def get_faculty_by_user_id(self, user_id: UUID):
        return (
            self.db.query(Faculty)
            .filter(
                Faculty.user_id == user_id,
                Faculty.is_active.is_(True),
            )
            .first()
        )

    # ============================================================
    # COLLEGE FACULTY: AUTHORIZED BATCHES
    # ============================================================

    def get_college_faculty_batches(self, user_id: UUID):
        """
        Return only active batches explicitly authorized
        for this College Faculty account.
        """

        return (
            self.db.query(Batch)
            .join(
                CollegeFacultyBatchAccess,
                CollegeFacultyBatchAccess.batch_id == Batch.id,
            )
            .filter(
                CollegeFacultyBatchAccess.user_id == user_id,
                CollegeFacultyBatchAccess.is_active.is_(True),
                CollegeFacultyBatchAccess.revoked_at.is_(None),
                Batch.is_active.is_(True),
            )
            .distinct()
            .order_by(Batch.name.asc())
            .all()
        )

    # ============================================================
    # COLLEGE FACULTY: VERIFY TRACKER ACCESS
    # ============================================================

    def can_college_faculty_access_tracker(
        self,
        user_id: UUID,
        student_id: UUID,
        tracking_date: date,
    ) -> bool:

        result = (
            self.db.query(StudentEnrollment.id)
            .join(
                CollegeFacultyBatchAccess,
                CollegeFacultyBatchAccess.batch_id
                == StudentEnrollment.batch_id,
            )
            .join(
                Batch,
                Batch.id == StudentEnrollment.batch_id,
            )
            .join(
                Student,
                Student.id == StudentEnrollment.student_id,
            )
            .filter(
                CollegeFacultyBatchAccess.user_id == user_id,
                CollegeFacultyBatchAccess.is_active.is_(True),
                CollegeFacultyBatchAccess.revoked_at.is_(None),
                Batch.is_active.is_(True),
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.status == "ACTIVE",
                Student.status == "ACTIVE",
                (
                    StudentEnrollment.start_date.is_(None)
                    | (
                        StudentEnrollment.start_date
                        <= tracking_date
                    )
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (
                        StudentEnrollment.end_date
                        >= tracking_date
                    )
                ),
            )
            .first()
        )

        return result is not None

    # ============================================================
    # COLLEGE FACULTY: COMPLETE EXCEL EXPORT DATA
    # ============================================================

    def list_college_faculty_tracker_export(
        self,
        college_faculty_user_id: UUID,
        batch_id: UUID | None = None,
        status_filter: str | None = None,
        search: str | None = None,
    ):
        """
        Return all matching tracker records, including:
        student, batch, reviewer name and tracker tasks.

        Access is restricted to explicitly authorized batches.
        """

        reviewer_user = aliased(User)

        query = (
            self.db.query(
                StudentDailyTracker,
                Student,
                Batch,
                reviewer_user,
            )
            .join(
                Student,
                Student.id == StudentDailyTracker.student_id,
            )
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id == Student.id,
            )
            .join(
                CollegeFacultyBatchAccess,
                CollegeFacultyBatchAccess.batch_id
                == StudentEnrollment.batch_id,
            )
            .join(
                Batch,
                Batch.id == StudentEnrollment.batch_id,
            )
            .join(
                User,
                User.id == Student.user_id,
            )
            .outerjoin(
                Faculty,
                Faculty.id == StudentDailyTracker.reviewed_by,
            )
            .outerjoin(
                reviewer_user,
                reviewer_user.id == Faculty.user_id,
            )
            .filter(
                CollegeFacultyBatchAccess.user_id
                == college_faculty_user_id,
                CollegeFacultyBatchAccess.is_active.is_(True),
                CollegeFacultyBatchAccess.revoked_at.is_(None),
                Batch.is_active.is_(True),
                StudentEnrollment.status == "ACTIVE",
                Student.status == "ACTIVE",
                User.is_active.is_(True),
                (
                    StudentEnrollment.start_date.is_(None)
                    | (
                        StudentEnrollment.start_date
                        <= StudentDailyTracker.tracking_date
                    )
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (
                        StudentEnrollment.end_date
                        >= StudentDailyTracker.tracking_date
                    )
                ),
            )
        )

        # Selected batch
        if batch_id:
            query = query.filter(
                StudentEnrollment.batch_id == batch_id
            )

        # Tracker status
        if status_filter:
            query = query.filter(
                StudentDailyTracker.status == status_filter.upper()
            )

        # Student search
        if search and search.strip():
            term = f"%{search.strip()}%"

            query = query.filter(
                or_(
                    Student.student_code.ilike(term),
                    Student.roll_number.ilike(term),
                    User.full_name.ilike(term),
                    User.email.ilike(term),
                )
            )

        return (
            query
            .options(
                selectinload(StudentDailyTracker.tasks),
                joinedload(Student.user),
            )
            .distinct()
            .order_by(
                Student.user_id.asc(),
                StudentDailyTracker.tracking_date.desc(),
            )
            .all()
        )

    # ============================================================
    # TRACKER LOOKUPS
    # ============================================================

    def get_tracker_by_id(self, tracker_id: UUID):
        return (
            self.db.query(StudentDailyTracker)
            .options(
                selectinload(StudentDailyTracker.tasks)
            )
            .filter(
                StudentDailyTracker.id == tracker_id
            )
            .first()
        )

    def get_tracker_by_student_date(
        self,
        student_id: UUID,
        tracking_date: date,
    ):
        return (
            self.db.query(StudentDailyTracker)
            .options(
                selectinload(StudentDailyTracker.tasks)
            )
            .filter(
                StudentDailyTracker.student_id == student_id,
                StudentDailyTracker.tracking_date == tracking_date,
            )
            .first()
        )

    # ============================================================
    # STUDENT: LIST TRACKERS
    # ============================================================

    def list_by_student(
        self,
        student_id: UUID,
        page: int = 1,
        page_size: int = 10,
    ):
        query = (
            self.db.query(StudentDailyTracker)
            .filter(
                StudentDailyTracker.student_id == student_id
            )
        )

        total = query.count()

        items = (
            query
            .options(
                selectinload(StudentDailyTracker.tasks)
            )
            .order_by(
                StudentDailyTracker.tracking_date.desc()
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )

        return items, total

    # ============================================================
    # FACULTY: VERIFY STUDENT ACCESS
    # ============================================================

    def can_faculty_access_student(
        self,
        faculty_id: UUID,
        student_id: UUID,
        tracking_date: date,
    ) -> bool:

        result = (
            self.db.query(StudentEnrollment.id)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.batch_id
                == StudentEnrollment.batch_id,
            )
            .filter(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.status == "ACTIVE",
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (
                        FacultyBatchAssignment.assigned_from
                        <= tracking_date
                    )
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (
                        FacultyBatchAssignment.assigned_until
                        >= tracking_date
                    )
                ),
                (
                    StudentEnrollment.start_date.is_(None)
                    | (
                        StudentEnrollment.start_date
                        <= tracking_date
                    )
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (
                        StudentEnrollment.end_date
                        >= tracking_date
                    )
                ),
            )
            .first()
        )

        return result is not None

    # ============================================================
    # CREATE TRACKER
    # ============================================================

    def create(self, tracker: StudentDailyTracker):
        self.db.add(tracker)
        self.db.flush()
        self.db.refresh(tracker)
        return tracker

    # ============================================================
    # FACULTY: SUBMITTED TRACKERS
    # ============================================================

    def list_submitted_by_faculty(
        self,
        faculty_id: UUID,
        page: int = 1,
        page_size: int = 10,
    ):

        query = (
            self.db.query(
                StudentDailyTracker,
                Student,
            )
            .join(
                Student,
                Student.id == StudentDailyTracker.student_id,
            )
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id == Student.id,
            )
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.batch_id
                == StudentEnrollment.batch_id,
            )
            .filter(
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.is_active.is_(True),
                StudentEnrollment.status == "ACTIVE",
                StudentDailyTracker.status
                == TrackerStatus.SUBMITTED.value,
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (
                        FacultyBatchAssignment.assigned_from
                        <= StudentDailyTracker.tracking_date
                    )
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (
                        FacultyBatchAssignment.assigned_until
                        >= StudentDailyTracker.tracking_date
                    )
                ),
                (
                    StudentEnrollment.start_date.is_(None)
                    | (
                        StudentEnrollment.start_date
                        <= StudentDailyTracker.tracking_date
                    )
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (
                        StudentEnrollment.end_date
                        >= StudentDailyTracker.tracking_date
                    )
                ),
            )
        )

        total = (
            query.with_entities(
                func.count(
                    func.distinct(StudentDailyTracker.id)
                )
            ).scalar()
            or 0
        )

        items = (
            query
            .distinct()
            .options(
                selectinload(StudentDailyTracker.tasks)
            )
            .order_by(
                StudentDailyTracker.tracking_date.desc(),
                StudentDailyTracker.submitted_at.desc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )

        return items, total

    # ============================================================
    # FACULTY: TRACKER HISTORY
    # ============================================================

    def list_history_by_faculty(
        self,
        faculty_id: UUID,
        page: int = 1,
        page_size: int = 100,
    ):
        """Return submitted and reviewed trackers visible to faculty."""

        query = (
            self.db.query(
                StudentDailyTracker,
                Student,
            )
            .join(
                Student,
                Student.id == StudentDailyTracker.student_id,
            )
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id == Student.id,
            )
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.batch_id
                == StudentEnrollment.batch_id,
            )
            .filter(
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.is_active.is_(True),
                StudentEnrollment.status == "ACTIVE",
                StudentDailyTracker.status.in_(
                    [
                        TrackerStatus.SUBMITTED.value,
                        TrackerStatus.REVIEWED.value,
                    ]
                ),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (
                        FacultyBatchAssignment.assigned_from
                        <= StudentDailyTracker.tracking_date
                    )
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (
                        FacultyBatchAssignment.assigned_until
                        >= StudentDailyTracker.tracking_date
                    )
                ),
                (
                    StudentEnrollment.start_date.is_(None)
                    | (
                        StudentEnrollment.start_date
                        <= StudentDailyTracker.tracking_date
                    )
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (
                        StudentEnrollment.end_date
                        >= StudentDailyTracker.tracking_date
                    )
                ),
            )
        )

        total = (
            query.with_entities(
                func.count(
                    func.distinct(StudentDailyTracker.id)
                )
            ).scalar()
            or 0
        )

        items = (
            query
            .distinct()
            .options(
                selectinload(StudentDailyTracker.tasks)
            )
            .order_by(
                StudentDailyTracker.tracking_date.asc(),
                StudentDailyTracker.submitted_at.asc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )

        return items, total

    # ============================================================
    # COLLEGE FACULTY: TRACKERS WITH BATCH FILTER
    # ============================================================

    def list_trackers_for_college_faculty(
        self,
        college_faculty_user_id: UUID,
        page: int = 1,
        page_size: int = 20,
        status_filter: str | None = None,
        search: str | None = None,
        batch_id: UUID | None = None,
    ):
        """
        List trackers only for students in explicitly
        authorized active batches.
        """

        query = (
            self.db.query(
                StudentDailyTracker,
                Student,
            )
            .join(
                Student,
                Student.id == StudentDailyTracker.student_id,
            )
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id == Student.id,
            )
            .join(
                CollegeFacultyBatchAccess,
                CollegeFacultyBatchAccess.batch_id
                == StudentEnrollment.batch_id,
            )
            .join(
                User,
                User.id == Student.user_id,
            )
            .join(
                Batch,
                Batch.id == StudentEnrollment.batch_id,
            )
            .filter(
                CollegeFacultyBatchAccess.user_id
                == college_faculty_user_id,
                CollegeFacultyBatchAccess.is_active.is_(True),
                CollegeFacultyBatchAccess.revoked_at.is_(None),
                Batch.is_active.is_(True),
                StudentEnrollment.status == "ACTIVE",
                Student.status == "ACTIVE",
                User.is_active.is_(True),
                (
                    StudentEnrollment.start_date.is_(None)
                    | (
                        StudentEnrollment.start_date
                        <= StudentDailyTracker.tracking_date
                    )
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (
                        StudentEnrollment.end_date
                        >= StudentDailyTracker.tracking_date
                    )
                ),
            )
        )

        # Selected batch filter
        if batch_id:
            query = query.filter(
                StudentEnrollment.batch_id == batch_id
            )

        # Tracker status filter
        if status_filter:
            query = query.filter(
                StudentDailyTracker.status == status_filter.upper()
            )

        # Student search filter
        if search and search.strip():
            term = f"%{search.strip()}%"

            query = query.filter(
                or_(
                    Student.student_code.ilike(term),
                    Student.roll_number.ilike(term),
                    User.full_name.ilike(term),
                    User.email.ilike(term),
                )
            )

        total = (
            query.with_entities(
                func.count(
                    func.distinct(StudentDailyTracker.id)
                )
            ).scalar()
            or 0
        )

        items = (
            query
            .distinct()
            .options(
                selectinload(StudentDailyTracker.tasks),
                joinedload(Student.user),
            )
            .order_by(
                StudentDailyTracker.tracking_date.desc(),
                StudentDailyTracker.created_at.desc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )

        return items, total
