"""Add study_material_notifications table for student and faculty category badges.

Revision ID: i6f2b3c4d5e9
Revises: h5e1a2b3c4d8
Create Date: 2026-12-14 12:20:00.000000
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "i6f2b3c4d5e9"
down_revision = "h5e1a2b3c4d8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "study_material_notifications",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "recipient_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("recipient_role", sa.String(length=20), nullable=False),
        sa.Column(
            "material_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("study_materials.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "submission_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("assignment_submissions.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("event_type", sa.String(length=50), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("material_title", sa.String(length=255), nullable=False),
        sa.Column("subject", sa.String(length=150), nullable=True),
        sa.Column("topic", sa.String(length=200), nullable=True),
        sa.Column(
            "batch_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("batches.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "actor_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("dedup_key", sa.String(length=160), nullable=False),
        sa.Column(
            "is_read",
            sa.Boolean(),
            nullable=False,
            server_default="false",
        ),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint(
            "recipient_user_id",
            "dedup_key",
            name="uq_study_material_notif_user_dedup",
        ),
    )
    op.create_index(
        "ix_study_material_notifications_recipient_user_id",
        "study_material_notifications",
        ["recipient_user_id"],
    )
    op.create_index(
        "ix_study_material_notifications_recipient_role",
        "study_material_notifications",
        ["recipient_role"],
    )
    op.create_index(
        "ix_study_material_notifications_material_id",
        "study_material_notifications",
        ["material_id"],
    )
    op.create_index(
        "ix_study_material_notifications_category",
        "study_material_notifications",
        ["category"],
    )
    op.create_index(
        "ix_study_material_notifications_is_read",
        "study_material_notifications",
        ["is_read"],
    )
    op.create_index(
        "ix_study_material_notifications_created_at",
        "study_material_notifications",
        ["created_at"],
    )
    op.create_index(
        "ix_sm_notif_user_read_cat_created",
        "study_material_notifications",
        ["recipient_user_id", "is_read", "category", "created_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_sm_notif_user_read_cat_created",
        table_name="study_material_notifications",
    )
    op.drop_index(
        "ix_study_material_notifications_created_at",
        table_name="study_material_notifications",
    )
    op.drop_index(
        "ix_study_material_notifications_is_read",
        table_name="study_material_notifications",
    )
    op.drop_index(
        "ix_study_material_notifications_category",
        table_name="study_material_notifications",
    )
    op.drop_index(
        "ix_study_material_notifications_material_id",
        table_name="study_material_notifications",
    )
    op.drop_index(
        "ix_study_material_notifications_recipient_role",
        table_name="study_material_notifications",
    )
    op.drop_index(
        "ix_study_material_notifications_recipient_user_id",
        table_name="study_material_notifications",
    )
    op.drop_table("study_material_notifications")
