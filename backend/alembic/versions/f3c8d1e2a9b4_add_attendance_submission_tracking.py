"""Add submission tracking fields and indexes to attendance_sessions.

Revision ID: f3c8d1e2a9b4
Revises: e2b7c9d4a1f8
Create Date: 2026-12-12 11:50:00.000000
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "f3c8d1e2a9b4"
down_revision = "e2b7c9d4a1f8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "attendance_sessions",
        sa.Column(
            "is_submitted",
            sa.Boolean(),
            nullable=False,
            server_default="false",
        ),
    )
    op.add_column(
        "attendance_sessions",
        sa.Column(
            "submitted_by",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )
    op.add_column(
        "attendance_sessions",
        sa.Column(
            "submitted_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
    )
    op.create_foreign_key(
        "fk_attendance_sessions_submitted_by_users",
        "attendance_sessions",
        "users",
        ["submitted_by"],
        ["id"],
        ondelete="RESTRICT",
    )

    # Preserve existing already-saved attendance sessions as submitted sheets.
    op.execute(
        """
        UPDATE attendance_sessions
        SET
            is_submitted = TRUE,
            submitted_by = marked_by,
            submitted_at = COALESCE(updated_at, created_at)
        WHERE is_submitted IS FALSE
          AND submitted_at IS NULL
        """
    )

    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_attendance_sessions_is_submitted "
        "ON attendance_sessions (is_submitted)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_attendance_sessions_batch_submitted_date "
        "ON attendance_sessions (batch_id, is_submitted, attendance_date)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_attendance_records_session_student_status "
        "ON attendance_records (session_id, student_id, status)"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_attendance_records_session_student_status")
    op.execute("DROP INDEX IF EXISTS ix_attendance_sessions_batch_submitted_date")
    op.execute("DROP INDEX IF EXISTS ix_attendance_sessions_is_submitted")
    op.drop_constraint(
        "fk_attendance_sessions_submitted_by_users",
        "attendance_sessions",
        type_="foreignkey",
    )
    op.drop_column("attendance_sessions", "submitted_at")
    op.drop_column("attendance_sessions", "submitted_by")
    op.drop_column("attendance_sessions", "is_submitted")
