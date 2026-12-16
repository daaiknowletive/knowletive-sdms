"""Add video_resources tables for faculty/admin video learning posts.

Revision ID: k8b4c5d6e7f1
Revises: j7a3b4c5d6e0
Create Date: 2026-12-16 16:20:00.000000
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "k8b4c5d6e7f1"
down_revision = "j7a3b4c5d6e0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "video_resources",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("video_url", sa.Text(), nullable=False),
        sa.Column("embed_url", sa.Text(), nullable=True),
        sa.Column("thumbnail_url", sa.Text(), nullable=True),
        sa.Column(
            "platform",
            sa.String(length=30),
            nullable=False,
            server_default="OTHER",
        ),
        sa.Column(
            "category",
            sa.String(length=80),
            nullable=False,
            server_default="General",
        ),
        sa.Column(
            "target_scope",
            sa.String(length=20),
            nullable=False,
            server_default="ALL",
        ),
        sa.Column(
            "status",
            sa.String(length=20),
            nullable=False,
            server_default="PUBLISHED",
        ),
        sa.Column(
            "posted_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "is_deleted",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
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
        sa.CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED')",
            name="ck_video_resources_status",
        ),
        sa.CheckConstraint(
            "target_scope IN ('ALL', 'BATCH', 'STUDENT')",
            name="ck_video_resources_target_scope",
        ),
        sa.CheckConstraint(
            "platform IN ('YOUTUBE', 'YOUTUBE_SHORTS', 'GOOGLE_DRIVE', 'VIMEO', 'OTHER')",
            name="ck_video_resources_platform",
        ),
    )

    op.create_index("ix_video_resources_platform", "video_resources", ["platform"])
    op.create_index("ix_video_resources_category", "video_resources", ["category"])
    op.create_index("ix_video_resources_target_scope", "video_resources", ["target_scope"])
    op.create_index("ix_video_resources_status", "video_resources", ["status"])
    op.create_index("ix_video_resources_posted_by", "video_resources", ["posted_by"])
    op.create_index("ix_video_resources_published_at", "video_resources", ["published_at"])
    op.create_index("ix_video_resources_is_deleted", "video_resources", ["is_deleted"])
    op.create_index(
        "ix_video_resources_feed_lookup",
        "video_resources",
        ["status", "is_deleted", "published_at"],
    )
    op.create_index(
        "ix_video_resources_category_status",
        "video_resources",
        ["category", "status", "is_deleted"],
    )

    op.create_table(
        "video_resource_batches",
        sa.Column(
            "video_resource_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("video_resources.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "batch_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("batches.id", ondelete="CASCADE"),
            primary_key=True,
        ),
    )

    op.create_table(
        "video_resource_students",
        sa.Column(
            "video_resource_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("video_resources.id", ondelete="CASCADE"),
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
    op.drop_table("video_resource_students")
    op.drop_table("video_resource_batches")
    op.drop_index("ix_video_resources_category_status", table_name="video_resources")
    op.drop_index("ix_video_resources_feed_lookup", table_name="video_resources")
    op.drop_index("ix_video_resources_is_deleted", table_name="video_resources")
    op.drop_index("ix_video_resources_published_at", table_name="video_resources")
    op.drop_index("ix_video_resources_posted_by", table_name="video_resources")
    op.drop_index("ix_video_resources_status", table_name="video_resources")
    op.drop_index("ix_video_resources_target_scope", table_name="video_resources")
    op.drop_index("ix_video_resources_category", table_name="video_resources")
    op.drop_index("ix_video_resources_platform", table_name="video_resources")
    op.drop_table("video_resources")
