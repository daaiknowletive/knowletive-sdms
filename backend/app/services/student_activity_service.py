
from datetime import date
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.repositories.student_activity_repository import (
    StudentActivityRepository,
)


class StudentActivityService:
    """Read-only business logic for student activity monitoring."""

    REQUIRED_PERMISSIONS = {
        "students.view",
        "attendance.view",
        "student_tracker.view",
        "activities.view",
        "scoring.view",
    }

    ALLOWED_ROLES = {
        "SUPER_ADMIN",
        "ADMIN",
        "FACULTY",
        "COLLEGE_FACULTY",
    }

    def __init__(self, db: Session):
        self.db = db
        self.repository = StudentActivityRepository(db)

    # ---------------------------------------------------------
    # AUTHORIZATION
    # ---------------------------------------------------------

    def _get_role(self, current_user):
        if not current_user.role:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User role is not configured",
            )

        return current_user.role.code.upper()

    def _validate_role(self, current_user):
        role = self._get_role(current_user)

        if role not in self.ALLOWED_ROLES:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your role cannot access student activity monitoring",
            )

        granted = {
            permission.code
            for permission in current_user.role.permissions
        }

        if not self.REQUIRED_PERMISSIONS.issubset(granted):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for student activity monitoring",
            )

        return role

    # ---------------------------------------------------------
    # HISTORICAL DATE ACCESS
    # ---------------------------------------------------------

    @staticmethod
    def _event_date_allowed(event_date, access_windows):
        if event_date is None:
            return False

        for window in access_windows:
            start = window["start"]
            end = window["end"]

            if start is not None and event_date < start:
                continue

            if end is not None and event_date > end:
                continue

            return True

        return False

    def _get_access_windows(self, role, current_user, student_id):
        if role == "FACULTY":
            return self.repository.get_faculty_access_windows(
                current_user.id,
                student_id,
            )

        if role == "COLLEGE_FACULTY":
            return self.repository.get_college_faculty_access_windows(
                current_user.id,
                student_id,
            )

        return None

    # ---------------------------------------------------------
    # STUDENT LIST
    # ---------------------------------------------------------

    def get_students(
        self,
        current_user,
        search=None,
        batch_id=None,
        course_id=None,
        academic_year_id=None,
        page=1,
        page_size=20,
    ):
        role = self._validate_role(current_user)

        if page < 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Page must be greater than zero",
            )

        if page_size < 1 or page_size > 100:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Page size must be between 1 and 100",
            )

        skip = (page - 1) * page_size
        today = date.today()

        filters = {
            "search": search,
            "batch_id": batch_id,
            "course_id": course_id,
            "academic_year_id": academic_year_id,
        }

        if role in {"SUPER_ADMIN", "ADMIN"}:
            students = self.repository.get_students_for_admin(
                **filters,
                skip=skip,
                limit=page_size,
            )

            total = self.repository.count_students_for_admin(**filters)

        elif role == "FACULTY":
            students = self.repository.get_students_for_faculty(
                user_id=current_user.id,
                today=today,
                **filters,
                skip=skip,
                limit=page_size,
            )

            total = self.repository.count_students_for_faculty(
                user_id=current_user.id,
                today=today,
                **filters,
            )

        else:
            students = self.repository.get_students_for_college_faculty(
                user_id=current_user.id,
                today=today,
                **filters,
                skip=skip,
                limit=page_size,
            )

            total = self.repository.count_students_for_college_faculty(
                user_id=current_user.id,
                today=today,
                **filters,
            )

        return {
            "items": [
                {
                    "student_id": str(student.student_id),
                    "student_code": student.student_code,
                    "roll_number": student.roll_number,
                    "student_name": student.student_name,
                    "student_status": student.student_status,
                    "profile_photo_url": student.profile_photo_url,
                    "profile_pic_url": student.profile_photo_url,
                    "batch_id": str(student.batch_id),
                    "batch_name": student.batch_name,
                    "batch_code": student.batch_code,
                    "course_id": str(student.course_id),
                    "course_name": student.course_name,
                    "academic_year_id": str(student.academic_year_id),
                    "academic_year": student.academic_year,
                }
                for student in students
            ],
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (total + page_size - 1) // page_size,
            },
        }
        # ---------------------------------------------------------
    # STUDENT ACTIVITY FILTER OPTIONS
    # ---------------------------------------------------------

    def get_filter_options(self, current_user):
        """
        Return role-based filter options for Student Activity
        Monitoring.

        Options are generated only from students accessible
        to the currently logged-in user.
        """

        role = self._validate_role(current_user)
        today = date.today()

        # SUPER ADMIN and ADMIN
        if role in {"SUPER_ADMIN", "ADMIN"}:
            student_query = self.repository._student_query()

        # INTERNAL FACULTY
        elif role == "FACULTY":
            student_query = self.repository._faculty_student_query(
                user_id=current_user.id,
                today=today,
            )

        # EXTERNAL / COLLEGE FACULTY
        elif role == "COLLEGE_FACULTY":
            student_query = (
                self.repository._college_faculty_student_query(
                    user_id=current_user.id,
                    today=today,
                )
            )

        else:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to access filter options",
            )

        return self.repository.get_filter_options(student_query)

    # ---------------------------------------------------------
    # DIRECT STUDENT ACCESS VALIDATION
    # ---------------------------------------------------------

    def _validate_student_access(self, current_user, student_id):
        role = self._validate_role(current_user)

        student = self.repository.get_student(student_id)

        if student is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student not found",
            )

        allowed = self.repository.has_student_access(
            role=role,
            user_id=current_user.id,
            student_id=student_id,
            today=date.today(),
        )

        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student not found or you are not authorized to view this student",
            )

        return student, role

    # ---------------------------------------------------------
    # STUDENT TIMELINE
    # ---------------------------------------------------------

    def get_student_timeline(
        self,
        current_user,
        student_id: UUID,
        from_date=None,
        to_date=None,
    ):
        student, role = self._validate_student_access(
            current_user,
            student_id,
        )

        if from_date and to_date and from_date > to_date:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="From date cannot be later than to date",
            )

        access_windows = self._get_access_windows(
            role,
            current_user,
            student_id,
        )

        timeline = []

        def add_event(event):
            event_date = event["event_date"]

            if from_date and event_date < from_date:
                return

            if to_date and event_date > to_date:
                return

            if access_windows is not None:
                if not self._event_date_allowed(
                    event_date,
                    access_windows,
                ):
                    return

            timeline.append(event)

        # -----------------------------------------------------
        # ATTENDANCE
        # -----------------------------------------------------

        attendance_records = self.repository.get_attendance_history(
            student_id,
            from_date,
            to_date,
        )

        for record, attendance_date in attendance_records:
            add_event({
                "event_type": "ATTENDANCE",
                "event_date": attendance_date,
                "title": "Attendance",
                "status": record.status,
                "details": {
                    "late_minutes": record.late_minutes,
                    "remarks": record.remarks,
                },
            })

        # -----------------------------------------------------
        # STUDENT DAILY TRACKER
        # -----------------------------------------------------

        trackers = self.repository.get_tracker_history(
            student_id,
            from_date,
            to_date,
        )

        tasks_by_tracker = self.repository.get_tracker_tasks_by_trackers(
            [tracker.id for tracker in trackers]
        )

        for tracker in trackers:
            tasks = tasks_by_tracker.get(tracker.id, [])

            add_event({
                "event_type": "DAILY_TRACKER",
                "event_date": tracker.tracking_date,
                "title": "Student Daily Tracker",
                "status": tracker.status,
                "details": {
                    "learning_hours": float(tracker.learning_hours),
                    "daily_summary": tracker.daily_summary,
                    "achievements": tracker.achievements,
                    "challenges": tracker.challenges,
                    "faculty_feedback": tracker.faculty_feedback,
                    "reviewed_at": tracker.reviewed_at,
                    "tasks": [
                        {
                            "title": task.title,
                            "description": task.description,
                            "status": task.status,
                        }
                        for task in tasks
                    ],
                },
            })

        # -----------------------------------------------------
        # ACTIVITIES
        # -----------------------------------------------------

        activities = self.repository.get_activity_history(
            student_id,
            from_date,
            to_date,
        )

        for participant, activity in activities:
            add_event({
                "event_type": "ACTIVITY",
                "event_date": activity.start_date,
                "title": activity.title,
                "status": participant.status,
                "details": {
                    "activity_type": activity.activity_type,
                    "end_date": activity.end_date,
                    "venue": activity.venue,
                    "score": (
                        float(participant.score)
                        if participant.score is not None
                        else None
                    ),
                    "feedback": participant.feedback,
                },
            })

        # -----------------------------------------------------
        # PUBLISHED SCORES ONLY
        # -----------------------------------------------------

        scores = self.repository.get_scoring_history(
            student_id,
            from_date,
            to_date,
        )

        for score, period in scores:
            add_event({
                "event_type": "SCORING",
                "event_date": period.end_date,
                "title": period.name,
                "status": score.status,
                "details": {
                    "total_score": float(score.total_score),
                    "total_points": float(period.total_points),
                    "remarks": score.remarks,
                    "period_start": period.start_date,
                    "period_end": period.end_date,
                },
            })

        timeline.sort(
            key=lambda event: event["event_date"],
            reverse=True,
        )

        return {
            "student": {
                "student_id": str(student.id),
                "student_code": student.student_code,
                "student_name": student.user.full_name,
                "roll_number": student.roll_number,
                "status": student.status,
                "profile_photo_url": student.profile_photo_url,
                "profile_pic_url": student.profile_photo_url,
            },
            "total_events": len(timeline),
            "timeline": timeline,
        }
