"""Add Brevo email configuration, notification logs, webhook events, and notice targeting extensions.

Revision ID: l9c5d6e7f8a2
Revises: k8b4c5d6e7f1
Create Date: 2026-12-17 18:00:00.000000
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "l9c5d6e7f8a2"
down_revision = "k8b4c5d6e7f1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "email_configurations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "provider",
            sa.String(length=30),
            nullable=False,
            server_default="BREVO",
        ),
        sa.Column("api_key_encrypted", sa.Text(), nullable=True),
        sa.Column("api_key_masked", sa.String(length=120), nullable=True),
        sa.Column(
            "sender_name",
            sa.String(length=150),
            nullable=False,
            server_default="Student Management System",
        ),
        sa.Column("sender_email", sa.String(length=255), nullable=True),
        sa.Column("test_email", sa.String(length=255), nullable=True),
        sa.Column(
            "is_enabled",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column(
            "low_attendance_threshold",
            sa.Float(),
            nullable=False,
            server_default=sa.text("75.0"),
        ),
        sa.Column(
            "low_attendance_cooldown_days",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("7"),
        ),
        sa.Column(
            "daily_send_limit",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("300"),
        ),
        sa.Column("webhook_secret_encrypted", sa.Text(), nullable=True),
        sa.Column("webhook_secret_masked", sa.String(length=120), nullable=True),
        sa.Column("last_tested_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_test_status", sa.String(length=30), nullable=True),
        sa.Column("last_test_error", sa.Text(), nullable=True),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )

    op.create_table(
        "email_notifications",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("idempotency_key", sa.String(length=255), nullable=True),
        sa.Column(
            "recipient_student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("students.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "recipient_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("recipient_name", sa.String(length=150), nullable=False),
        sa.Column("recipient_email", sa.String(length=255), nullable=False),
        sa.Column(
            "batch_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("batches.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("notification_type", sa.String(length=40), nullable=False),
        sa.Column("subject", sa.String(length=255), nullable=False),
        sa.Column("html_body", sa.Text(), nullable=False),
        sa.Column("text_body", sa.Text(), nullable=True),
        sa.Column("reference_type", sa.String(length=60), nullable=True),
        sa.Column("reference_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "status",
            sa.String(length=30),
            nullable=False,
            server_default="PENDING",
        ),
        sa.Column(
            "provider",
            sa.String(length=30),
            nullable=False,
            server_default="BREVO",
        ),
        sa.Column("provider_message_id", sa.String(length=255), nullable=True),
        sa.Column(
            "retry_count",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "max_retries",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("3"),
        ),
        sa.Column("next_retry_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_event", sa.String(length=60), nullable=True),
        sa.Column("last_event_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )

    op.create_index(
        "ix_email_notifications_idempotency_key",
        "email_notifications",
        ["idempotency_key"],
        unique=True,
    )
    op.create_index(
        "ix_email_notifications_recipient_student_id",
        "email_notifications",
        ["recipient_student_id"],
    )
    op.create_index(
        "ix_email_notifications_recipient_user_id",
        "email_notifications",
        ["recipient_user_id"],
    )
    op.create_index(
        "ix_email_notifications_recipient_email",
        "email_notifications",
        ["recipient_email"],
    )
    op.create_index(
        "ix_email_notifications_batch_id",
        "email_notifications",
        ["batch_id"],
    )
    op.create_index(
        "ix_email_notifications_notification_type",
        "email_notifications",
        ["notification_type"],
    )
    op.create_index(
        "ix_email_notifications_reference_id",
        "email_notifications",
        ["reference_id"],
    )
    op.create_index(
        "ix_email_notifications_status",
        "email_notifications",
        ["status"],
    )
    op.create_index(
        "ix_email_notifications_provider_message_id",
        "email_notifications",
        ["provider_message_id"],
    )
    op.create_index(
        "ix_email_notifications_next_retry_at",
        "email_notifications",
        ["next_retry_at"],
    )
    op.create_index(
        "ix_email_notifications_created_at",
        "email_notifications",
        ["created_at"],
    )
    op.create_index(
        "ix_email_notifications_status_created",
        "email_notifications",
        ["status", "created_at"],
    )
    op.create_index(
        "ix_email_notifications_type_created",
        "email_notifications",
        ["notification_type", "created_at"],
    )
    op.create_index(
        "ix_email_notifications_low_att_lookup",
        "email_notifications",
        ["notification_type", "recipient_student_id", "batch_id", "created_at"],
    )

    op.create_table(
        "email_notification_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "email_notification_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("email_notifications.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("event_type", sa.String(length=60), nullable=False),
        sa.Column("provider_message_id", sa.String(length=255), nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("raw_payload", sa.Text(), nullable=True),
        sa.Column(
            "occurred_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index(
        "ix_email_notification_events_email_notification_id",
        "email_notification_events",
        ["email_notification_id"],
    )

    op.add_column(
        "announcements",
        sa.Column("category", sa.String(length=60), nullable=True),
    )
    op.add_column(
        "announcements",
        sa.Column(
            "priority",
            sa.String(length=20),
            nullable=False,
            server_default="NORMAL",
        ),
    )
    op.add_column(
        "announcements",
        sa.Column(
            "target_course_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("courses.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.create_index(
        "ix_announcements_target_course_id",
        "announcements",
        ["target_course_id"],
    )

    op.create_table(
        "announcement_target_students",
        sa.Column(
            "announcement_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("announcements.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("students.id", ondelete="CASCADE"),
            primary_key=True,
        ),
    )


def downgrade() -> None:
    op.drop_table("announcement_target_students")
    op.drop_index("ix_announcements_target_course_id", table_name="announcements")
    op.drop_column("announcements", "target_course_id")
    op.drop_column("announcements", "priority")
    op.drop_column("announcements", "category")

    op.drop_index(
        "ix_email_notification_events_email_notification_id",
        table_name="email_notification_events",
    )
    op.drop_table("email_notification_events")

    op.drop_index("ix_email_notifications_low_att_lookup", table_name="email_notifications")
    op.drop_index("ix_email_notifications_type_created", table_name="email_notifications")
    op.drop_index("ix_email_notifications_status_created", table_name="email_notifications")
    op.drop_index("ix_email_notifications_created_at", table_name="email_notifications")
    op.drop_index("ix_email_notifications_next_retry_at", table_name="email_notifications")
    op.drop_index("ix_email_notifications_provider_message_id", table_name="email_notifications")
    op.drop_index("ix_email_notifications_status", table_name="email_notifications")
    op.drop_index("ix_email_notifications_reference_id", table_name="email_notifications")
    op.drop_index("ix_email_notifications_notification_type", table_name="email_notifications")
    op.drop_index("ix_email_notifications_batch_id", table_name="email_notifications")
    op.drop_index("ix_email_notifications_recipient_email", table_name="email_notifications")
    op.drop_index("ix_email_notifications_recipient_user_id", table_name="email_notifications")
    op.drop_index("ix_email_notifications_recipient_student_id", table_name="email_notifications")
    op.drop_index("ix_email_notifications_idempotency_key", table_name="email_notifications")
    op.drop_table("email_notifications")

    op.drop_table("email_configurations")
