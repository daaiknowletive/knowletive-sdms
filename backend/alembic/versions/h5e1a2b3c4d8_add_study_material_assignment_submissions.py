"""Add assignment fields on study_materials and assignment_submissions tables.

Revision ID: h5e1a2b3c4d8
Revises: g4d9e2f1a3b7
Create Date: 2026-12-14 11:20:00.000000
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "h5e1a2b3c4d8"
down_revision = "g4d9e2f1a3b7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Extend study_materials safely with nullable/default assignment settings
    op.add_column(
        "study_materials",
        sa.Column("issue_date", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "study_materials",
        sa.Column("submission_deadline", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "study_materials",
        sa.Column("max_marks", sa.Numeric(8, 2), nullable=True),
    )
    op.add_column(
        "study_materials",
        sa.Column("allowed_file_types", sa.Text(), nullable=True),
    )
    op.add_column(
        "study_materials",
        sa.Column("max_submission_file_size_mb", sa.Integer(), nullable=True),
    )
    op.add_column(
        "study_materials",
        sa.Column(
            "allow_late_submission",
            sa.Boolean(),
            nullable=False,
            server_default="false",
        ),
    )
    op.add_column(
        "study_materials",
        sa.Column(
            "allow_resubmission",
            sa.Boolean(),
            nullable=False,
            server_default="false",
        ),
    )
    op.create_index(
        "ix_study_materials_submission_deadline",
        "study_materials",
        ["submission_deadline"],
    )

    # 2. Create assignment_submissions table
    op.create_table(
        "assignment_submissions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "assignment_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("study_materials.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("students.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("attempt_number", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("submission_comments", sa.Text(), nullable=True),
        sa.Column(
            "submission_status",
            sa.String(length=30),
            nullable=False,
            server_default="SUBMITTED",
        ),
        sa.Column(
            "submitted_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "is_late",
            sa.Boolean(),
            nullable=False,
            server_default="false",
        ),
        sa.Column("marks_obtained", sa.Numeric(8, 2), nullable=True),
        sa.Column("faculty_feedback", sa.Text(), nullable=True),
        sa.Column(
            "is_evaluation_draft",
            sa.Boolean(),
            nullable=False,
            server_default="false",
        ),
        sa.Column("draft_marks_obtained", sa.Numeric(8, 2), nullable=True),
        sa.Column("draft_faculty_feedback", sa.Text(), nullable=True),
        sa.Column(
            "evaluated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=True,
        ),
        sa.Column("evaluated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "resubmission_requested",
            sa.Boolean(),
            nullable=False,
            server_default="false",
        ),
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
        sa.UniqueConstraint(
            "assignment_id",
            "student_id",
            "attempt_number",
            name="uq_assignment_submission_attempt",
        ),
        sa.CheckConstraint(
            "attempt_number > 0",
            name="ck_assignment_submission_attempt",
        ),
        sa.CheckConstraint(
            "submission_status IN ('SUBMITTED', 'UNDER_REVIEW', 'EVALUATED', 'RESUBMISSION_REQUIRED')",
            name="ck_assignment_submission_status",
        ),
    )
    op.create_index(
        "ix_assignment_submissions_assignment_id",
        "assignment_submissions",
        ["assignment_id"],
    )
    op.create_index(
        "ix_assignment_submissions_student_id",
        "assignment_submissions",
        ["student_id"],
    )
    op.create_index(
        "ix_assignment_submissions_submission_status",
        "assignment_submissions",
        ["submission_status"],
    )
    op.create_index(
        "ix_assignment_submissions_submitted_at",
        "assignment_submissions",
        ["submitted_at"],
    )
    op.create_index(
        "ix_assignment_submissions_assignment_student",
        "assignment_submissions",
        ["assignment_id", "student_id"],
    )

    # 3. Create assignment_submission_files table
    op.create_table(
        "assignment_submission_files",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "submission_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("assignment_submissions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("stored_filename", sa.String(length=255), nullable=False, unique=True),
        sa.Column("storage_path", sa.Text(), nullable=False),
        sa.Column("file_extension", sa.String(length=15), nullable=False),
        sa.Column("file_size", sa.Integer(), nullable=False),
        sa.Column("mime_type", sa.String(length=150), nullable=True),
        sa.Column(
            "uploaded_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index(
        "ix_assignment_submission_files_submission_id",
        "assignment_submission_files",
        ["submission_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_assignment_submission_files_submission_id",
        table_name="assignment_submission_files",
    )
    op.drop_table("assignment_submission_files")

    op.drop_index(
        "ix_assignment_submissions_assignment_student",
        table_name="assignment_submissions",
    )
    op.drop_index(
        "ix_assignment_submissions_submitted_at",
        table_name="assignment_submissions",
    )
    op.drop_index(
        "ix_assignment_submissions_submission_status",
        table_name="assignment_submissions",
    )
    op.drop_index(
        "ix_assignment_submissions_student_id",
        table_name="assignment_submissions",
    )
    op.drop_index(
        "ix_assignment_submissions_assignment_id",
        table_name="assignment_submissions",
    )
    op.drop_table("assignment_submissions")

    op.drop_index(
        "ix_study_materials_submission_deadline",
        table_name="study_materials",
    )
    op.drop_column("study_materials", "allow_resubmission")
    op.drop_column("study_materials", "allow_late_submission")
    op.drop_column("study_materials", "max_submission_file_size_mb")
    op.drop_column("study_materials", "allowed_file_types")
    op.drop_column("study_materials", "max_marks")
    op.drop_column("study_materials", "submission_deadline")
    op.drop_column("study_materials", "issue_date")
