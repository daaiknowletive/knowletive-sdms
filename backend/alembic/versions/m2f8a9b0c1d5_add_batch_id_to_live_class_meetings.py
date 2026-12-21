"""Add batch_id foreign key to live_class_meetings for batch-wise Admin control.

Revision ID: m2f8a9b0c1d5
Revises: m1e7f8a9b0c4
Create Date: 2026-12-21 15:48:00.000000
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "m2f8a9b0c1d5"
down_revision = "m1e7f8a9b0c4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "live_class_meetings",
        sa.Column(
            "batch_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("batches.id", ondelete="CASCADE"),
            nullable=True,
        ),
    )
    op.create_index(
        "ix_live_class_meetings_batch_id",
        "live_class_meetings",
        ["batch_id"],
    )
    op.create_index(
        "ix_live_class_meetings_batch_active_updated",
        "live_class_meetings",
        ["batch_id", "is_active", "updated_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_live_class_meetings_batch_active_updated",
        table_name="live_class_meetings",
    )
    op.drop_index(
        "ix_live_class_meetings_batch_id",
        table_name="live_class_meetings",
    )
    op.drop_column("live_class_meetings", "batch_id")
