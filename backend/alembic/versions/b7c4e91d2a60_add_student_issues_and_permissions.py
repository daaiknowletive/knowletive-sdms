
"""add student issues and permissions

Revision ID: b7c4e91d2a60
Revises: 5021ba505cfb
"""

import uuid

from alembic import op
import sqlalchemy as sa


revision = "b7c4e91d2a60"
down_revision = "5021ba505cfb"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Student issues
    op.create_table(
        "student_issues",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("student_id", sa.UUID(), nullable=False),
        sa.Column("batch_id", sa.UUID(), nullable=False),
        sa.Column("category", sa.String(length=80), nullable=False),
        sa.Column("subject", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=30), nullable=False),
        sa.Column("priority", sa.String(length=20), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED')",
            name="ck_student_issue_status",
        ),
        sa.CheckConstraint(
            "priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')",
            name="ck_student_issue_priority",
        ),
        sa.ForeignKeyConstraint(
            ["student_id"], ["students.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["batch_id"], ["batches.id"], ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index(
        "ix_student_issues_student_id",
        "student_issues",
        ["student_id"],
    )
    op.create_index(
        "ix_student_issues_batch_id",
        "student_issues",
        ["batch_id"],
    )
    op.create_index(
        "ix_student_issues_status",
        "student_issues",
        ["status"],
    )

    # Issue conversation messages
    op.create_table(
        "student_issue_messages",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("issue_id", sa.UUID(), nullable=False),
        sa.Column("sender_id", sa.UUID(), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["issue_id"],
            ["student_issues.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["sender_id"],
            ["users.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index(
        "ix_student_issue_messages_issue_id",
        "student_issue_messages",
        ["issue_id"],
    )
    op.create_index(
        "ix_student_issue_messages_sender_id",
        "student_issue_messages",
        ["sender_id"],
    )

    # Add missing permission records without replacing existing ones.
    bind = op.get_bind()

    permissions = sa.table(
        "permissions",
        sa.column("id", sa.UUID()),
        sa.column("code", sa.String()),
        sa.column("name", sa.String()),
        sa.column("module", sa.String()),
        sa.column("description", sa.String()),
    )

    role_table = sa.table(
        "roles",
        sa.column("id", sa.UUID()),
        sa.column("code", sa.String()),
    )

    role_permissions = sa.table(
        "role_permissions",
        sa.column("role_id", sa.UUID()),
        sa.column("permission_id", sa.UUID()),
    )

    permission_data = [
        (
            "issues.view",
            "View Student Issues",
            "Student Issues",
            "View student issues and their conversation history.",
        ),
        (
            "issues.create",
            "Create Student Issues",
            "Student Issues",
            "Submit student issues.",
        ),
        (
            "issues.respond",
            "Respond to Student Issues",
            "Student Issues",
            "Respond to issues and update their status.",
        ),
    ]

    permission_ids = {}

    for code, name, module, description in permission_data:
        existing = bind.execute(
            sa.select(permissions.c.id).where(
                permissions.c.code == code
            )
        ).scalar_one_or_none()

        if existing is None:
            permission_id = uuid.uuid4()
            bind.execute(
                permissions.insert().values(
                    id=permission_id,
                    code=code,
                    name=name,
                    module=module,
                    description=description,
                )
            )
        else:
            permission_id = existing

        permission_ids[code] = permission_id

    # Add only the required associations.
    role_permission_map = {
        "SUPER_ADMIN": [
            "issues.view",
            "issues.create",
            "issues.respond",
        ],
        "ADMIN": [
            "issues.view",
            "issues.respond",
        ],
        "FACULTY": [
            "issues.view",
            "issues.respond",
        ],
        "STUDENT": [
            "issues.view",
            "issues.create",
            "issues.respond",
        ],
    }

    for role_code, permission_codes in role_permission_map.items():
        role_id = bind.execute(
            sa.select(role_table.c.id).where(
                role_table.c.code == role_code
            )
        ).scalar_one_or_none()

        if role_id is None:
            raise RuntimeError(
                f"Required system role not found: {role_code}"
            )

        for permission_code in permission_codes:
            permission_id = permission_ids[permission_code]

            existing_association = bind.execute(
                sa.select(role_permissions.c.role_id).where(
                    role_permissions.c.role_id == role_id,
                    role_permissions.c.permission_id == permission_id,
                )
            ).first()

            if existing_association is None:
                bind.execute(
                    role_permissions.insert().values(
                        role_id=role_id,
                        permission_id=permission_id,
                    )
                )


def downgrade() -> None:
    # Remove issue data structures.
    op.drop_index(
        "ix_student_issue_messages_sender_id",
        table_name="student_issue_messages",
    )
    op.drop_index(
        "ix_student_issue_messages_issue_id",
        table_name="student_issue_messages",
    )
    op.drop_table("student_issue_messages")

    op.drop_index(
        "ix_student_issues_status",
        table_name="student_issues",
    )
    op.drop_index(
        "ix_student_issues_batch_id",
        table_name="student_issues",
    )
    op.drop_index(
        "ix_student_issues_student_id",
        table_name="student_issues",
    )
    op.drop_table("student_issues")

    # Keep permission records and role associations during downgrade
    # to avoid deleting pre-existing permission data.
