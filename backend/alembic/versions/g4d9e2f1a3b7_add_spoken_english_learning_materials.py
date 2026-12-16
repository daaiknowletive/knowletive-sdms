"""Add spoken_english_learning_materials table idempotently.

Revision ID: g4d9e2f1a3b7
Revises: f3c8d1e2a9b4
Create Date: 2026-12-13 10:00:00.000000
"""

from alembic import op


revision = "g4d9e2f1a3b7"
down_revision = "f3c8d1e2a9b4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS spoken_english_learning_materials (
            id UUID PRIMARY KEY,
            batch_id UUID NULL REFERENCES batches(id) ON DELETE RESTRICT,
            uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
            title VARCHAR(255) NOT NULL,
            description TEXT NULL,
            file_type VARCHAR(20) NOT NULL,
            file_extension VARCHAR(20) NOT NULL,
            original_filename VARCHAR(255) NOT NULL,
            stored_filename VARCHAR(255) NOT NULL UNIQUE,
            storage_path VARCHAR(1000) NOT NULL,
            content_type VARCHAR(150) NULL,
            file_size INTEGER NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
            published_at TIMESTAMPTZ NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_spoken_english_learning_materials_batch_id "
        "ON spoken_english_learning_materials (batch_id)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_spoken_english_learning_materials_status "
        "ON spoken_english_learning_materials (status)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_spoken_english_learning_materials_status_created "
        "ON spoken_english_learning_materials (status, created_at)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_spoken_english_learning_materials_uploaded_by "
        "ON spoken_english_learning_materials (uploaded_by)"
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS spoken_english_learning_materials")
