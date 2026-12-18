from datetime import date, datetime, timedelta, timezone
import hmac
import json
import logging
import threading
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import asc
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.roles import RoleCode
from app.db.session import SessionLocal
from app.models.attendance import AttendanceSession
from app.models.email_notification import (
    EmailConfiguration,
    EmailNotificationEvent,
    EmailNotificationLog,
)
from app.models.identity import User
from app.models.notification import Announcement
from app.models.organization import Batch, Course
from app.models.people import Student, StudentEnrollment
from app.repositories.attendance_repository import AttendanceRepository
from app.repositories.email_notification_repository import (
    EmailNotificationRepository,
)
from app.schemas.email_notification import (
    EmailConfigurationRead,
    EmailConfigurationUpdate,
    EmailNotificationDetail,
    EmailNotificationEventRead,
    EmailNotificationHistoryResponse,
    EmailNotificationLogItem,
    EmailNotificationSummaryKPIs,
    SendTestEmailRequest,
    SendTestEmailResponse,
    TestConnectionRequest,
    TestConnectionResponse,
    WeeklySummaryTriggerRequest,
    WeeklySummaryTriggerResponse,
)
from app.services.brevo_client import BrevoClient
from app.utils.crypto import decrypt_secret, encrypt_secret, mask_secret
from app.utils.email_templates import (
    render_absence_alert_email,
    render_low_attendance_warning_email,
    render_notice_email,
    render_test_configuration_email,
    render_weekly_attendance_summary_email,
)


logger = logging.getLogger(__name__)

_DELIVERY_STAGE_ORDER = {
    "PENDING": 0,
    "RETRYING": 0,
    "QUEUED_QUOTA": 0,
    "FAILED": 1,
    "SENT": 2,
    "DELIVERED": 3,
    "OPENED": 4,
    "CLICKED": 5,
    "BOUNCED": 6,
    "BLOCKED": 6,
}


def _dispatch_worker_thread(email_ids: list[UUID]) -> None:
    """Execute transactional email queue items asynchronously on a dedicated session."""
    db = SessionLocal()
    try:
        service = EmailNotificationService(db)
        service.process_pending_queue(target_ids=email_ids)
    except Exception:
        logger.exception("Unhandled exception inside email dispatch worker thread")
        db.rollback()
    finally:
        db.close()


