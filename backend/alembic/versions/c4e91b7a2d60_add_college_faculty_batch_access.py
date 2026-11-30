"""add college faculty batch access

Revision ID: c4e91b7a2d60
Revises: 25098299829d
Create Date: 2026-11-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "c4e91b7a2d60"
down_revision: Union[str, Sequence[str], None] = "25098299829d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create batch-level read-only access for College Faculty."""

    op.create_table(
        "college_faculty_batch_access",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("batch_id", sa.UUID(), nullable=False),
        sa.Column("granted_by", sa.UUID(), nullable=False),
        sa.Column(
            "granted_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "is_active",
            sa.Boolean(),
            server_default=sa.true(),
            nullable=False,
        ),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_college_faculty_batch_access_user_id_users",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["batch_id"],
            ["batches.id"],
            name="fk_college_faculty_batch_access_batch_id_batches",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["granted_by"],
            ["users.id"],
            name="fk_college_faculty_batch_access_granted_by_users",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "user_id",
            "batch_id",
            name="uq_college_faculty_batch_access",
        ),
    )

    op.create_index(
        "ix_college_faculty_batch_access_user_id",
        "college_faculty_batch_access",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        "ix_college_faculty_batch_access_batch_id",
        "college_faculty_batch_access",
        ["batch_id"],
        unique=False,
    )


def downgrade() -> None:
    """Drop College Faculty batch-level access."""

    op.drop_index(
        "ix_college_faculty_batch_access_batch_id",
        table_name="college_faculty_batch_access",
    )
    op.drop_index(
        "ix_college_faculty_batch_access_user_id",
        table_name="college_faculty_batch_access",
    )
    op.drop_table("college_faculty_batch_access")
