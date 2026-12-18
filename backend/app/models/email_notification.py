import uuid

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


class EmailConfiguration(Base):
    """Encrypted provider configuration for transactional email notifications."""

    __tablename__ = "email_configurations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    provider = Column(
        String(30),
        nullable=False,
        default="BREVO",
        server_default="BREVO",
    )
    api_key_encrypted = Column(Text, nullable=True)
    api_key_masked = Column(String(120), nullable=True)

    sender_name = Column(
        String(150),
        nullable=False,
        default="Student Management System",
        server_default="Student Management System",
    )
    sender_email = Column(String(255), nullable=True)
    test_email = Column(String(255), nullable=True)

    is_enabled = Column(
        Boolean,
        nullable=False,
        default=False,
        server_default="false",
    )

    low_attendance_threshold = Column(
        Float,
        nullable=False,
        default=75.0,
        server_default="75.0",
    )
    low_attendance_cooldown_days = Column(
        Integer,
        nullable=False,
        default=7,
        server_default="7",
    )
    daily_send_limit = Column(
        Integer,
        nullable=False,
        default=300,
        server_default="300",
    )

    webhook_secret_encrypted = Column(Text, nullable=True)
    webhook_secret_masked = Column(String(120), nullable=True)

    last_tested_at = Column(DateTime(timezone=True), nullable=True)
    last_test_status = Column(String(30), nullable=True)
    last_test_error = Column(Text, nullable=True)

    updated_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    updater = relationship("User", foreign_keys=[updated_by])


class EmailNotificationLog(Base):
    """Persistent queue and delivery log for individual outbound transactional emails."""

    __tablename__ = "email_notifications"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    idempotency_key = Column(
        String(255),
        nullable=True,
        unique=True,
        index=True,
    )

    recipient_student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    recipient_user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    recipient_name = Column(String(150), nullable=False)
    recipient_email = Column(String(255), nullable=False, index=True)

    batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # ATTENDANCE_ABSENT, NOTICE, LOW_ATTENDANCE, WEEKLY_SUMMARY, TEST
    notification_type = Column(String(40), nullable=False, index=True)
    subject = Column(String(255), nullable=False)
    html_body = Column(Text, nullable=False)
    text_body = Column(Text, nullable=True)

    reference_type = Column(String(60), nullable=True)
    reference_id = Column(UUID(as_uuid=True), nullable=True, index=True)

    # PENDING, RETRYING, QUEUED_QUOTA, SENT, DELIVERED, OPENED, CLICKED, BOUNCED, BLOCKED, FAILED
    status = Column(
        String(30),
        nullable=False,
        default="PENDING",
        server_default="PENDING",
        index=True,
    )

    provider = Column(
        String(30),
        nullable=False,
        default="BREVO",
        server_default="BREVO",
    )
    provider_message_id = Column(String(255), nullable=True, index=True)

    retry_count = Column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    max_retries = Column(
        Integer,
        nullable=False,
        default=3,
        server_default="3",
    )
    next_retry_at = Column(DateTime(timezone=True), nullable=True, index=True)

    last_event = Column(String(60), nullable=True)
    last_event_at = Column(DateTime(timezone=True), nullable=True)
    error_message = Column(Text, nullable=True)

    sent_at = Column(DateTime(timezone=True), nullable=True)
    delivered_at = Column(DateTime(timezone=True), nullable=True)

    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    student = relationship("Student", foreign_keys=[recipient_student_id])
    recipient_user = relationship("User", foreign_keys=[recipient_user_id])
    batch = relationship("Batch", foreign_keys=[batch_id])
    creator = relationship("User", foreign_keys=[created_by])

    events = relationship(
        "EmailNotificationEvent",
        back_populates="email_log",
        cascade="all, delete-orphan",
        order_by="EmailNotificationEvent.occurred_at.desc()",
    )

    __table_args__ = (
        Index(
            "ix_email_notifications_status_created",
            "status",
            "created_at",
        ),
        Index(
            "ix_email_notifications_type_created",
            "notification_type",
            "created_at",
        ),
        Index(
            "ix_email_notifications_low_att_lookup",
            "notification_type",
            "recipient_student_id",
            "batch_id",
            "created_at",
        ),
    )


class EmailNotificationEvent(Base):
    """Webhook and delivery tracking event timeline for each outbound email."""

    __tablename__ = "email_notification_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    email_notification_id = Column(
        UUID(as_uuid=True),
        ForeignKey("email_notifications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    event_type = Column(String(60), nullable=False)
    provider_message_id = Column(String(255), nullable=True)
    reason = Column(Text, nullable=True)
    raw_payload = Column(Text, nullable=True)

    occurred_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    email_log = relationship("EmailNotificationLog", back_populates="events")
