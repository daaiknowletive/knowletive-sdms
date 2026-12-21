
from datetime import date
from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.orm import Session, selectinload

from app.models.attendance import (
    AttendanceSession,
    AttendanceRecord,
)
from app.models.organization import Batch
from app.models.people import (
    Student,
    StudentEnrollment,
    Faculty,
    FacultyBatchAssignment,
    CollegeFacultyBatchAccess,
)


class AttendanceRepository:
    def __init__(self, db: Session):
        self.db = db

    # --------------------------------------------------
    # Batches
    # --------------------------------------------------

    def get_batch_by_id(self, batch_id: UUID) -> Batch | None:
        return (
            self.db.query(Batch)
            .filter(Batch.id == batch_id)
            .first()
        )

    def get_active_batches(self) -> list[Batch]:
        """Get all active batches for Admin and Super Admin."""
        return (
            self.db.query(Batch)
            .filter(Batch.is_active.is_(True))
            .order_by(Batch.name.asc())
            .all()
        )

    def get_active_batches_for_faculty(
        self,
        faculty_id: UUID,
        attendance_date: date,
    ) -> list[Batch]:
        """Get active batches assigned to a faculty member on a date."""
        return (
            self.db.query(Batch)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.batch_id == Batch.id,
            )
            .filter(
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.is_active.is_(True),
                Batch.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (
                        FacultyBatchAssignment.assigned_from
                        <= attendance_date
                    )
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (
                        FacultyBatchAssignment.assigned_until
                        >= attendance_date
                    )
                ),
            )
            .distinct()
            .order_by(Batch.name.asc())
            .all()
        )

    def get_active_batches_for_college_faculty(
        self,
        user_id: UUID,
    ) -> list[Batch]:
        """
        Get only active batches explicitly granted to a College Faculty user.
        Revoked or inactive grants are excluded.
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

    def has_college_faculty_batch_access(
        self,
        user_id: UUID,
        batch_id: UUID,
    ) -> bool:
        """Check whether a College Faculty user currently has a grant."""
        access = (
            self.db.query(CollegeFacultyBatchAccess)
            .filter(
                CollegeFacultyBatchAccess.user_id == user_id,
                CollegeFacultyBatchAccess.batch_id == batch_id,
                CollegeFacultyBatchAccess.is_active.is_(True),
                CollegeFacultyBatchAccess.revoked_at.is_(None),
            )
            .first()
        )
        return access is not None

    # --------------------------------------------------
    # Faculty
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

    def has_faculty_batch_assignment(
        self,
        faculty_id: UUID,
        batch_id: UUID,
        attendance_date: date,
    ) -> bool:
        assignment = (
            self.db.query(FacultyBatchAssignment)
            .filter(
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.batch_id == batch_id,
                FacultyBatchAssignment.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (
                        FacultyBatchAssignment.assigned_from
                        <= attendance_date
                    )
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (
                        FacultyBatchAssignment.assigned_until
                        >= attendance_date
                    )
                ),
            )
            .first()
        )
        return assignment is not None

    # --------------------------------------------------
    # Students
    # --------------------------------------------------

    def get_active_students_by_batch(
        self,
        batch_id: UUID,
        attendance_date: date,
    ) -> list[Student]:
        """
        Get active students enrolled in the selected batch
        for the academic year associated with that batch.
        """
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
                (
                    StudentEnrollment.start_date.is_(None)
                    | (
                        StudentEnrollment.start_date
                        <= attendance_date
                    )
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (
                        StudentEnrollment.end_date
                        >= attendance_date
                    )
                ),
            )
            .order_by(
                Student.roll_number.asc().nullslast(),
                Student.student_code.asc(),
            )
            .all()
        )

    # --------------------------------------------------
    # Attendance Sessions
    # --------------------------------------------------

    def get_session_by_batch_and_date(
        self,
        batch_id: UUID,
        attendance_date: date,
    ) -> AttendanceSession | None:
        return (
            self.db.query(AttendanceSession)
            .options(selectinload(AttendanceSession.records))
            .filter(
                AttendanceSession.batch_id == batch_id,
                AttendanceSession.attendance_date == attendance_date,
            )
            .first()
        )

    def get_session_by_id(
        self,
        session_id: UUID,
    ) -> AttendanceSession | None:
        return (
            self.db.query(AttendanceSession)
            .options(selectinload(AttendanceSession.records))
            .filter(AttendanceSession.id == session_id)
            .first()
        )

    def get_sessions_by_batch(
        self,
        batch_id: UUID,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> list[AttendanceSession]:
        """Get attendance sessions for a batch, optionally by date range."""
        query = self.db.query(AttendanceSession).filter(
            AttendanceSession.batch_id == batch_id
        )

        if start_date is not None:
            query = query.filter(
                AttendanceSession.attendance_date >= start_date
            )

        if end_date is not None:
            query = query.filter(
                AttendanceSession.attendance_date <= end_date
            )

        return (
            query
            .order_by(AttendanceSession.attendance_date.desc())
            .all()
        )

    # --------------------------------------------------
    # Attendance History
    # --------------------------------------------------

    def get_attendance_history(
        self,
        start_date: date | None = None,
        end_date: date | None = None,
        batch_id: UUID | None = None,
        faculty_id: UUID | None = None,
        authorized_batch_ids: list[UUID] | None = None,
        offset: int = 0,
        limit: int = 50,
    ):
        """
        Get paginated attendance history with attendance records loaded.

        faculty_id restricts history to batches assigned to that faculty
        member on each attendance date.

        authorized_batch_ids restricts history to a College Faculty
        user's explicitly authorized batches.
        """
        query = self.db.query(AttendanceSession)

        # Existing Faculty access restriction.
        if faculty_id is not None:
            query = (
                query
                .join(
                    FacultyBatchAssignment,
                    FacultyBatchAssignment.batch_id
                    == AttendanceSession.batch_id,
                )
                .filter(
                    FacultyBatchAssignment.faculty_id == faculty_id,
                    FacultyBatchAssignment.is_active.is_(True),
                    or_(
                        FacultyBatchAssignment.assigned_from.is_(None),
                        FacultyBatchAssignment.assigned_from
                        <= AttendanceSession.attendance_date,
                    ),
                    or_(
                        FacultyBatchAssignment.assigned_until.is_(None),
                        FacultyBatchAssignment.assigned_until
                        >= AttendanceSession.attendance_date,
                    ),
                )
            )

        # College Faculty access restriction.
        # An empty list intentionally returns no attendance history.
        if authorized_batch_ids is not None:
            query = query.filter(
                AttendanceSession.batch_id.in_(authorized_batch_ids)
            )

        # Optional batch filter.
        if batch_id is not None:
            query = query.filter(
                AttendanceSession.batch_id == batch_id
            )

        # Optional date filters.
        if start_date is not None:
            query = query.filter(
                AttendanceSession.attendance_date >= start_date
            )

        if end_date is not None:
            query = query.filter(
                AttendanceSession.attendance_date <= end_date
            )

        total = query.distinct().count()

        sessions = (
            query
            .options(
                selectinload(AttendanceSession.records)
                .selectinload(AttendanceRecord.student)
            )
            .distinct()
            .order_by(
                AttendanceSession.attendance_date.desc(),
                AttendanceSession.created_at.desc(),
            )
            .offset(offset)
            .limit(limit)
            .all()
        )

        return sessions, total

    def create_session(
        self,
        session: AttendanceSession,
    ) -> AttendanceSession:
        self.db.add(session)
        self.db.flush()
        self.db.refresh(session)
        return session

    # --------------------------------------------------
    # Attendance Records
    # --------------------------------------------------

    def get_records_by_session(
        self,
        session_id: UUID,
    ) -> list[AttendanceRecord]:
        return (
            self.db.query(AttendanceRecord)
            .filter(
                AttendanceRecord.session_id == session_id,
            )
            .order_by(AttendanceRecord.marked_at.asc())
            .all()
        )

    def get_record(
        self,
        session_id: UUID,
        student_id: UUID,
    ) -> AttendanceRecord | None:
        return (
            self.db.query(AttendanceRecord)
            .filter(
                AttendanceRecord.session_id == session_id,
                AttendanceRecord.student_id == student_id,
            )
            .first()
        )

    def get_records_map(
        self,
        session_id: UUID,
        student_ids: list[UUID],
    ) -> dict[UUID, AttendanceRecord]:
        """Batch-fetch attendance records for a session keyed by student_id."""
        if not student_ids:
            return {}
        rows = (
            self.db.query(AttendanceRecord)
            .filter(
                AttendanceRecord.session_id == session_id,
                AttendanceRecord.student_id.in_(student_ids),
            )
            .all()
        )
        return {row.student_id: row for row in rows}

    def create_record(
        self,
        record: AttendanceRecord,
    ) -> AttendanceRecord:
        self.db.add(record)
        self.db.flush()
        return record

    def create_records(
        self,
        records: list[AttendanceRecord],
    ) -> None:
        self.db.add_all(records)
        self.db.flush()

    def delete_records_by_session(
        self,
        session_id: UUID,
    ) -> None:
        (
            self.db.query(AttendanceRecord)
            .filter(
                AttendanceRecord.session_id == session_id,
            )
            .delete(synchronize_session=False)
        )

    # --------------------------------------------------
    # Submission-Driven Attendance Statistics
    # --------------------------------------------------

    @staticmethod
    def _compute_attendance_metrics(
        total_lectures: int,
        absent_count: int,
    ) -> dict:
        safe_total = max(0, int(total_lectures or 0))
        safe_absent = min(max(0, int(absent_count or 0)), safe_total)
        present_days = max(0, safe_total - safe_absent)
        attendance_percent = (
            round((present_days / safe_total) * 100, 1)
            if safe_total > 0
            else 0.0
        )
        attendance_score = (
            round((present_days / safe_total) * 10, 2)
            if safe_total > 0
            else 0.0
        )
        return {
            "absentCount": safe_absent,
            "totalLectures": safe_total,
            "presentDays": present_days,
            "attendancePercent": attendance_percent,
            "attendanceScore": attendance_score,
        }

    def get_student_active_enrollment_info(
        self,
        user_id: UUID,
        as_of: date | None = None,
    ) -> tuple[UUID | None, UUID | None, date | None]:
        """Resolve (student_id, active_batch_id, effective_start_date) for a student."""
        target_date = as_of or date.today()
        student_id = (
            self.db.query(Student.id)
            .filter(
                Student.user_id == user_id,
                Student.status.in_(("ACTIVE", "ON_HOLD")),
            )
            .scalar()
        )
        if student_id is None:
            return None, None, None

        row = (
            self.db.query(
                StudentEnrollment.batch_id,
                StudentEnrollment.start_date,
            )
            .filter(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.status == "ACTIVE",
                or_(
                    StudentEnrollment.start_date.is_(None),
                    StudentEnrollment.start_date <= target_date,
                ),
                or_(
                    StudentEnrollment.end_date.is_(None),
                    StudentEnrollment.end_date >= target_date,
                ),
            )
            .order_by(
                StudentEnrollment.enrollment_date.desc(),
                StudentEnrollment.created_at.desc(),
            )
            .first()
        )
        if row is None:
            return student_id, None, None
        return student_id, row[0], row[1]

    def get_student_active_enrollment_and_id(
        self,
        user_id: UUID,
        as_of: date | None = None,
    ) -> tuple[UUID | None, UUID | None]:
        """Resolve (student_id, active_batch_id) for an authenticated student user."""
        student_id, batch_id, _ = self.get_student_active_enrollment_info(
            user_id, as_of=as_of
        )
        return student_id, batch_id

    def get_student_attendance_summary(
        self,
        user_id: UUID,
        as_of: date | None = None,
    ) -> dict:
        """
        Calculate submission-based attendance metrics for a student's active batch.
        Only submitted sheets on or before `as_of` (default CURRENT_DATE) are counted.
        When the active enrollment specifies a `start_date` (e.g. fresh batch transfer),
        only sessions on or after that date are included.
        """
        target_date = as_of or date.today()
        student_id, batch_id, start_date = self.get_student_active_enrollment_info(
            user_id, as_of=target_date
        )
        if student_id is None or batch_id is None:
            return self._compute_attendance_metrics(0, 0)

        session_filters = [
            AttendanceSession.batch_id == batch_id,
            AttendanceSession.is_submitted.is_(True),
            AttendanceSession.attendance_date <= target_date,
        ]
        if start_date is not None:
            session_filters.append(AttendanceSession.attendance_date >= start_date)

        total_lectures = (
            self.db.query(func.count(func.distinct(AttendanceSession.id)))
            .filter(*session_filters)
            .scalar()
            or 0
        )

        if total_lectures == 0:
            return self._compute_attendance_metrics(0, 0)

        on_hold_count = (
            self.db.query(func.count(AttendanceRecord.id))
            .join(
                AttendanceSession,
                AttendanceRecord.session_id == AttendanceSession.id,
            )
            .filter(
                *session_filters,
                AttendanceRecord.student_id == student_id,
                AttendanceRecord.status == "ON_HOLD",
            )
            .scalar()
            or 0
        )

        effective_total = max(0, total_lectures - on_hold_count)
        if effective_total == 0:
            return self._compute_attendance_metrics(0, 0)

        absent_count = (
            self.db.query(func.count(AttendanceRecord.id))
            .join(
                AttendanceSession,
                AttendanceRecord.session_id == AttendanceSession.id,
            )
            .filter(
                *session_filters,
                AttendanceRecord.student_id == student_id,
                AttendanceRecord.status == "ABSENT",
            )
            .scalar()
            or 0
        )

        return self._compute_attendance_metrics(effective_total, absent_count)

    def get_batch_attendance_summaries(
        self,
        batch_id: UUID,
        student_ids: list[UUID],
        as_of: date | None = None,
        start_date: date | None = None,
    ) -> dict[UUID, dict]:
        """Batch-level submission-driven attendance aggregation for rankings."""
        if not student_ids:
            return {}
        target_date = as_of or date.today()

        session_filters = [
            AttendanceSession.batch_id == batch_id,
            AttendanceSession.is_submitted.is_(True),
            AttendanceSession.attendance_date <= target_date,
        ]
        if start_date is not None:
            session_filters.append(AttendanceSession.attendance_date >= start_date)

        total_lectures = (
            self.db.query(func.count(func.distinct(AttendanceSession.id)))
            .filter(*session_filters)
            .scalar()
            or 0
        )

        if total_lectures == 0:
            zero = self._compute_attendance_metrics(0, 0)
            return {sid: dict(zero) for sid in student_ids}

        absent_rows = (
            self.db.query(
                AttendanceRecord.student_id,
                func.count(AttendanceRecord.id),
            )
            .join(
                AttendanceSession,
                AttendanceRecord.session_id == AttendanceSession.id,
            )
            .filter(
                *session_filters,
                AttendanceRecord.student_id.in_(student_ids),
                AttendanceRecord.status == "ABSENT",
            )
            .group_by(AttendanceRecord.student_id)
            .all()
        )
        absent_by_student = {sid: count for sid, count in absent_rows}
        on_hold_rows = (
            self.db.query(
                AttendanceRecord.student_id,
                func.count(AttendanceRecord.id),
            )
            .join(
                AttendanceSession,
                AttendanceRecord.session_id == AttendanceSession.id,
            )
            .filter(
                *session_filters,
                AttendanceRecord.student_id.in_(student_ids),
                AttendanceRecord.status == "ON_HOLD",
            )
            .group_by(AttendanceRecord.student_id)
            .all()
        )
        on_hold_by_student = {sid: count for sid, count in on_hold_rows}

        return {
            sid: self._compute_attendance_metrics(
                max(0, total_lectures - on_hold_by_student.get(sid, 0)),
                absent_by_student.get(sid, 0),
            )
            for sid in student_ids
        }

    # --------------------------------------------------
    # Database
    # --------------------------------------------------

    def flush(self) -> None:
        self.db.flush()
