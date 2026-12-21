
from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.attendance import (
    AttendanceSession,
    AttendanceRecord,
)
from app.repositories.attendance_repository import AttendanceRepository
from app.schemas.attendance import (
    AttendanceCreate,
    AttendanceUpdate,
)
import logging
from app.models.student_hold import StudentHold
from app.services.email_notification_service import EmailNotificationService
from app.services.leaderboard_service import invalidate_leaderboard_cache

logger = logging.getLogger(__name__)


class AttendanceService:

    def __init__(self, db: Session):
        self.db = db
        self.repository = AttendanceRepository(db)

    # --------------------------------------------------
    # Authorization
    # --------------------------------------------------

    def _get_role(self, current_user) -> str:
        return current_user.role.code.upper()

    def _sync_on_hold_records(self, session: AttendanceSession) -> None:
        """Auto-record ON_HOLD status for students on hold for this batch and date."""
        active_holds = (
            self.db.query(StudentHold)
            .filter(
                StudentHold.previous_batch_id == session.batch_id,
                StudentHold.status == "ON_HOLD",
                StudentHold.hold_start_date <= session.attendance_date,
            )
            .all()
        )
        if not active_holds:
            return
        existing_map = self.repository.get_records_map(
            session.id,
            [h.student_id for h in active_holds],
        )
        for hold in active_holds:
            existing = existing_map.get(hold.student_id)
            if existing:
                existing.status = "ON_HOLD"
                existing.late_minutes = None
                existing.remarks = existing.remarks or "Student on hold"
            else:
                self.repository.create_record(
                    AttendanceRecord(
                        session_id=session.id,
                        student_id=hold.student_id,
                        status="ON_HOLD",
                        late_minutes=None,
                        remarks="Student on hold",
                    )
                )

    def _dispatch_submission_email_alerts(
        self,
        *,
        session: AttendanceSession,
        newly_absent_student_ids: list[UUID],
        evaluated_student_ids: list[UUID],
        triggered_by_user_id: UUID,
    ) -> None:
        """Queue individual absence and low-attendance emails after attendance commits."""
        if not session.is_submitted:
            return
        try:
            email_svc = EmailNotificationService(self.db)
            queued_ids: list[UUID] = []
            if newly_absent_student_ids:
                queued_ids.extend(
                    email_svc.enqueue_absence_alerts_for_session(
                        session=session,
                        newly_absent_student_ids=newly_absent_student_ids,
                        triggered_by_user_id=triggered_by_user_id,
                    )
                )
            if evaluated_student_ids:
                queued_ids.extend(
                    email_svc.enqueue_low_attendance_alerts_for_session(
                        session=session,
                        evaluated_student_ids=evaluated_student_ids,
                        triggered_by_user_id=triggered_by_user_id,
                    )
                )
            if queued_ids:
                self.db.commit()
                email_svc.trigger_async_dispatch(queued_ids)
        except Exception:
            logger.exception(
                "Failed to queue attendance alert emails for session %s",
                session.id,
            )
            self.db.rollback()

    def _deny_college_faculty_write(self, current_user):
        """
        College Faculty is strictly read-only for attendance.
        """
        if self._get_role(current_user) == "COLLEGE_FACULTY":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="College Faculty has read-only access to attendance.",
            )

    def _check_batch_access(
        self,
        batch_id: UUID,
        attendance_date: date,
        current_user,
    ):
        role = self._get_role(current_user)

        # Admin and Super Admin can access all active batches.
        if role in {"SUPER_ADMIN", "ADMIN"}:
            return

        # Faculty can access only assigned batches.
        if role == "FACULTY":
            faculty = self.repository.get_faculty_by_user_id(
                current_user.id
            )

            if not faculty:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Active faculty profile not found.",
                )

            assigned = self.repository.has_faculty_batch_assignment(
                faculty.id,
                batch_id,
                attendance_date,
            )

            if not assigned:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You are not assigned to this batch.",
                )

            return

        # College Faculty can access only explicitly granted batches.
        if role == "COLLEGE_FACULTY":
            batch = self.repository.get_batch_by_id(batch_id)

            if not batch or not batch.is_active:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Active batch not found.",
                )

            has_access = (
                self.repository.has_college_faculty_batch_access(
                    current_user.id,
                    batch_id,
                )
            )

            if not has_access:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You do not have access to this batch.",
                )

            return

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access attendance.",
        )

    # --------------------------------------------------
    # Accessible Batches
    # --------------------------------------------------

    def get_accessible_batches(
        self,
        attendance_date: date,
        current_user,
    ):
        role = self._get_role(current_user)

        if role in {"SUPER_ADMIN", "ADMIN"}:
            return self.repository.get_active_batches()

        if role == "FACULTY":
            faculty = self.repository.get_faculty_by_user_id(
                current_user.id
            )

            if not faculty:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Active faculty profile not found.",
                )

            return self.repository.get_active_batches_for_faculty(
                faculty.id,
                attendance_date,
            )

        if role == "COLLEGE_FACULTY":
            return (
                self.repository.get_active_batches_for_college_faculty(
                    current_user.id
                )
            )

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to view attendance batches.",
        )

    # --------------------------------------------------
    # Validate Batch and Students
    # --------------------------------------------------

    def _validate_batch(self, batch_id: UUID):
        batch = self.repository.get_batch_by_id(batch_id)

        if not batch:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Batch not found.",
            )

        if not batch.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot access attendance for an inactive batch.",
            )

        return batch

    def get_students_by_batch(
        self,
        batch_id: UUID,
        attendance_date: date,
        current_user,
    ):
        self._validate_batch(batch_id)

        self._check_batch_access(
            batch_id,
            attendance_date,
            current_user,
        )

        students = self.repository.get_active_students_by_batch(
            batch_id,
            attendance_date,
        )

        return students

    def _validate_student_records(
        self,
        batch_id: UUID,
        attendance_date: date,
        records,
    ):
        students = self.repository.get_active_students_by_batch(
            batch_id,
            attendance_date,
        )

        if not students:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No active students found in this batch.",
            )

        enrolled_ids = {
            student.id for student in students
        }

        submitted_ids = {
            record.student_id for record in records
        }

        invalid_ids = submitted_ids - enrolled_ids

        if invalid_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "One or more students are not actively enrolled "
                    "in this batch (or are currently On Hold)."
                ),
            )

        manual_on_hold = [
            record.student_id
            for record in records
            if record.status.value == "ON_HOLD"
        ]
        if manual_on_hold:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "ON_HOLD attendance status is managed automatically by Admin hold controls."
                ),
            )

        missing_ids = enrolled_ids - submitted_ids

        if missing_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Attendance is missing for "
                    f"{len(missing_ids)} enrolled student(s)."
                ),
            )

        return students

    # --------------------------------------------------
    # Create Attendance
    # --------------------------------------------------

    def create_attendance(
        self,
        payload: AttendanceCreate,
        current_user,
    ):
        # College Faculty is not allowed to create attendance.
        self._deny_college_faculty_write(current_user)

        self._validate_batch(payload.batch_id)

        self._check_batch_access(
            payload.batch_id,
            payload.attendance_date,
            current_user,
        )

        self._validate_student_records(
            payload.batch_id,
            payload.attendance_date,
            payload.records,
        )

        existing_session = (
            self.repository.get_session_by_batch_and_date(
                payload.batch_id,
                payload.attendance_date,
            )
        )

        if existing_session:
            if existing_session.is_submitted:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        "Attendance has already been marked "
                        "for this batch and date."
                    ),
                )
            if existing_session.is_locked:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This attendance session is locked and cannot be modified.",
                )
            # Promote or update existing unsubmitted draft sheet in place (prevents duplicates).
            try:
                existing_session.remarks = payload.remarks
                existing_session.marked_by = current_user.id
                if payload.is_submitted:
                    existing_session.is_submitted = True
                    existing_session.submitted_by = current_user.id
                    existing_session.submitted_at = datetime.now(timezone.utc)

                existing_map = self.repository.get_records_map(
                    existing_session.id,
                    [record.student_id for record in payload.records],
                )
                for record_data in payload.records:
                    existing_record = existing_map.get(record_data.student_id)
                    if existing_record:
                        existing_record.status = record_data.status.value
                        existing_record.late_minutes = record_data.late_minutes
                        existing_record.remarks = record_data.remarks
                    else:
                        self.repository.create_record(
                            AttendanceRecord(
                                session_id=existing_session.id,
                                student_id=record_data.student_id,
                                status=record_data.status.value,
                                late_minutes=record_data.late_minutes,
                                remarks=record_data.remarks,
                            )
                        )
                self._sync_on_hold_records(existing_session)
                self.db.commit()
                self.db.refresh(existing_session)
                invalidate_leaderboard_cache()
                if existing_session.is_submitted:
                    absent_ids = [
                        record.student_id
                        for record in existing_session.records
                        if record.status == "ABSENT"
                    ]
                    self._dispatch_submission_email_alerts(
                        session=existing_session,
                        newly_absent_student_ids=absent_ids,
                        evaluated_student_ids=absent_ids,
                        triggered_by_user_id=current_user.id,
                    )
                return existing_session
            except IntegrityError:
                self.db.rollback()
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Attendance could not be saved because of a database constraint.",
                )
            except Exception:
                self.db.rollback()
                raise

        now_utc = datetime.now(timezone.utc)
        session = AttendanceSession(
            batch_id=payload.batch_id,
            attendance_date=payload.attendance_date,
            marked_by=current_user.id,
            remarks=payload.remarks,
            is_submitted=payload.is_submitted,
            submitted_by=current_user.id if payload.is_submitted else None,
            submitted_at=now_utc if payload.is_submitted else None,
        )

        try:
            self.repository.create_session(session)

            attendance_records = [
                AttendanceRecord(
                    session_id=session.id,
                    student_id=record.student_id,
                    status=record.status.value,
                    late_minutes=record.late_minutes,
                    remarks=record.remarks,
                )
                for record in payload.records
            ]

            self.repository.create_records(attendance_records)
            self._sync_on_hold_records(session)

            self.db.commit()
            self.db.refresh(session)
            invalidate_leaderboard_cache()

            if session.is_submitted:
                absent_ids = [
                    record.student_id
                    for record in payload.records
                    if record.status.value == "ABSENT"
                ]
                self._dispatch_submission_email_alerts(
                    session=session,
                    newly_absent_student_ids=absent_ids,
                    evaluated_student_ids=absent_ids,
                    triggered_by_user_id=current_user.id,
                )

            return session

        except IntegrityError:
            self.db.rollback()

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "Attendance could not be saved because "
                    "of a database constraint."
                ),
            )

        except Exception:
            self.db.rollback()
            raise

    # --------------------------------------------------
    # Get Attendance by ID
    # --------------------------------------------------

    def get_attendance_by_id(
        self,
        session_id: UUID,
        current_user,
    ):
        session = self.repository.get_session_by_id(session_id)

        if not session:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Attendance session not found.",
            )

        self._check_batch_access(
            session.batch_id,
            session.attendance_date,
            current_user,
        )

        return session

    # --------------------------------------------------
    # Get Attendance by Batch and Date
    # --------------------------------------------------

    def get_attendance_by_batch_and_date(
        self,
        batch_id: UUID,
        attendance_date: date,
        current_user,
    ):
        self._validate_batch(batch_id)

        self._check_batch_access(
            batch_id,
            attendance_date,
            current_user,
        )

        return self.repository.get_session_by_batch_and_date(
            batch_id,
            attendance_date,
        )

    # --------------------------------------------------
    # Attendance History
    # --------------------------------------------------

    def get_attendance_history(
        self,
        current_user,
        start_date: date | None = None,
        end_date: date | None = None,
        batch_id: UUID | None = None,
        offset: int = 0,
        limit: int = 50,
    ):
        role = self._get_role(current_user)

        faculty_id = None
        authorized_batch_ids = None

        if role == "FACULTY":
            faculty = self.repository.get_faculty_by_user_id(
                current_user.id
            )

            if not faculty:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Active faculty profile not found.",
                )

            faculty_id = faculty.id

        elif role == "COLLEGE_FACULTY":
            authorized_batches = (
                self.repository.get_active_batches_for_college_faculty(
                    current_user.id
                )
            )

            authorized_batch_ids = [
                batch.id for batch in authorized_batches
            ]

            if batch_id is not None and batch_id not in authorized_batch_ids:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You do not have access to this batch.",
                )

        elif role not in {"SUPER_ADMIN", "ADMIN"}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    "You are not authorized to view attendance history."
                ),
            )

        if start_date and end_date and start_date > end_date:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Start date cannot be after end date.",
            )

        sessions, total = self.repository.get_attendance_history(
            start_date=start_date,
            end_date=end_date,
            batch_id=batch_id,
            faculty_id=faculty_id,
            authorized_batch_ids=authorized_batch_ids,
            offset=offset,
            limit=limit,
        )

        return {
            "total": total,
            "offset": offset,
            "limit": limit,
            "items": sessions,
        }

    # --------------------------------------------------
    # Update Attendance
    # --------------------------------------------------

    def update_attendance(
        self,
        session_id: UUID,
        payload: AttendanceUpdate,
        current_user,
    ):
        # College Faculty is not allowed to update attendance.
        self._deny_college_faculty_write(current_user)

        session = self.get_attendance_by_id(
            session_id,
            current_user,
        )

        if session.is_locked:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "This attendance session is locked "
                    "and cannot be modified."
                ),
            )

        if session.is_submitted and not payload.is_submitted:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Submitted attendance sheets cannot be reverted to draft.",
            )

        self._validate_student_records(
            session.batch_id,
            session.attendance_date,
            payload.records,
        )

        try:
            was_submitted = bool(session.is_submitted)

            if "remarks" in payload.model_fields_set:
                session.remarks = payload.remarks

            if payload.is_submitted:
                session.is_submitted = True
                session.submitted_by = current_user.id
                session.submitted_at = datetime.now(timezone.utc)

            # Batch-fetch existing records in a single SQL query instead of N+1 lookups.
            existing_map = self.repository.get_records_map(
                session.id,
                [record_data.student_id for record_data in payload.records],
            )
            previous_status_by_student = {
                student_id: rec.status
                for student_id, rec in existing_map.items()
            }

            # Update existing records without deleting them.
            for record_data in payload.records:
                existing_record = existing_map.get(record_data.student_id)

                if existing_record:
                    existing_record.status = record_data.status.value
                    existing_record.late_minutes = record_data.late_minutes
                    existing_record.remarks = record_data.remarks

                else:
                    new_record = AttendanceRecord(
                        session_id=session.id,
                        student_id=record_data.student_id,
                        status=record_data.status.value,
                        late_minutes=record_data.late_minutes,
                        remarks=record_data.remarks,
                    )

                    self.repository.create_record(new_record)

            self._sync_on_hold_records(session)
            self.db.commit()
            self.db.refresh(session)
            invalidate_leaderboard_cache()

            if session.is_submitted:
                if not was_submitted:
                    newly_absent_ids = [
                        record.student_id
                        for record in session.records
                        if record.status == "ABSENT"
                    ]
                    evaluated_ids = list(newly_absent_ids)
                else:
                    newly_absent_ids = [
                        record.student_id
                        for record in payload.records
                        if record.status.value == "ABSENT"
                        and previous_status_by_student.get(record.student_id) != "ABSENT"
                    ]
                    evaluated_ids = [
                        record.student_id
                        for record in payload.records
                        if record.status.value == "ABSENT"
                    ]

                self._dispatch_submission_email_alerts(
                    session=session,
                    newly_absent_student_ids=newly_absent_ids,
                    evaluated_student_ids=evaluated_ids,
                    triggered_by_user_id=current_user.id,
                )

            return session

        except IntegrityError:
            self.db.rollback()

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "Attendance update violates "
                    "a database constraint."
                ),
            )

        except Exception:
            self.db.rollback()
            raise
