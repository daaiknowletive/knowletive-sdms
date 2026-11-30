"""Add study materials and batch associations.

Revision ID: d72f8a31c640
Revises: c91d6e4a2f10
Create Date: 2026-11-17
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "d72f8a31c640"
down_revision = "c91d6e4a2f10"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "study_materials",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            nullable=False,
        ),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("subject", sa.String(length=150), nullable=True),
        sa.Column("topic", sa.String(length=200), nullable=True),
        sa.Column(
            "category",
            sa.String(length=40),
            server_default="NOTES",
            nullable=False,
        ),
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="DRAFT",
            nullable=False,
        ),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("stored_filename", sa.String(length=255), nullable=False),
        sa.Column("storage_path", sa.Text(), nullable=False),
        sa.Column("content_type", sa.String(length=150), nullable=True),
        sa.Column("file_extension", sa.String(length=15), nullable=False),
        sa.Column("file_size", sa.Integer(), nullable=False),
        sa.Column(
            "download_count",
            sa.Integer(),
            server_default="0",
            nullable=False,
        ),
        sa.Column(
            "uploaded_by",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "published_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(
            ["uploaded_by"],
            ["users.id"],
            ondelete="RESTRICT",
        ),
        sa.UniqueConstraint(
            "stored_filename",
            name="uq_study_materials_stored_filename",
        ),
    )

    op.create_index(
        "ix_study_materials_subject",
        "study_materials",
        ["subject"],
    )
    op.create_index(
        "ix_study_materials_category",
        "study_materials",
        ["category"],
    )
    op.create_index(
        "ix_study_materials_status",
        "study_materials",
        ["status"],
    )
    op.create_index(
        "ix_study_materials_uploaded_by",
        "study_materials",
        ["uploaded_by"],
    )

    op.create_table(
        "study_material_batches",
        sa.Column(
            "material_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "batch_id",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["material_id"],
            ["study_materials.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["batch_id"],
            ["batches.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "material_id",
            "batch_id",
            name="pk_study_material_batches",
        ),
    )


def downgrade() -> None:
    op.drop_table("study_material_batches")

    op.drop_index(
        "ix_study_materials_uploaded_by",
        table_name="study_materials",
    )
    op.drop_index(
        "ix_study_materials_status",
        table_name="study_materials",
    )
    op.drop_index(
        "ix_study_materials_category",
        table_name="study_materials",
    )
    op.drop_index(
        "ix_study_materials_subject",
        table_name="study_materials",
    )

    op.drop_table("study_materials")