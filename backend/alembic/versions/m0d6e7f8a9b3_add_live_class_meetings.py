"""Add live_class_meetings table for Google Meet live class integration.

Revision ID: m0d6e7f8a9b3
Revises: l9c5d6e7f8a2
Create Date: 2026-12-21 12:35:00.000000
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "m0d6e7f8a9b3"
down_revision = "l9c5d6e7f8a2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "live_class_meetings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("title", sa.String(length=200), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("meeting_url", sa.Text(), nullable=False),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "is_active",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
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
        "ix_live_class_meetings_is_active",
        "live_class_meetings",
        ["is_active"],
    )
    op.create_index(
        "ix_live_class_meetings_created_by",
        "live_class_meetings",
        ["created_by"],
    )
    op.create_index(
        "ix_live_class_meetings_active_updated",
        "live_class_meetings",
        ["is_active", "updated_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_live_class_meetings_active_updated", table_name="live_class_meetings")
    op.drop_index("ix_live_class_meetings_created_by", table_name="live_class_meetings")
    op.drop_index("ix_live_class_meetings_is_active", table_name="live_class_meetings")
    op.drop_table("live_class_meetings")
