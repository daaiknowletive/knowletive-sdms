"""Add student_leaderboard_snapshots table for historical rank tracking.

Revision ID: j7a3b4c5d6e0
Revises: i6f2b3c4d5e9
Create Date: 2026-12-14 18:35:00.000000
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "j7a3b4c5d6e0"
down_revision = "i6f2b3c4d5e9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "student_leaderboard_snapshots",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("scope_type", sa.String(length=20), nullable=False),
        sa.Column("scope_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("students.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("current_rank", sa.Integer(), nullable=False),
        sa.Column("previous_rank", sa.Integer(), nullable=True),
        sa.Column("overall_score", sa.Numeric(6, 2), nullable=False),
        sa.Column("attendance_percent", sa.Numeric(6, 2), nullable=True),
        sa.Column("assignment_percent", sa.Numeric(6, 2), nullable=True),
        sa.Column("assessment_percent", sa.Numeric(6, 2), nullable=True),
        sa.Column("project_percent", sa.Numeric(6, 2), nullable=True),
        sa.Column("total_students", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint(
            "scope_type",
            "scope_id",
            "student_id",
            name="uq_leaderboard_snapshot_scope_student",
        ),
        sa.CheckConstraint(
            "scope_type IN ('BATCH', 'INSTITUTE')",
            name="ck_leaderboard_scope_type",
        ),
        sa.CheckConstraint(
            "current_rank > 0",
            name="ck_leaderboard_current_rank_positive",
        ),
    )
    op.create_index(
        "ix_student_leaderboard_snapshots_scope_type",
        "student_leaderboard_snapshots",
        ["scope_type"],
    )
    op.create_index(
        "ix_student_leaderboard_snapshots_scope_id",
        "student_leaderboard_snapshots",
        ["scope_id"],
    )
    op.create_index(
        "ix_student_leaderboard_snapshots_student_id",
        "student_leaderboard_snapshots",
        ["student_id"],
    )
    op.create_index(
        "ix_leaderboard_scope_rank",
        "student_leaderboard_snapshots",
        ["scope_type", "scope_id", "current_rank"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_leaderboard_scope_rank",
        table_name="student_leaderboard_snapshots",
    )
    op.drop_index(
        "ix_student_leaderboard_snapshots_student_id",
        table_name="student_leaderboard_snapshots",
    )
    op.drop_index(
        "ix_student_leaderboard_snapshots_scope_id",
        table_name="student_leaderboard_snapshots",
    )
    op.drop_index(
        "ix_student_leaderboard_snapshots_scope_type",
        table_name="student_leaderboard_snapshots",
    )
    op.drop_table("student_leaderboard_snapshots")
