from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models.email_notification import (
    EmailConfiguration,
    EmailNotificationEvent,
    EmailNotificationLog,
)
from app.models.organization import Batch
from app.models.people import Student


ACCEPTED_OR_FURTHER_STATUSES = ("SENT", "DELIVERED", "OPENED", "CLICKED")
PENDING_LIKE_STATUSES = ("PENDING", "RETRYING", "QUEUED_QUOTA")
FAILED_LIKE_STATUSES = ("FAILED", "BOUNCED", "BLOCKED")


class EmailNotificationRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_configuration(self) -> EmailConfiguration | None:
        return (
            self.db.query(EmailConfiguration)
            .order_by(EmailConfiguration.created_at.asc())
            .first()
        )

    def create_configuration(self, config: EmailConfiguration) -> EmailConfiguration:
        self.db.add(config)
        self.db.flush()
        return config

    def count_sent_on_utc_date(self, target_date: date) -> int:
        start_dt = datetime.combine(target_date, time.min, tzinfo=timezone.utc)
        end_dt = start_dt + timedelta(days=1)
        return int(
            self.db.query(func.count(EmailNotificationLog.id))
            .filter(
                EmailNotificationLog.status.in_(ACCEPTED_OR_FURTHER_STATUSES),
                EmailNotificationLog.sent_at.isnot(None),
                EmailNotificationLog.sent_at >= start_dt,
                EmailNotificationLog.sent_at < end_dt,
            )
            .scalar()
            or 0
        )

    def count_absence_emails_for_session_student(
        self,
        session_id: UUID,
        student_id: UUID,
    ) -> int:
        return int(
            self.db.query(func.count(EmailNotificationLog.id))
            .filter(
                EmailNotificationLog.notification_type == "ATTENDANCE_ABSENT",
                EmailNotificationLog.reference_id == session_id,
                EmailNotificationLog.recipient_student_id == student_id,
            )
            .scalar()
            or 0
        )

    def has_recent_low_attendance_alert(
        self,
        student_id: UUID,
        batch_id: UUID,
        cutoff_dt: datetime,
    ) -> bool:
        existing = (
            self.db.query(EmailNotificationLog.id)
            .filter(
                EmailNotificationLog.notification_type == "LOW_ATTENDANCE",
                EmailNotificationLog.recipient_student_id == student_id,
                EmailNotificationLog.batch_id == batch_id,
                EmailNotificationLog.status != "FAILED",
                EmailNotificationLog.created_at >= cutoff_dt,
            )
            .first()
        )
        return existing is not None

    def create_logs_idempotent(
        self,
        logs: list[EmailNotificationLog],
    ) -> list[EmailNotificationLog]:
        created: list[EmailNotificationLog] = []
        for entry in logs:
            if entry.idempotency_key:
                exists = self.db.scalar(
                    select(EmailNotificationLog.id).where(
                        EmailNotificationLog.idempotency_key == entry.idempotency_key
                    )
                )
                if exists is not None:
                    continue

            try:
                with self.db.begin_nested():
                    self.db.add(entry)
                    self.db.flush()
                created.append(entry)
            except IntegrityError:
                continue

        return created

    def get_by_id(self, log_id: UUID) -> EmailNotificationLog | None:
        return (
            self.db.query(EmailNotificationLog)
            .options(
                joinedload(EmailNotificationLog.batch),
                joinedload(EmailNotificationLog.student),
                joinedload(EmailNotificationLog.events),
            )
            .filter(EmailNotificationLog.id == log_id)
            .first()
        )

    def get_by_ids(self, log_ids: list[UUID]) -> list[EmailNotificationLog]:
        if not log_ids:
            return []
        return (
            self.db.query(EmailNotificationLog)
            .filter(EmailNotificationLog.id.in_(log_ids))
            .order_by(EmailNotificationLog.created_at.asc())
            .all()
        )

    def get_due_for_dispatch(
        self,
        *,
        now_utc: datetime,
        target_ids: list[UUID] | None = None,
        limit: int = 200,
    ) -> list[EmailNotificationLog]:
        query = self.db.query(EmailNotificationLog)
        if target_ids is not None:
            if not target_ids:
                return []
            query = query.filter(EmailNotificationLog.id.in_(target_ids))

        query = query.filter(
            or_(
                EmailNotificationLog.status.in_(("PENDING", "QUEUED_QUOTA")),
                (
                    (EmailNotificationLog.status == "RETRYING")
                    & (
                        EmailNotificationLog.next_retry_at.is_(None)
                        | (EmailNotificationLog.next_retry_at <= now_utc)
                    )
                ),
            )
        )
        return (
            query.order_by(EmailNotificationLog.created_at.asc())
            .limit(limit)
            .all()
        )

    def get_by_provider_message_id(
        self,
        message_id: str,
    ) -> EmailNotificationLog | None:
        cleaned = (message_id or "").strip()
        if not cleaned:
            return None
        stripped = cleaned.strip("<>")
        candidates = {cleaned, stripped, f"<{stripped}>"}
        return (
            self.db.query(EmailNotificationLog)
            .filter(EmailNotificationLog.provider_message_id.in_(candidates))
            .first()
        )

    def add_event(self, event: EmailNotificationEvent) -> EmailNotificationEvent:
        self.db.add(event)
        self.db.flush()
        return event

    def get_kpis(
        self,
        *,
        daily_send_limit: int = 300,
        today_utc: date | None = None,
    ) -> dict[str, int]:
        today_date = today_utc or datetime.now(timezone.utc).date()
        status_rows = (
            self.db.query(
                EmailNotificationLog.status,
                func.count(EmailNotificationLog.id),
            )
            .group_by(EmailNotificationLog.status)
            .all()
        )
        status_counts = {str(st): int(cnt) for st, cnt in status_rows}

        type_rows = (
            self.db.query(
                EmailNotificationLog.notification_type,
                func.count(EmailNotificationLog.id),
            )
            .group_by(EmailNotificationLog.notification_type)
            .all()
        )
        type_counts = {str(tp): int(cnt) for tp, cnt in type_rows}

        total = sum(status_counts.values())
        sent_emails = sum(
            status_counts.get(k, 0) for k in ACCEPTED_OR_FURTHER_STATUSES
        )
        delivered_emails = sum(
            status_counts.get(k, 0) for k in ("DELIVERED", "OPENED", "CLICKED")
        )
        opened_emails = sum(
            status_counts.get(k, 0) for k in ("OPENED", "CLICKED")
        )
        failed_emails = sum(
            status_counts.get(k, 0) for k in FAILED_LIKE_STATUSES
        )
        pending_emails = sum(
            status_counts.get(k, 0) for k in PENDING_LIKE_STATUSES
        )

        return {
            "total_emails": total,
            "sent_emails": sent_emails,
            "delivered_emails": delivered_emails,
            "opened_emails": opened_emails,
            "failed_emails": failed_emails,
            "pending_emails": pending_emails,
            "attendance_notifications": type_counts.get("ATTENDANCE_ABSENT", 0),
            "notice_notifications": type_counts.get("NOTICE", 0),
            "low_attendance_warnings": type_counts.get("LOW_ATTENDANCE", 0),
            "weekly_summary_notifications": type_counts.get("WEEKLY_SUMMARY", 0),
            "daily_sent_today": self.count_sent_on_utc_date(today_date),
            "daily_send_limit": daily_send_limit,
        }

    def list_history(
        self,
        *,
        search: str | None = None,
        batch_id: UUID | None = None,
        notification_type: str | None = None,
        status_filter: str | None = None,
        start_date: date | None = None,
        end_date: date | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[EmailNotificationLog], int]:
        query = (
            self.db.query(EmailNotificationLog)
            .options(
                joinedload(EmailNotificationLog.batch),
                joinedload(EmailNotificationLog.student),
            )
        )

        if search and search.strip():
            term = f"%{search.strip()}%"
            query = query.outerjoin(
                Student,
                EmailNotificationLog.recipient_student_id == Student.id,
            ).filter(
                or_(
                    EmailNotificationLog.recipient_name.ilike(term),
                    EmailNotificationLog.recipient_email.ilike(term),
                    EmailNotificationLog.subject.ilike(term),
                    Student.student_code.ilike(term),
                )
            )

        if batch_id is not None:
            query = query.filter(EmailNotificationLog.batch_id == batch_id)

        if notification_type:
            query = query.filter(
                EmailNotificationLog.notification_type == notification_type.upper()
            )

        if status_filter:
            upper_status = status_filter.upper()
            if upper_status == "PENDING_ALL":
                query = query.filter(
                    EmailNotificationLog.status.in_(PENDING_LIKE_STATUSES)
                )
            elif upper_status == "FAILED_ALL":
                query = query.filter(
                    EmailNotificationLog.status.in_(FAILED_LIKE_STATUSES)
                )
            else:
                query = query.filter(EmailNotificationLog.status == upper_status)

        if start_date is not None:
            start_dt = datetime.combine(start_date, time.min, tzinfo=timezone.utc)
            query = query.filter(EmailNotificationLog.created_at >= start_dt)

        if end_date is not None:
            end_dt = datetime.combine(
                end_date + timedelta(days=1),
                time.min,
                tzinfo=timezone.utc,
            )
            query = query.filter(EmailNotificationLog.created_at < end_dt)

        total = query.count()
        items = (
            query.order_by(EmailNotificationLog.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )
        return items, total