class EmailNotificationService:
    def __init__(
        self,
        db: Session,
        *,
        brevo_client: BrevoClient | None = None,
    ):
        self.db = db
        self.repo = EmailNotificationRepository(db)
        self.brevo_client = brevo_client or BrevoClient()

    @staticmethod
    def _ensure_admin(current_user: User) -> None:
        role_code = (
            current_user.role.code.upper()
            if getattr(current_user, "role", None) and current_user.role.code
            else ""
        )
        if not current_user.is_active or role_code not in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }:
            raise HTTPException(
                403,
                "Only administrators can access or modify email configuration and logs.",
            )

    @staticmethod
    def _to_config_read(config: EmailConfiguration | None) -> EmailConfigurationRead:
        if config is None:
            return EmailConfigurationRead()
        return EmailConfigurationRead(
            id=config.id,
            provider=config.provider,
            has_api_key=bool(config.api_key_encrypted),
            api_key_masked=config.api_key_masked,
            sender_name=config.sender_name,
            sender_email=config.sender_email,
            test_email=config.test_email,
            is_enabled=bool(config.is_enabled),
            low_attendance_threshold=float(config.low_attendance_threshold or 75.0),
            low_attendance_cooldown_days=int(
                config.low_attendance_cooldown_days
                if config.low_attendance_cooldown_days is not None
                else 7
            ),
            daily_send_limit=int(config.daily_send_limit or 300),
            has_webhook_secret=bool(config.webhook_secret_encrypted),
            webhook_secret_masked=config.webhook_secret_masked,
            last_tested_at=config.last_tested_at,
            last_test_status=config.last_test_status,
            last_test_error=config.last_test_error,
            updated_at=config.updated_at,
        )

    @staticmethod
    def _to_log_item(entry: EmailNotificationLog) -> EmailNotificationLogItem:
        return EmailNotificationLogItem(
            id=entry.id,
            recipient_student_id=entry.recipient_student_id,
            recipient_student_code=(
                entry.student.student_code if getattr(entry, "student", None) else None
            ),
            recipient_name=entry.recipient_name,
            recipient_email=entry.recipient_email,
            batch_id=entry.batch_id,
            batch_name=entry.batch.name if getattr(entry, "batch", None) else None,
            notification_type=entry.notification_type,
            subject=entry.subject,
            status=entry.status,
            provider=entry.provider,
            provider_message_id=entry.provider_message_id,
            retry_count=entry.retry_count,
            max_retries=entry.max_retries,
            next_retry_at=entry.next_retry_at,
            last_event=entry.last_event,
            last_event_at=entry.last_event_at,
            error_message=entry.error_message,
            sent_at=entry.sent_at,
            delivered_at=entry.delivered_at,
            created_at=entry.created_at,
        )

    def _decrypt_stored_api_key(self, config: EmailConfiguration | None) -> str | None:
        if config is None or not config.api_key_encrypted:
            return None
        try:
            return decrypt_secret(config.api_key_encrypted)
        except ValueError:
            return None

    def _resolve_api_key(
        self,
        override_key: str | None,
        config: EmailConfiguration | None,
    ) -> str | None:
        if override_key and override_key.strip():
            cleaned = override_key.strip()
            if config is None or cleaned != config.api_key_masked:
                return cleaned
        return self._decrypt_stored_api_key(config)

    # --------------------------------------------------
    # Configuration & Verification (Super Admin Only)
    # --------------------------------------------------

    def get_configuration(self, current_user: User) -> EmailConfigurationRead:
        self._ensure_admin(current_user)
        return self._to_config_read(self.repo.get_configuration())

    def update_configuration(
        self,
        payload: EmailConfigurationUpdate,
        current_user: User,
    ) -> EmailConfigurationRead:
        self._ensure_admin(current_user)
        config = self.repo.get_configuration()
        incoming_key = (payload.api_key or "").strip()
        candidate_plain_key = self._resolve_api_key(incoming_key or None, config)
        verified_at: datetime | None = None

        if payload.is_enabled:
            if not candidate_plain_key:
                raise HTTPException(
                    400,
                    "Provide a valid Brevo API key before enabling email notifications.",
                )
            verify_res = self.brevo_client.verify_account(candidate_plain_key)
            now_utc = datetime.now(timezone.utc)
            if not verify_res.ok:
                if config is not None:
                    config.last_tested_at = now_utc
                    config.last_test_status = "FAILED"
                    config.last_test_error = verify_res.message
                    self.db.commit()
                raise HTTPException(
                    400,
                    f"Cannot activate notifications: {verify_res.message}",
                )
            verified_at = now_utc

        if config is None:
            config = self.repo.create_configuration(
                EmailConfiguration(provider=payload.provider)
            )

        if incoming_key and incoming_key != (config.api_key_masked or ""):
            config.api_key_encrypted = encrypt_secret(incoming_key)
            config.api_key_masked = mask_secret(incoming_key)

        if payload.clear_webhook_secret:
            config.webhook_secret_encrypted = None
            config.webhook_secret_masked = None
        elif payload.webhook_secret and payload.webhook_secret.strip():
            wh_secret = payload.webhook_secret.strip()
            if wh_secret != (config.webhook_secret_masked or ""):
                config.webhook_secret_encrypted = encrypt_secret(wh_secret)
                config.webhook_secret_masked = mask_secret(wh_secret)

        config.provider = payload.provider
        config.sender_name = payload.sender_name.strip()
        config.sender_email = str(payload.sender_email).strip()
        config.test_email = str(payload.test_email).strip() if payload.test_email else None
        config.low_attendance_threshold = float(payload.low_attendance_threshold)
        config.low_attendance_cooldown_days = int(payload.low_attendance_cooldown_days)
        config.daily_send_limit = int(payload.daily_send_limit)
        config.updated_by = current_user.id

        if verified_at is not None:
            config.last_tested_at = verified_at
            config.last_test_status = "SUCCESS"
            config.last_test_error = None

        config.is_enabled = bool(payload.is_enabled)
        config.updated_at = datetime.now(timezone.utc)
        self.db.commit()
        self.db.refresh(config)
        return self._to_config_read(config)

    def test_connection(
        self,
        payload: TestConnectionRequest,
        current_user: User,
    ) -> TestConnectionResponse:
        self._ensure_admin(current_user)
        config = self.repo.get_configuration()
        plain_key = self._resolve_api_key(payload.api_key, config)
        if not plain_key:
            raise HTTPException(
                400,
                "No Brevo API key found. Enter your Brevo API key first.",
            )

        res = self.brevo_client.verify_account(plain_key)
        now_utc = datetime.now(timezone.utc)
        if config is not None and not (
            payload.api_key
            and payload.api_key.strip()
            and payload.api_key.strip() != (config.api_key_masked or "")
        ):
            config.last_tested_at = now_utc
            config.last_test_status = "SUCCESS" if res.ok else "FAILED"
            config.last_test_error = None if res.ok else res.message
            self.db.commit()

        return TestConnectionResponse(
            ok=res.ok,
            message=res.message,
            account_email=res.account_email,
            tested_at=now_utc,
        )

    def send_test_email(
        self,
        payload: SendTestEmailRequest,
        current_user: User,
    ) -> SendTestEmailResponse:
        self._ensure_admin(current_user)
        config = self.repo.get_configuration()
        plain_key = self._resolve_api_key(payload.api_key, config)
        if not plain_key:
            raise HTTPException(
                400,
                "No Brevo API key configured. Enter or save an API key first.",
            )

        target_email = (
            str(payload.test_email).strip()
            if payload.test_email
            else (config.test_email if config else None)
        )
        if not target_email:
            raise HTTPException(
                400,
                "Provide a test recipient email address.",
            )

        sender_name = (
            payload.sender_name.strip()
            if payload.sender_name
            else (config.sender_name if config else "Student Management System")
        )
        sender_email = (
            str(payload.sender_email).strip()
            if payload.sender_email
            else (config.sender_email if config else None)
        )
        if not sender_email:
            raise HTTPException(
                400,
                "Configure a verified Sender Email before sending a test email.",
            )

        rendered = render_test_configuration_email(
            sender_name=sender_name,
            sender_email=sender_email,
            recipient_email=target_email,
            portal_url=settings.STUDENT_PORTAL_URL,
        )

        log_entry = EmailNotificationLog(
            idempotency_key=None,
            recipient_user_id=current_user.id,
            recipient_name=current_user.full_name,
            recipient_email=target_email,
            notification_type="TEST",
            subject=rendered.subject,
            html_body=rendered.html_body,
            text_body=rendered.text_body,
            reference_type="CONFIG_TEST",
            status="PENDING",
            provider="BREVO",
            created_by=current_user.id,
        )
        self.db.add(log_entry)
        self.db.flush()

        send_res = self.brevo_client.send_transactional_email(
            api_key=plain_key,
            sender_name=sender_name,
            sender_email=sender_email,
            recipient_email=target_email,
            recipient_name=current_user.full_name,
            subject=rendered.subject,
            html_body=rendered.html_body,
            text_body=rendered.text_body,
            tags=["TEST"],
            notification_id=str(log_entry.id),
        )

        now_utc = datetime.now(timezone.utc)
        if send_res.ok:
            log_entry.status = "SENT"
            log_entry.provider_message_id = send_res.message_id
            log_entry.sent_at = now_utc
            log_entry.last_event = "SENT"
            log_entry.last_event_at = now_utc
            self.repo.add_event(
                EmailNotificationEvent(
                    email_notification_id=log_entry.id,
                    event_type="SENT",
                    provider_message_id=send_res.message_id,
                    reason="Test email accepted by Brevo API",
                    occurred_at=now_utc,
                )
            )
            if config is not None:
                config.last_tested_at = now_utc
                config.last_test_status = "SUCCESS"
                config.last_test_error = None
            self.db.commit()
            return SendTestEmailResponse(
                ok=True,
                message=f"Test email accepted by Brevo for {target_email}.",
                notification_id=log_entry.id,
                provider_message_id=send_res.message_id,
            )

        log_entry.status = "FAILED"
        log_entry.error_message = send_res.error_message
        log_entry.last_event = "FAILED"
        log_entry.last_event_at = now_utc
        self.repo.add_event(
            EmailNotificationEvent(
                email_notification_id=log_entry.id,
                event_type="FAILED",
                reason=send_res.error_message,
                occurred_at=now_utc,
            )
        )
        if config is not None:
            config.last_tested_at = now_utc
            config.last_test_status = "FAILED"
            config.last_test_error = send_res.error_message
        self.db.commit()
        return SendTestEmailResponse(
            ok=False,
            message=send_res.error_message or "Failed to send test email.",
            notification_id=log_entry.id,
        )

    # --------------------------------------------------
    # Automated Enqueue Workflows
    # --------------------------------------------------

    def _is_ready_to_enqueue(self) -> EmailConfiguration | None:
        config = self.repo.get_configuration()
        if config is None or not config.is_enabled:
            return None
        return config

    def enqueue_absence_alerts_for_session(
        self,
        *,
        session: AttendanceSession,
        newly_absent_student_ids: list[UUID],
        triggered_by_user_id: UUID | None = None,
    ) -> list[UUID]:
        """Queue individual absence alert emails exclusively for newly marked absent students."""
        config = self._is_ready_to_enqueue()
        if config is None or not session.is_submitted or not newly_absent_student_ids:
            return []

        unique_ids = list(dict.fromkeys(newly_absent_student_ids))
        batch = self.db.query(Batch).filter(Batch.id == session.batch_id).first()
        course = (
            self.db.query(Course).filter(Course.id == batch.course_id).first()
            if batch
            else None
        )
        trainer_id = session.submitted_by or session.marked_by
        trainer = self.db.query(User).filter(User.id == trainer_id).first()

        batch_name = batch.name if batch else "Assigned Batch"
        course_name = course.name if course else "Enrolled Course"
        trainer_name = trainer.full_name if trainer else "Assigned Trainer"
        lecture_name = (
            (session.remarks or "").strip()
            or f"{course_name} Lecture"
        )
        date_str = session.attendance_date.strftime("%d %b %Y")

        students = (
            self.db.query(Student)
            .options(joinedload(Student.user))
            .filter(
                Student.id.in_(unique_ids),
                Student.status == "ACTIVE",
            )
            .all()
        )

        logs_to_create: list[EmailNotificationLog] = []
        for student in students:
            user = getattr(student, "user", None)
            if user is None or not user.is_active or not user.email or "@" not in user.email:
                continue

            prior_count = self.repo.count_absence_emails_for_session_student(
                session.id, student.id
            )
            idempotency_key = f"absence:{session.id}:{student.id}:{prior_count + 1}"

            rendered = render_absence_alert_email(
                student_name=user.full_name,
                student_code=student.student_code,
                course_name=course_name,
                batch_name=batch_name,
                lecture_name=lecture_name,
                attendance_date_str=date_str,
                trainer_name=trainer_name,
                portal_url=settings.STUDENT_PORTAL_URL,
            )

            logs_to_create.append(
                EmailNotificationLog(
                    idempotency_key=idempotency_key,
                    recipient_student_id=student.id,
                    recipient_user_id=user.id,
                    recipient_name=user.full_name,
                    recipient_email=user.email.strip(),
                    batch_id=session.batch_id,
                    notification_type="ATTENDANCE_ABSENT",
                    subject=rendered.subject,
                    html_body=rendered.html_body,
                    text_body=rendered.text_body,
                    reference_type="ATTENDANCE_SESSION",
                    reference_id=session.id,
                    status="PENDING",
                    provider="BREVO",
                    created_by=triggered_by_user_id,
                )
            )

        created = self.repo.create_logs_idempotent(logs_to_create)
        return [item.id for item in created]

    def enqueue_low_attendance_alerts_for_session(
        self,
        *,
        session: AttendanceSession,
        evaluated_student_ids: list[UUID],
        triggered_by_user_id: UUID | None = None,
    ) -> list[UUID]:
        """Evaluate updated batch attendance and notify only students dropping below threshold."""
        config = self._is_ready_to_enqueue()
        if config is None or not session.is_submitted or not evaluated_student_ids:
            return []

        threshold = float(config.low_attendance_threshold or 75.0)
        cooldown_days = int(
            config.low_attendance_cooldown_days
            if config.low_attendance_cooldown_days is not None
            else 7
        )
        now_utc = datetime.now(timezone.utc)
        cutoff_dt = now_utc - timedelta(days=max(cooldown_days, 0))

        unique_ids = list(dict.fromkeys(evaluated_student_ids))
        att_repo = AttendanceRepository(self.db)
        summaries = att_repo.get_batch_attendance_summaries(
            session.batch_id,
            unique_ids,
        )

        at_risk_ids = [
            sid
            for sid, metrics in summaries.items()
            if metrics.get("totalLectures", 0) >= 3
            and float(metrics.get("attendancePercent", 100.0)) < threshold
        ]
        if not at_risk_ids:
            return []

        batch = self.db.query(Batch).filter(Batch.id == session.batch_id).first()
        course = (
            self.db.query(Course).filter(Course.id == batch.course_id).first()
            if batch
            else None
        )
        batch_name = batch.name if batch else "Assigned Batch"
        course_name = course.name if course else "Enrolled Course"

        students = (
            self.db.query(Student)
            .options(joinedload(Student.user))
            .filter(
                Student.id.in_(at_risk_ids),
                Student.status == "ACTIVE",
            )
            .all()
        )

        logs_to_create: list[EmailNotificationLog] = []
        for student in students:
            user = getattr(student, "user", None)
            if user is None or not user.is_active or not user.email or "@" not in user.email:
                continue

            if cooldown_days > 0 and self.repo.has_recent_low_attendance_alert(
                student.id, session.batch_id, cutoff_dt
            ):
                continue

            metrics = summaries[student.id]
            rendered = render_low_attendance_warning_email(
                student_name=user.full_name,
                student_code=student.student_code,
                course_name=course_name,
                batch_name=batch_name,
                attendance_percentage=float(metrics["attendancePercent"]),
                threshold_percentage=threshold,
                attended_lectures=int(metrics["presentDays"]),
                absent_lectures=int(metrics["absentCount"]),
                total_lectures=int(metrics["totalLectures"]),
                portal_url=settings.STUDENT_PORTAL_URL,
            )

            logs_to_create.append(
                EmailNotificationLog(
                    idempotency_key=f"low_att:{session.id}:{student.id}",
                    recipient_student_id=student.id,
                    recipient_user_id=user.id,
                    recipient_name=user.full_name,
                    recipient_email=user.email.strip(),
                    batch_id=session.batch_id,
                    notification_type="LOW_ATTENDANCE",
                    subject=rendered.subject,
                    html_body=rendered.html_body,
                    text_body=rendered.text_body,
                    reference_type="ATTENDANCE_SESSION",
                    reference_id=session.id,
                    status="PENDING",
                    provider="BREVO",
                    created_by=triggered_by_user_id,
                )
            )

        created = self.repo.create_logs_idempotent(logs_to_create)
        return [item.id for item in created]

    def enqueue_notice_emails(
        self,
        *,
        announcement: Announcement,
        recipients: list[User],
        triggered_by_user_id: UUID | None = None,
    ) -> list[UUID]:
        """Queue individual official notice emails for each target user upon publish."""
        config = self._is_ready_to_enqueue()
        if (
            config is None
            or announcement.status != "PUBLISHED"
            or not recipients
        ):
            return []

        recipient_user_ids = [u.id for u in recipients if u.is_active and u.email]
        if not recipient_user_ids:
            return []

        student_rows = (
            self.db.query(Student.user_id, Student.id)
            .filter(Student.user_id.in_(recipient_user_ids))
            .all()
        )
        student_id_by_user = {uid: sid for uid, sid in student_rows}

        enrollment_batch_by_student: dict[UUID, UUID] = {}
        if announcement.target_batch_id is None and student_id_by_user:
            stu_ids = list(student_id_by_user.values())
            enroll_rows = (
                self.db.query(StudentEnrollment.student_id, StudentEnrollment.batch_id)
                .filter(
                    StudentEnrollment.student_id.in_(stu_ids),
                    StudentEnrollment.status == "ACTIVE",
                )
                .order_by(StudentEnrollment.enrollment_date.desc())
                .all()
            )
            for sid, bid in enroll_rows:
                enrollment_batch_by_student.setdefault(sid, bid)

        published_dt = announcement.published_at or datetime.now(timezone.utc)
        published_str = published_dt.strftime("%d %b %Y, %I:%M %p")

        seen_emails: set[str] = set()
        logs_to_create: list[EmailNotificationLog] = []
        for user in recipients:
            if not user.is_active or not user.email or "@" not in user.email:
                continue
            normalized_email = user.email.strip().lower()
            if normalized_email in seen_emails:
                continue
            seen_emails.add(normalized_email)

            stu_id = student_id_by_user.get(user.id)
            batch_id = (
                announcement.target_batch_id
                or (enrollment_batch_by_student.get(stu_id) if stu_id else None)
            )
            rendered = render_notice_email(
                recipient_name=user.full_name,
                title=announcement.title,
                message=announcement.message,
                category=getattr(announcement, "category", None),
                priority=getattr(announcement, "priority", None),
                published_date_str=published_str,
                portal_url=settings.STUDENT_PORTAL_URL,
            )

            logs_to_create.append(
                EmailNotificationLog(
                    idempotency_key=f"notice:{announcement.id}:{user.id}",
                    recipient_student_id=stu_id,
                    recipient_user_id=user.id,
                    recipient_name=user.full_name,
                    recipient_email=user.email.strip(),
                    batch_id=batch_id,
                    notification_type="NOTICE",
                    subject=rendered.subject,
                    html_body=rendered.html_body,
                    text_body=rendered.text_body,
                    reference_type="ANNOUNCEMENT",
                    reference_id=announcement.id,
                    status="PENDING",
                    provider="BREVO",
                    created_by=triggered_by_user_id,
                )
            )

        created = self.repo.create_logs_idempotent(logs_to_create)
        return [item.id for item in created]

    def trigger_weekly_summaries(
        self,
        payload: WeeklySummaryTriggerRequest,
        current_user: User,
    ) -> WeeklySummaryTriggerResponse:
        """Admin-triggered weekly attendance summary notifications per enrolled student."""
        self._ensure_admin(current_user)
        config = self._is_ready_to_enqueue()
        if config is None:
            raise HTTPException(
                400,
                "Email notifications are disabled. Enable Brevo email settings first.",
            )

        end_d = payload.as_of_date or date.today()
        start_d = end_d - timedelta(days=6)
        week_range_str = f"{start_d.strftime('%d %b')} – {end_d.strftime('%d %b %Y')}"
        threshold = float(config.low_attendance_threshold or 75.0)

        batch_query = self.db.query(Batch).filter(Batch.is_active.is_(True))
        if payload.batch_id is not None:
            batch_query = batch_query.filter(Batch.id == payload.batch_id)
        batches = batch_query.all()

        course_ids = list({b.course_id for b in batches})
        courses_by_id = {
            c.id: c
            for c in self.db.query(Course).filter(Course.id.in_(course_ids)).all()
        } if course_ids else {}

        att_repo = AttendanceRepository(self.db)
        logs_to_create: list[EmailNotificationLog] = []

        for batch in batches:
            course = courses_by_id.get(batch.course_id)
            course_name = course.name if course else "Enrolled Course"

            students = (
                self.db.query(Student)
                .options(joinedload(Student.user))
                .join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
                .filter(
                    StudentEnrollment.batch_id == batch.id,
                    StudentEnrollment.status == "ACTIVE",
                    Student.status == "ACTIVE",
                )
                .all()
            )
            if not students:
                continue

            stu_ids = [s.id for s in students]
            weekly_stats = att_repo.get_batch_attendance_summaries(
                batch.id,
                stu_ids,
                as_of=end_d,
                start_date=start_d,
            )
            overall_stats = att_repo.get_batch_attendance_summaries(
                batch.id,
                stu_ids,
                as_of=end_d,
            )

            for student in students:
                user = getattr(student, "user", None)
                if user is None or not user.is_active or not user.email or "@" not in user.email:
                    continue

                w = weekly_stats.get(student.id, {})
                o = overall_stats.get(student.id, {})
                if int(o.get("totalLectures", 0)) == 0:
                    continue

                rendered = render_weekly_attendance_summary_email(
                    student_name=user.full_name,
                    student_code=student.student_code,
                    course_name=course_name,
                    batch_name=batch.name,
                    week_range_str=week_range_str,
                    weekly_present=int(w.get("presentDays", 0)),
                    weekly_absent=int(w.get("absentCount", 0)),
                    weekly_total=int(w.get("totalLectures", 0)),
                    overall_percentage=float(o.get("attendancePercent", 0.0)),
                    threshold_percentage=threshold,
                    portal_url=settings.STUDENT_PORTAL_URL,
                )

                logs_to_create.append(
                    EmailNotificationLog(
                        idempotency_key=f"weekly:{batch.id}:{student.id}:{start_d.isoformat()}:{end_d.isoformat()}",
                        recipient_student_id=student.id,
                        recipient_user_id=user.id,
                        recipient_name=user.full_name,
                        recipient_email=user.email.strip(),
                        batch_id=batch.id,
                        notification_type="WEEKLY_SUMMARY",
                        subject=rendered.subject,
                        html_body=rendered.html_body,
                        text_body=rendered.text_body,
                        reference_type="BATCH_WEEKLY_SUMMARY",
                        reference_id=batch.id,
                        status="PENDING",
                        provider="BREVO",
                        created_by=current_user.id,
                    )
                )

        created = self.repo.create_logs_idempotent(logs_to_create)
        queued_ids = [item.id for item in created]
        self.db.commit()

        processed_count = 0
        if queued_ids:
            if settings.EMAIL_ASYNC_DISPATCH:
                self.trigger_async_dispatch(queued_ids)
            else:
                processed_count = self.process_pending_queue(target_ids=queued_ids)

        return WeeklySummaryTriggerResponse(
            message=f"Queued {len(queued_ids)} weekly attendance summary emails.",
            queued_count=len(queued_ids),
            processed_count=processed_count,
        )

    # --------------------------------------------------
    # Queue Processing, Retries & Async Dispatch
    # --------------------------------------------------

    def trigger_async_dispatch(self, email_ids: list[UUID]) -> None:
        if not email_ids:
            return
        if not settings.EMAIL_ASYNC_DISPATCH:
            return
        worker = threading.Thread(
            target=_dispatch_worker_thread,
            args=(list(email_ids),),
            daemon=True,
            name="email-dispatch-worker",
        )
        worker.start()

    def process_pending_queue(
        self,
        *,
        target_ids: list[UUID] | None = None,
        limit: int = 200,
    ) -> int:
        """Deliver queued/retryable emails one by one while enforcing daily quota."""
        now_utc = datetime.now(timezone.utc)
        config = self.repo.get_configuration()
        due_items = self.repo.get_due_for_dispatch(
            now_utc=now_utc,
            target_ids=target_ids,
            limit=limit,
        )
        if not due_items:
            return 0

        if config is None or not config.is_enabled:
            return 0

        plain_key = self._decrypt_stored_api_key(config)
        if not plain_key or not config.sender_email:
            for item in due_items:
                item.status = "FAILED"
                item.error_message = (
                    "Brevo API key or sender email is missing or could not be decrypted."
                )
                self.repo.add_event(
                    EmailNotificationEvent(
                        email_notification_id=item.id,
                        event_type="FAILED",
                        reason=item.error_message,
                        occurred_at=now_utc,
                    )
                )
            self.db.commit()
            return len(due_items)

        daily_limit = int(config.daily_send_limit or 300)
        sent_today = self.repo.count_sent_on_utc_date(now_utc.date())
        processed = 0
        retry_schedules: list[tuple[float, UUID]] = []

        for item in due_items:
            if sent_today >= daily_limit:
                item.status = "QUEUED_QUOTA"
                item.error_message = (
                    f"Daily email quota ({daily_limit}/day) reached. "
                    "Remaining queued safely for subsequent dispatch."
                )
                processed += 1
                continue

            res = self.brevo_client.send_transactional_email(
                api_key=plain_key,
                sender_name=config.sender_name or "Student Management System",
                sender_email=config.sender_email,
                recipient_email=item.recipient_email,
                recipient_name=item.recipient_name,
                subject=item.subject,
                html_body=item.html_body,
                text_body=item.text_body,
                tags=[item.notification_type],
                notification_id=str(item.id),
            )
            event_time = datetime.now(timezone.utc)
            processed += 1

            if res.ok:
                sent_today += 1
                item.status = "SENT"
                item.provider_message_id = res.message_id
                item.sent_at = event_time
                item.next_retry_at = None
                item.error_message = None
                item.last_event = "SENT"
                item.last_event_at = event_time
                self.repo.add_event(
                    EmailNotificationEvent(
                        email_notification_id=item.id,
                        event_type="SENT",
                        provider_message_id=res.message_id,
                        reason="Accepted by Brevo transactional API",
                        occurred_at=event_time,
                    )
                )
                continue

            if res.retryable and item.retry_count < item.max_retries:
                item.retry_count += 1
                delay_seconds = 15 * (3 ** (item.retry_count - 1))
                item.status = "RETRYING"
                item.next_retry_at = event_time + timedelta(seconds=delay_seconds)
                item.error_message = res.error_message
                item.last_event = "RETRY_SCHEDULED"
                item.last_event_at = event_time
                self.repo.add_event(
                    EmailNotificationEvent(
                        email_notification_id=item.id,
                        event_type="RETRY_SCHEDULED",
                        reason=f"Attempt {item.retry_count}/{item.max_retries}: {res.error_message}",
                        occurred_at=event_time,
                    )
                )
                if settings.EMAIL_ASYNC_DISPATCH:
                    retry_schedules.append((float(delay_seconds), item.id))
            else:
                item.status = "FAILED"
                item.next_retry_at = None
                item.error_message = res.error_message
                item.last_event = "FAILED"
                item.last_event_at = event_time
                self.repo.add_event(
                    EmailNotificationEvent(
                        email_notification_id=item.id,
                        event_type="FAILED",
                        reason=res.error_message,
                        occurred_at=event_time,
                    )
                )

        self.db.commit()

        for delay_sec, log_id in retry_schedules:
            timer = threading.Timer(
                delay_sec,
                _dispatch_worker_thread,
                args=([log_id],),
            )
            timer.daemon = True
            timer.start()

        return processed

    # --------------------------------------------------
    # History, Detail, Retry & Admin Operations
    # --------------------------------------------------

    def get_history(
        self,
        *,
        current_user: User,
        search: str | None = None,
        batch_id: UUID | None = None,
        notification_type: str | None = None,
        status_filter: str | None = None,
        start_date: date | None = None,
        end_date: date | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> EmailNotificationHistoryResponse:
        self._ensure_admin(current_user)
        config = self.repo.get_configuration()
        daily_limit = int(config.daily_send_limit or 300) if config else 300

        kpis_dict = self.repo.get_kpis(daily_send_limit=daily_limit)
        items, total = self.repo.list_history(
            search=search,
            batch_id=batch_id,
            notification_type=notification_type,
            status_filter=status_filter,
            start_date=start_date,
            end_date=end_date,
            page=page,
            page_size=page_size,
        )

        return EmailNotificationHistoryResponse(
            kpis=EmailNotificationSummaryKPIs(**kpis_dict),
            items=[self._to_log_item(item) for item in items],
            total=total,
            page=page,
            page_size=page_size,
        )

    def get_detail(
        self,
        log_id: UUID,
        current_user: User,
    ) -> EmailNotificationDetail:
        self._ensure_admin(current_user)
        entry = self.repo.get_by_id(log_id)
        if entry is None:
            raise HTTPException(404, "Email notification log not found.")

        base = self._to_log_item(entry)
        return EmailNotificationDetail(
            **base.model_dump(),
            html_body=entry.html_body,
            text_body=entry.text_body,
            reference_type=entry.reference_type,
            reference_id=entry.reference_id,
            events=[
                EmailNotificationEventRead.model_validate(ev)
                for ev in entry.events
            ],
        )

    def retry_notification(
        self,
        log_id: UUID,
        current_user: User,
    ) -> EmailNotificationLogItem:
        self._ensure_admin(current_user)
        entry = self.repo.get_by_id(log_id)
        if entry is None:
            raise HTTPException(404, "Email notification log not found.")

        if entry.status in {"SENT", "DELIVERED", "OPENED", "CLICKED"}:
            raise HTTPException(
                400,
                f"Cannot retry email already in {entry.status} status.",
            )

        entry.status = "PENDING"
        entry.next_retry_at = None
        entry.error_message = None
        if entry.retry_count >= entry.max_retries:
            entry.max_retries = entry.retry_count + 1
        self.db.commit()

        self.process_pending_queue(target_ids=[entry.id])
        refreshed = self.repo.get_by_id(entry.id) or entry
        return self._to_log_item(refreshed)

    def trigger_process_queue_admin(self, current_user: User) -> dict:
        self._ensure_admin(current_user)
        processed = self.process_pending_queue()
        return {
            "message": f"Processed {processed} queued email notifications.",
            "processed_count": processed,
        }

    def list_filter_options(self, current_user: User) -> dict:
        self._ensure_admin(current_user)
        batches = (
            self.db.query(Batch)
            .filter(Batch.is_active.is_(True))
            .order_by(asc(Batch.name))
            .all()
        )
        courses = (
            self.db.query(Course)
            .filter(Course.is_active.is_(True))
            .order_by(asc(Course.name))
            .all()
        )
        students = (
            self.db.query(Student)
            .options(joinedload(Student.user))
            .filter(Student.status == "ACTIVE")
            .order_by(asc(Student.student_code))
            .limit(500)
            .all()
        )
        return {
            "batches": [
                {"id": str(b.id), "name": b.name, "code": b.code}
                for b in batches
            ],
            "courses": [
                {"id": str(c.id), "name": c.name, "code": c.code}
                for c in courses
            ],
            "students": [
                {
                    "id": str(s.id),
                    "student_code": s.student_code,
                    "full_name": s.user.full_name if s.user else s.student_code,
                    "email": s.user.email if s.user else "",
                }
                for s in students
                if s.user and s.user.is_active
            ],
        }

    # --------------------------------------------------
    # Brevo Webhook Handler
    # --------------------------------------------------

    def verify_webhook_token(self, provided_token: str | None) -> None:
        config = self.repo.get_configuration()
        expected: str | None = None
        if config and config.webhook_secret_encrypted:
            try:
                expected = decrypt_secret(config.webhook_secret_encrypted)
            except ValueError:
                expected = None
        if not expected:
            expected = settings.BREVO_WEBHOOK_SECRET

        if not expected:
            return

        candidate = (provided_token or "").strip()
        if candidate.lower().startswith("bearer "):
            candidate = candidate[7:].strip()

        if not candidate or not hmac.compare_digest(candidate, expected):
            raise HTTPException(401, "Invalid Brevo webhook verification token.")

    def process_brevo_webhook(
        self,
        raw_payload: dict | list[dict],
        provided_token: str | None = None,
    ) -> dict:
        self.verify_webhook_token(provided_token)
        events = raw_payload if isinstance(raw_payload, list) else [raw_payload]
        now_utc = datetime.now(timezone.utc)
        updated = 0

        event_mapping = {
            "request": ("SENT", "SENT"),
            "sent": ("SENT", "SENT"),
            "delivered": ("DELIVERED", "DELIVERED"),
            "opened": ("OPENED", "OPENED"),
            "unique_opened": ("OPENED", "OPENED"),
            "loaded_by_proxy": ("OPENED", "OPENED"),
            "click": ("CLICKED", "CLICKED"),
            "clicked": ("CLICKED", "CLICKED"),
            "hard_bounce": ("BOUNCED", "HARD_BOUNCE"),
            "soft_bounce": ("BOUNCED", "SOFT_BOUNCE"),
            "bounce": ("BOUNCED", "BOUNCED"),
            "blocked": ("BLOCKED", "BLOCKED"),
            "spam": ("BLOCKED", "SPAM"),
            "complaint": ("BLOCKED", "COMPLAINT"),
            "unsubscribed": ("BLOCKED", "UNSUBSCRIBED"),
            "error": ("FAILED", "ERROR"),
            "invalid_email": ("FAILED", "INVALID_EMAIL"),
            "deferred": ("RETRYING", "DEFERRED"),
        }

        for item in events:
            if not isinstance(item, dict):
                continue
            raw_event = str(item.get("event") or "").strip().lower()
            message_id = item.get("message-id") or item.get("messageId")
            if not message_id:
                continue

            log_entry = self.repo.get_by_provider_message_id(str(message_id))
            if log_entry is None:
                continue

            mapped_status, normalized_event = event_mapping.get(
                raw_event, (None, raw_event.upper() or "EVENT")
            )
            reason = item.get("reason") or item.get("tag")

            self.repo.add_event(
                EmailNotificationEvent(
                    email_notification_id=log_entry.id,
                    event_type=normalized_event,
                    provider_message_id=str(message_id),
                    reason=str(reason)[:500] if reason else None,
                    raw_payload=json.dumps(item, default=str)[:4000],
                    occurred_at=now_utc,
                )
            )
            log_entry.last_event = normalized_event
            log_entry.last_event_at = now_utc

            if mapped_status:
                current_stage = _DELIVERY_STAGE_ORDER.get(log_entry.status, 0)
                new_stage = _DELIVERY_STAGE_ORDER.get(mapped_status, 0)
                if new_stage >= current_stage or mapped_status in {"BOUNCED", "BLOCKED", "FAILED"}:
                    log_entry.status = mapped_status
                if mapped_status == "SENT" and log_entry.sent_at is None:
                    log_entry.sent_at = now_utc
                if mapped_status in {"DELIVERED", "OPENED", "CLICKED"} and log_entry.delivered_at is None:
                    log_entry.delivered_at = now_utc
                if mapped_status in {"BOUNCED", "BLOCKED", "FAILED"} and reason:
                    log_entry.error_message = str(reason)[:500]

            updated += 1

        self.db.commit()
        return {"ok": True, "processed_events": updated}
