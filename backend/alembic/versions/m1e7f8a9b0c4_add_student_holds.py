"""Add student_holds, student_hold_history tables and ON_HOLD attendance status.

Revision ID: m1e7f8a9b0c4
Revises: m0d6e7f8a9b3
Create Date: 2026-12-21 15:05:00.000000
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "m1e7f8a9b0c4"
down_revision = "m0d6e7f8a9b3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint(
        "ck_attendance_status_valid",
        "attendance_records",
        type_="check",
    )
    op.create_check_constraint(
        "ck_attendance_status_valid",
        "attendance_records",
        "status IN ('PRESENT', 'ABSENT', 'LATE', 'HALF_DAY', 'ON_HOLD')",
    )

    op.create_table(
        "student_holds",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("students.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "previous_batch_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("batches.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "target_batch_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("batches.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("hold_type", sa.String(length=30), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("remarks", sa.Text(), nullable=True),
        sa.Column("hold_start_date", sa.Date(), nullable=False),
        sa.Column("expected_return_date", sa.Date(), nullable=True),
        sa.Column("actual_return_date", sa.Date(), nullable=True),
        sa.Column(
            "status",
            sa.String(length=30),
            nullable=False,
            server_default="ON_HOLD",
        ),
        sa.Column(
            "created_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "resolved_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resolution_remarks", sa.Text(), nullable=True),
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

    op.create_index("ix_student_holds_student_id", "student_holds", ["student_id"])
    op.create_index("ix_student_holds_user_id", "student_holds", ["user_id"])
    op.create_index("ix_student_holds_previous_batch_id", "student_holds", ["previous_batch_id"])
    op.create_index("ix_student_holds_target_batch_id", "student_holds", ["target_batch_id"])
    op.create_index("ix_student_holds_status", "student_holds", ["status"])
    op.create_index("ix_student_holds_status_created", "student_holds", ["status", "created_at"])
    op.create_index(
        "uq_student_holds_active_per_student",
        "student_holds",
        ["student_id"],
        unique=True,
        postgresql_where=sa.text("status = 'ON_HOLD'"),
    )

    op.create_table(
        "student_hold_history",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "hold_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("student_holds.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("students.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("action", sa.String(length=40), nullable=False),
        sa.Column("details", sa.Text(), nullable=True),
        sa.Column(
            "previous_batch_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("batches.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "new_batch_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("batches.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "performed_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "performed_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_student_hold_history_hold_id", "student_hold_history", ["hold_id"])
    op.create_index("ix_student_hold_history_student_id", "student_hold_history", ["student_id"])


def downgrade() -> None:
    op.drop_index("ix_student_hold_history_student_id", table_name="student_hold_history")
    op.drop_index("ix_student_hold_history_hold_id", table_name="student_hold_history")
    op.drop_table("student_hold_history")

    op.drop_index("uq_student_holds_active_per_student", table_name="student_holds")
    op.drop_index("ix_student_holds_status_created", table_name="student_holds")
    op.drop_index("ix_student_holds_status", table_name="student_holds")
    op.drop_index("ix_student_holds_target_batch_id", table_name="student_holds")
    op.drop_index("ix_student_holds_previous_batch_id", table_name="student_holds")
    op.drop_index("ix_student_holds_user_id", table_name="student_holds")
    op.drop_index("ix_student_holds_student_id", table_name="student_holds")
    op.drop_table("student_holds")

    op.drop_constraint(
        "ck_attendance_status_valid",
        "attendance_records",
        type_="check",
    )
    op.create_check_constraint(
        "ck_attendance_status_valid",
        "attendance_records",
        "status IN ('PRESENT', 'ABSENT', 'LATE', 'HALF_DAY')",
    )
