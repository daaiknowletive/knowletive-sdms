
"""add faculty student communication

Revision ID: c91d6e4a2f10
Revises: b7c4e91d2a60
"""

import uuid

from alembic import op
import sqlalchemy as sa


revision = "c91d6e4a2f10"
down_revision = "b7c4e91d2a60"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "communication_conversations",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("student_id", sa.UUID(), nullable=False),
        sa.Column("batch_id", sa.UUID(), nullable=False),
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
        sa.ForeignKeyConstraint(
            ["student_id"], ["students.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["batch_id"], ["batches.id"], ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "student_id",
            "batch_id",
            name="uq_communication_student_batch",
        ),
    )

    op.create_index(
        "ix_communication_conversations_student_id",
        "communication_conversations",
        ["student_id"],
    )
    op.create_index(
        "ix_communication_conversations_batch_id",
        "communication_conversations",
        ["batch_id"],
    )

    op.create_table(
        "communication_messages",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("conversation_id", sa.UUID(), nullable=False),
        sa.Column("sender_id", sa.UUID(), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["communication_conversations.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["sender_id"], ["users.id"], ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index(
        "ix_communication_messages_conversation_id",
        "communication_messages",
        ["conversation_id"],
    )
    op.create_index(
        "ix_communication_messages_sender_id",
        "communication_messages",
        ["sender_id"],
    )
    op.create_index(
        "ix_communication_messages_conversation_created",
        "communication_messages",
        ["conversation_id", "created_at"],
    )

    op.create_table(
        "communication_participant_reads",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("conversation_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("last_read_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["conversation_id"],
            ["communication_conversations.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "conversation_id",
            "user_id",
            name="uq_communication_participant_read",
        ),
    )

    op.create_index(
        "ix_communication_participant_reads_conversation_id",
        "communication_participant_reads",
        ["conversation_id"],
    )
    op.create_index(
        "ix_communication_participant_reads_user_id",
        "communication_participant_reads",
        ["user_id"],
    )

    bind = op.get_bind()

    permissions = sa.table(
        "permissions",
        sa.column("id", sa.UUID()),
        sa.column("code", sa.String()),
        sa.column("name", sa.String()),
        sa.column("module", sa.String()),
        sa.column("description", sa.String()),
    )

    roles = sa.table(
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
            "communication.view",
            "View Communication",
            "Communication",
            "View shared student and faculty conversations.",
        ),
        (
            "communication.send",
            "Send Communication Messages",
            "Communication",
            "Send messages in authorized batch conversations.",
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

    role_permission_map = {
        "SUPER_ADMIN": [
            "communication.view",
            "communication.send",
        ],
        "ADMIN": [
            "communication.view",
        ],
        "FACULTY": [
            "communication.view",
            "communication.send",
        ],
        "STUDENT": [
            "communication.view",
            "communication.send",
        ],
    }

    for role_code, codes in role_permission_map.items():
        role_id = bind.execute(
            sa.select(roles.c.id).where(roles.c.code == role_code)
        ).scalar_one_or_none()

        if role_id is None:
            raise RuntimeError(
                f"Required system role not found: {role_code}"
            )

        for code in codes:
            permission_id = permission_ids[code]

            existing = bind.execute(
                sa.select(role_permissions.c.role_id).where(
                    role_permissions.c.role_id == role_id,
                    role_permissions.c.permission_id == permission_id,
                )
            ).first()

            if existing is None:
                bind.execute(
                    role_permissions.insert().values(
                        role_id=role_id,
                        permission_id=permission_id,
                    )
                )


def downgrade() -> None:
    op.drop_index(
        "ix_communication_participant_reads_user_id",
        table_name="communication_participant_reads",
    )
    op.drop_index(
        "ix_communication_participant_reads_conversation_id",
        table_name="communication_participant_reads",
    )
    op.drop_table("communication_participant_reads")

    op.drop_index(
        "ix_communication_messages_conversation_created",
        table_name="communication_messages",
    )
    op.drop_index(
        "ix_communication_messages_sender_id",
        table_name="communication_messages",
    )
    op.drop_index(
        "ix_communication_messages_conversation_id",
        table_name="communication_messages",
    )
    op.drop_table("communication_messages")

    op.drop_index(
        "ix_communication_conversations_batch_id",
        table_name="communication_conversations",
    )
    op.drop_index(
        "ix_communication_conversations_student_id",
        table_name="communication_conversations",
    )
    op.drop_table("communication_conversations")

    # Keep permission records and role associations to avoid
    # deleting permission data that may already exist elsewhere.
