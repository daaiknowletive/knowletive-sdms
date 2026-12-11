"""add student sidebar notification fields

Revision ID: d1a4c8e9b2f0
Revises: c4e91b7a2d60
Create Date: 2026-12-11
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "d1a4c8e9b2f0"
down_revision: Union[str, Sequence[str], None] = "c4e91b7a2d60"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Extend notifications table for student sidebar badge tracking."""
    op.add_column(
        "notifications",
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )
    op.add_column(
        "notifications",
        sa.Column("module_slug", sa.String(length=50), nullable=True),
    )
    op.add_column(
        "notifications",
        sa.Column("notification_type", sa.String(length=50), nullable=True),
    )
    op.add_column(
        "notifications",
        sa.Column(
            "reference_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
    )
    op.add_column(
        "notifications",
        sa.Column("reference_type", sa.String(length=50), nullable=True),
    )

    op.create_foreign_key(
        "fk_notifications_student_id_students",
        "notifications",
        "students",
        ["student_id"],
        ["id"],
        ondelete="CASCADE",
    )

    op.create_index(
        "ix_notifications_student_id",
        "notifications",
        ["student_id"],
        unique=False,
    )
    op.create_index(
        "ix_notifications_module_slug",
        "notifications",
        ["module_slug"],
        unique=False,
    )
    op.create_index(
        "ix_notifications_student_module_read",
        "notifications",
        ["student_id", "module_slug", "is_read"],
        unique=False,
    )
    op.create_index(
        "ix_notifications_is_read",
        "notifications",
        ["is_read"],
        unique=False,
    )
    op.create_index(
        "ix_notifications_created_at",
        "notifications",
        ["created_at"],
        unique=False,
    )

    # Backfill existing student announcement and community post notifications.
    op.execute(
        """
        UPDATE notifications AS n
        SET
            student_id = s.id,
            module_slug = CASE
                WHEN n.announcement_id IS NOT NULL THEN 'announcements'
                WHEN n.community_post_id IS NOT NULL THEN 'community-feed'
                ELSE n.module_slug
            END,
            notification_type = CASE
                WHEN n.announcement_id IS NOT NULL THEN 'ANNOUNCEMENT'
                WHEN n.community_post_id IS NOT NULL THEN 'POST'
                ELSE n.notification_type
            END,
            reference_id = COALESCE(n.announcement_id, n.community_post_id, n.reference_id),
            reference_type = CASE
                WHEN n.announcement_id IS NOT NULL THEN 'ANNOUNCEMENT'
                WHEN n.community_post_id IS NOT NULL THEN 'COMMUNITY_POST'
                ELSE n.reference_type
            END
        FROM students AS s
        WHERE s.user_id = n.user_id
          AND n.student_id IS NULL
        """
    )

    op.create_index(
        "uq_notifications_student_event",
        "notifications",
        [
            "user_id",
            "module_slug",
            "notification_type",
            "reference_type",
            "reference_id",
        ],
        unique=True,
        postgresql_where=sa.text(
            "module_slug IS NOT NULL AND reference_id IS NOT NULL"
        ),
    )


def downgrade() -> None:
    """Revert student sidebar notification columns and indexes."""
    op.drop_index(
        "uq_notifications_student_event",
        table_name="notifications",
        postgresql_where=sa.text(
            "module_slug IS NOT NULL AND reference_id IS NOT NULL"
        ),
    )
    op.drop_index("ix_notifications_created_at", table_name="notifications")
    op.drop_index("ix_notifications_is_read", table_name="notifications")
    op.drop_index(
        "ix_notifications_student_module_read",
        table_name="notifications",
    )
    op.drop_index("ix_notifications_module_slug", table_name="notifications")
    op.drop_index("ix_notifications_student_id", table_name="notifications")

    op.drop_constraint(
        "fk_notifications_student_id_students",
        "notifications",
        type_="foreignkey",
    )

    op.drop_column("notifications", "reference_type")
    op.drop_column("notifications", "reference_id")
    op.drop_column("notifications", "notification_type")
    op.drop_column("notifications", "module_slug")
    op.drop_column("notifications", "student_id")
