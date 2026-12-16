
from datetime import date
from uuid import UUID

from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.models.people import (
    Student,
    StudentEnrollment,
    Faculty,
    FacultyBatchAssignment,
    ExternalFacultyStudentAccess,
    ExternalFacultyInstitutionAssignment,
    StudentEducationRecord,
)
from app.models.identity import User
from app.models.organization import (
    Batch,
    Course,
    AcademicYear,
    EducationalInstitution,
)
from app.models.attendance import AttendanceSession, AttendanceRecord
from app.models.student_tracker import StudentDailyTracker, StudentTrackerTask
from app.models.activities import Activity, ActivityParticipant
from app.models.scoring import ScoringPeriod, StudentScore


class StudentActivityRepository:
    """Read-only database access for student activity monitoring."""

    def __init__(self, db: Session):
        self.db = db

    # ---------------------------------------------------------
    # COMMON STUDENT QUERY
    # ---------------------------------------------------------

    def _student_query(self):
        return (
            self.db.query(
                Student.id.label("student_id"),
                Student.student_code,
                Student.roll_number,
                Student.status.label("student_status"),
                Student.profile_photo_url,
                User.full_name.label("student_name"),
                Batch.id.label("batch_id"),
                Batch.name.label("batch_name"),
                Batch.code.label("batch_code"),
                Course.id.label("course_id"),
                Course.name.label("course_name"),
                AcademicYear.id.label("academic_year_id"),
                AcademicYear.name.label("academic_year"),
            )
            .join(User, User.id == Student.user_id)
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id == Student.id,
            )
            .join(Batch, Batch.id == StudentEnrollment.batch_id)
            .join(Course, Course.id == Batch.course_id)
            .join(
                AcademicYear,
                AcademicYear.id == StudentEnrollment.academic_year_id,
            )
            .filter(
                Student.status == "ACTIVE",
                User.is_active.is_(True),
                StudentEnrollment.status == "ACTIVE",
            )
        )

    def _apply_filters(
        self,
        query,
        search=None,
        batch_id=None,
        course_id=None,
        academic_year_id=None,
    ):
        if search:
            value = f"%{search.strip()}%"
            query = query.filter(
                or_(
                    User.full_name.ilike(value),
                    Student.student_code.ilike(value),
                    Student.roll_number.ilike(value),
                )
            )

        if batch_id:
            query = query.filter(Batch.id == batch_id)

        if course_id:
            query = query.filter(Course.id == course_id)

        if academic_year_id:
            query = query.filter(AcademicYear.id == academic_year_id)

        return query

    # ---------------------------------------------------------
    # SUPER ADMIN AND ADMIN
    # ---------------------------------------------------------

    def get_students_for_admin(
        self,
        search=None,
        batch_id=None,
        course_id=None,
        academic_year_id=None,
        skip=0,
        limit=20,
    ):
        query = self._apply_filters(
            self._student_query(),
            search,
            batch_id,
            course_id,
            academic_year_id,
        )

        return (
            query.distinct()
            .order_by(User.full_name.asc())
            .offset(skip)
            .limit(limit)
            .all()
        )

    def count_students_for_admin(
        self,
        search=None,
        batch_id=None,
        course_id=None,
        academic_year_id=None,
    ):
        query = self._apply_filters(
            self._student_query(),
            search,
            batch_id,
            course_id,
            academic_year_id,
        )

        return query.with_entities(Student.id).distinct().count()

        # ---------------------------------------------------------
    # FILTER OPTIONS
    # ---------------------------------------------------------

    def get_filter_options(self, student_query):
        """
        Return distinct filter options from the authorized
        student query supplied by the service.
        """

        # Batch dropdown options
        batches = (
            student_query.with_entities(
                Batch.id,
                Batch.name,
                Batch.code,
            )
            .distinct()
            .order_by(Batch.name.asc())
            .all()
        )

        # Course dropdown options
        courses = (
            student_query.with_entities(
                Course.id,
                Course.name,
            )
            .distinct()
            .order_by(Course.name.asc())
            .all()
        )

        # Academic year dropdown options
        academic_years = (
            student_query.with_entities(
                AcademicYear.id,
                AcademicYear.name,
            )
            .distinct()
            .order_by(AcademicYear.name.desc())
            .all()
        )

        return {
            "batches": [
                {
                    "id": str(row.id),
                    "name": row.name,
                    "code": row.code,
                }
                for row in batches
            ],
            "courses": [
                {
                    "id": str(row.id),
                    "name": row.name,
                }
                for row in courses
            ],
            "academic_years": [
                {
                    "id": str(row.id),
                    "name": row.name,
                }
                for row in academic_years
            ],
        }

    # ---------------------------------------------------------
    # INTERNAL FACULTY
    # ---------------------------------------------------------

    def _faculty_student_query(self, user_id, today):
        return (
            self._student_query()
            .join(Faculty, Faculty.user_id == user_id)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.faculty_id == Faculty.id,
            )
            .filter(
                Faculty.is_active.is_(True),
                FacultyBatchAssignment.is_active.is_(True),
                FacultyBatchAssignment.batch_id == Batch.id,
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

    def get_students_for_faculty(
        self,
        user_id,
        today,
        search=None,
        batch_id=None,
        course_id=None,
        academic_year_id=None,
        skip=0,
        limit=20,
    ):
        query = self._apply_filters(
            self._faculty_student_query(user_id, today),
            search,
            batch_id,
            course_id,
            academic_year_id,
        )

        return (
            query.distinct()
            .order_by(User.full_name.asc())
            .offset(skip)
            .limit(limit)
            .all()
        )

    def count_students_for_faculty(
        self,
        user_id,
        today,
        search=None,
        batch_id=None,
        course_id=None,
        academic_year_id=None,
    ):
        query = self._apply_filters(
            self._faculty_student_query(user_id, today),
            search,
            batch_id,
            course_id,
            academic_year_id,
        )

        return query.with_entities(Student.id).distinct().count()

    # ---------------------------------------------------------
    # EXTERNAL / COLLEGE FACULTY
    # ---------------------------------------------------------

    def _college_faculty_student_query(self, user_id, today):
        valid_affiliation = (
            self.db.query(ExternalFacultyInstitutionAssignment.id)
            .join(
                EducationalInstitution,
                EducationalInstitution.id
                == ExternalFacultyInstitutionAssignment.institution_id,
            )
            .join(
                StudentEducationRecord,
                StudentEducationRecord.institution_id
                == ExternalFacultyInstitutionAssignment.institution_id,
            )
            .filter(
                ExternalFacultyInstitutionAssignment.user_id == user_id,
                ExternalFacultyInstitutionAssignment.is_active.is_(True),
                EducationalInstitution.is_active.is_(True),
                StudentEducationRecord.student_id == Student.id,
                StudentEducationRecord.is_current.is_(True),
                or_(
                    ExternalFacultyInstitutionAssignment.assigned_from.is_(None),
                    ExternalFacultyInstitutionAssignment.assigned_from <= today,
                ),
                or_(
                    ExternalFacultyInstitutionAssignment.assigned_until.is_(None),
                    ExternalFacultyInstitutionAssignment.assigned_until >= today,
                ),
            )
            .exists()
        )

        return (
            self._student_query()
            .join(
                ExternalFacultyStudentAccess,
                ExternalFacultyStudentAccess.student_id == Student.id,
            )
            .filter(
                ExternalFacultyStudentAccess.user_id == user_id,
                ExternalFacultyStudentAccess.is_active.is_(True),
                ExternalFacultyStudentAccess.access_scope == "READ_ONLY",
                ExternalFacultyStudentAccess.revoked_at.is_(None),
                or_(
                    ExternalFacultyStudentAccess.valid_from.is_(None),
                    ExternalFacultyStudentAccess.valid_from <= today,
                ),
                or_(
                    ExternalFacultyStudentAccess.valid_until.is_(None),
                    ExternalFacultyStudentAccess.valid_until >= today,
                ),
                valid_affiliation,
            )
        )

    def get_students_for_college_faculty(
        self,
        user_id,
        today,
        search=None,
        batch_id=None,
        course_id=None,
        academic_year_id=None,
        skip=0,
        limit=20,
    ):
        query = self._apply_filters(
            self._college_faculty_student_query(user_id, today),
            search,
            batch_id,
            course_id,
            academic_year_id,
        )

        return (
            query.distinct()
            .order_by(User.full_name.asc())
            .offset(skip)
            .limit(limit)
            .all()
        )

    def count_students_for_college_faculty(
        self,
        user_id,
        today,
        search=None,
        batch_id=None,
        course_id=None,
        academic_year_id=None,
    ):
        query = self._apply_filters(
            self._college_faculty_student_query(user_id, today),
            search,
            batch_id,
            course_id,
            academic_year_id,
        )

        return query.with_entities(Student.id).distinct().count()

    # ---------------------------------------------------------
    # DIRECT STUDENT ACCESS
    # ---------------------------------------------------------

    def get_student(self, student_id):
        return (
            self.db.query(Student)
            .join(User, User.id == Student.user_id)
            .filter(
                Student.id == student_id,
                Student.status == "ACTIVE",
                User.is_active.is_(True),
            )
            .first()
        )

    def has_student_access(self, role, user_id, student_id, today):
        """Check access directly; never depend on list pagination."""

        if role in {"SUPER_ADMIN", "ADMIN"}:
            return (
                self.db.query(Student.id)
                .join(User, User.id == Student.user_id)
                .filter(
                    Student.id == student_id,
                    Student.status == "ACTIVE",
                    User.is_active.is_(True),
                )
                .first()
                is not None
            )

        if role == "FACULTY":
            return (
                self.db.query(Student.id)
                .join(
                    StudentEnrollment,
                    StudentEnrollment.student_id == Student.id,
                )
                .join(
                    FacultyBatchAssignment,
                    FacultyBatchAssignment.batch_id
                    == StudentEnrollment.batch_id,
                )
                .join(
                    Faculty,
                    Faculty.id == FacultyBatchAssignment.faculty_id,
                )
                .join(User, User.id == Student.user_id)
                .filter(
                    Student.id == student_id,
                    Student.status == "ACTIVE",
                    User.is_active.is_(True),
                    StudentEnrollment.status == "ACTIVE",
                    Faculty.user_id == user_id,
                    Faculty.is_active.is_(True),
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
                .first()
                is not None
            )

        if role == "COLLEGE_FACULTY":
            query = self._college_faculty_student_query(user_id, today)
            return (
                query.filter(Student.id == student_id)
                .with_entities(Student.id)
                .first()
                is not None
            )

        return False

    # ---------------------------------------------------------
    # HISTORICAL ACCESS WINDOWS
    # ---------------------------------------------------------

    def get_faculty_access_windows(self, user_id, student_id):
        """Return valid historical assignment windows for this student."""

        rows = (
            self.db.query(
                FacultyBatchAssignment.assigned_from,
                FacultyBatchAssignment.assigned_until,
                StudentEnrollment.start_date,
                StudentEnrollment.end_date,
                Batch.start_date,
                Batch.end_date,
            )
            .join(
                Faculty,
                Faculty.id == FacultyBatchAssignment.faculty_id,
            )
            .join(
                StudentEnrollment,
                StudentEnrollment.batch_id == FacultyBatchAssignment.batch_id,
            )
            .join(Batch, Batch.id == StudentEnrollment.batch_id)
            .filter(
                Faculty.user_id == user_id,
                Faculty.is_active.is_(True),
                FacultyBatchAssignment.is_active.is_(True),
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.status == "ACTIVE",
            )
            .all()
        )

        windows = []

        for row in rows:
            starts = [
                value for value in (
                    row.assigned_from,
                    row.start_date,
                    row[4],
                )
                if value is not None
            ]
            ends = [
                value for value in (
                    row.assigned_until,
                    row.end_date,
                    row[5],
                )
                if value is not None
            ]

            windows.append({
                "start": max(starts) if starts else None,
                "end": min(ends) if ends else None,
            })

        return windows

    def get_college_faculty_access_windows(
        self, user_id, student_id
    ):
        rows = (
            self.db.query(
                ExternalFacultyStudentAccess.valid_from,
                ExternalFacultyStudentAccess.valid_until,
                ExternalFacultyInstitutionAssignment.assigned_from,
                ExternalFacultyInstitutionAssignment.assigned_until,
            )
            .join(
                ExternalFacultyInstitutionAssignment,
                ExternalFacultyInstitutionAssignment.user_id
                == ExternalFacultyStudentAccess.user_id,
            )
            .join(
                EducationalInstitution,
                EducationalInstitution.id
                == ExternalFacultyInstitutionAssignment.institution_id,
            )
            .join(
                StudentEducationRecord,
                and_(
                    StudentEducationRecord.institution_id
                    == ExternalFacultyInstitutionAssignment.institution_id,
                    StudentEducationRecord.student_id
                    == ExternalFacultyStudentAccess.student_id,
                ),
            )
            .filter(
                ExternalFacultyStudentAccess.user_id == user_id,
                ExternalFacultyStudentAccess.student_id == student_id,
                ExternalFacultyStudentAccess.is_active.is_(True),
                ExternalFacultyStudentAccess.access_scope == "READ_ONLY",
                ExternalFacultyStudentAccess.revoked_at.is_(None),
                ExternalFacultyInstitutionAssignment.is_active.is_(True),
                EducationalInstitution.is_active.is_(True),
                StudentEducationRecord.is_current.is_(True),
            )
            .all()
        )

        windows = []

        for row in rows:
            starts = [
                value for value in (row.valid_from, row.assigned_from)
                if value is not None
            ]
            ends = [
                value for value in (row.valid_until, row.assigned_until)
                if value is not None
            ]

            windows.append({
                "start": max(starts) if starts else None,
                "end": min(ends) if ends else None,
            })

        return windows

    # ---------------------------------------------------------
    # ATTENDANCE HISTORY
    # ---------------------------------------------------------

    def get_attendance_history(
        self, student_id, from_date=None, to_date=None
    ):
        query = (
            self.db.query(
                AttendanceRecord,
                AttendanceSession.attendance_date,
            )
            .join(
                AttendanceSession,
                AttendanceSession.id == AttendanceRecord.session_id,
            )
            .filter(AttendanceRecord.student_id == student_id)
        )

        if from_date:
            query = query.filter(
                AttendanceSession.attendance_date >= from_date
            )

        if to_date:
            query = query.filter(
                AttendanceSession.attendance_date <= to_date
            )

        return query.order_by(
            AttendanceSession.attendance_date.desc()
        ).all()

    # ---------------------------------------------------------
    # DAILY TRACKER HISTORY
    # ---------------------------------------------------------

    def get_tracker_history(
        self, student_id, from_date=None, to_date=None
    ):
        query = self.db.query(StudentDailyTracker).filter(
            StudentDailyTracker.student_id == student_id,
            StudentDailyTracker.status.in_(["SUBMITTED", "REVIEWED"]),
        )

        if from_date:
            query = query.filter(
                StudentDailyTracker.tracking_date >= from_date
            )

        if to_date:
            query = query.filter(
                StudentDailyTracker.tracking_date <= to_date
            )

        return query.order_by(
            StudentDailyTracker.tracking_date.desc()
        ).all()

    def get_tracker_tasks(self, tracker_id):
        return (
            self.db.query(StudentTrackerTask)
            .filter(StudentTrackerTask.tracker_id == tracker_id)
            .order_by(StudentTrackerTask.created_at.asc())
            .all()
        )

    def get_tracker_tasks_by_trackers(self, tracker_ids: list) -> dict:
        """Batch-fetch tracker tasks keyed by tracker_id in one SQL query."""
        if not tracker_ids:
            return {}
        rows = (
            self.db.query(StudentTrackerTask)
            .filter(StudentTrackerTask.tracker_id.in_(tracker_ids))
            .order_by(StudentTrackerTask.created_at.asc())
            .all()
        )
        by_tracker: dict = {}
        for task in rows:
            by_tracker.setdefault(task.tracker_id, []).append(task)
        return by_tracker

    # ---------------------------------------------------------
    # ACTIVITY HISTORY
    # ---------------------------------------------------------

    def get_activity_history(
        self, student_id, from_date=None, to_date=None
    ):
        query = (
            self.db.query(ActivityParticipant, Activity)
            .join(
                Activity,
                Activity.id == ActivityParticipant.activity_id,
            )
            .filter(
                ActivityParticipant.student_id == student_id,
                ActivityParticipant.status != "WITHDRAWN",
            )
        )

        if from_date:
            query = query.filter(Activity.start_date >= from_date)

        if to_date:
            query = query.filter(Activity.start_date <= to_date)

        return query.order_by(Activity.start_date.desc()).all()

    # ---------------------------------------------------------
    # PUBLISHED SCORING HISTORY
    # ---------------------------------------------------------

    def get_scoring_history(
        self, student_id, from_date=None, to_date=None
    ):
        query = (
            self.db.query(StudentScore, ScoringPeriod)
            .join(
                ScoringPeriod,
                ScoringPeriod.id == StudentScore.period_id,
            )
            .filter(
                StudentScore.student_id == student_id,
                StudentScore.status == "PUBLISHED",
            )
        )

        if from_date:
            query = query.filter(ScoringPeriod.end_date >= from_date)

        if to_date:
            query = query.filter(ScoringPeriod.start_date <= to_date)

        return query.order_by(
            ScoringPeriod.end_date.desc()
        ).all()
