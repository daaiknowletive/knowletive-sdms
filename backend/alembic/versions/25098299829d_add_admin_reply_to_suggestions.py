"""add admin reply to suggestions

Revision ID: 25098299829d
Revises: a805ead4f163
Create Date: 2026-11-24 11:05:36.995081
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "25098299829d"
down_revision: Union[str, Sequence[str], None] = "a805ead4f163"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add Super Admin reply fields to suggestions."""

    op.add_column(
        "suggestions",
        sa.Column("admin_reply", sa.Text(), nullable=True),
    )

    op.add_column(
        "suggestions",
        sa.Column("replied_by_id", sa.UUID(), nullable=True),
    )

    op.add_column(
        "suggestions",
        sa.Column(
            "replied_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
    )

    op.create_index(
        "ix_suggestions_replied_by_id",
        "suggestions",
        ["replied_by_id"],
        unique=False,
    )

    op.create_foreign_key(
        "fk_suggestions_replied_by_id_users",
        "suggestions",
        "users",
        ["replied_by_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    """Remove Super Admin reply fields."""

    op.drop_constraint(
        "fk_suggestions_replied_by_id_users",
        "suggestions",
        type_="foreignkey",
    )

    op.drop_index(
        "ix_suggestions_replied_by_id",
        table_name="suggestions",
    )

    op.drop_column("suggestions", "replied_at")
    op.drop_column("suggestions", "replied_by_id")
    op.drop_column("suggestions", "admin_reply")
