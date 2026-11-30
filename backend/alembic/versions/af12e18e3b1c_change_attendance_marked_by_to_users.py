
"""change attendance marked_by to users

Revision ID: af12e18e3b1c
Revises: 9972a09dc49c
"""

from alembic import op
import sqlalchemy as sa


revision = "af12e18e3b1c"
down_revision = "9972a09dc49c"
branch_labels = None
depends_on = None


def upgrade() -> None:
    connection = op.get_bind()

    # Check whether every existing faculty reference can be mapped
    # to a valid User ID.
    invalid_count = connection.execute(
        sa.text("""
            SELECT COUNT(*)
            FROM attendance_sessions AS a
            LEFT JOIN faculty AS f ON a.marked_by = f.id
            LEFT JOIN users AS u ON f.user_id = u.id
            WHERE f.id IS NULL OR u.id IS NULL
        """)
    ).scalar_one()

    if invalid_count:
        raise RuntimeError(
            f"Cannot migrate attendance: {invalid_count} "
            "session(s) have no valid Faculty-to-User mapping."
        )

    # Find the existing foreign key on marked_by.
    inspector = sa.inspect(connection)

    foreign_keys = inspector.get_foreign_keys(
        "attendance_sessions"
    )

    old_fk = next(
        (
            fk for fk in foreign_keys
            if fk["constrained_columns"] == ["marked_by"]
        ),
        None,
    )

    if old_fk is None:
        raise RuntimeError(
            "Existing attendance marked_by foreign key was not found."
        )

    # Remove the old Faculty foreign key.
    op.drop_constraint(
        old_fk["name"],
        "attendance_sessions",
        type_="foreignkey",
    )

    # Convert existing Faculty IDs into corresponding User IDs.
    connection.execute(
        sa.text("""
            UPDATE attendance_sessions AS a
            SET marked_by = f.user_id
            FROM faculty AS f
            WHERE a.marked_by = f.id
        """)
    )

    # Add the new User foreign key.
    op.create_foreign_key(
        "fk_attendance_sessions_marked_by_users",
        "attendance_sessions",
        "users",
        ["marked_by"],
        ["id"],
        ondelete="RESTRICT",
    )


def downgrade() -> None:
    connection = op.get_bind()

    # Ensure every User reference can be mapped back to a Faculty.
    invalid_count = connection.execute(
        sa.text("""
            SELECT COUNT(*)
            FROM attendance_sessions AS a
            LEFT JOIN faculty AS f ON a.marked_by = f.user_id
            WHERE f.id IS NULL
        """)
    ).scalar_one()

    if invalid_count:
        raise RuntimeError(
            f"Cannot downgrade attendance: {invalid_count} "
            "session(s) have no corresponding Faculty profile."
        )

    # Remove the User foreign key.
    op.drop_constraint(
        "fk_attendance_sessions_marked_by_users",
        "attendance_sessions",
        type_="foreignkey",
    )

    # Convert User IDs back into Faculty IDs.
    connection.execute(
        sa.text("""
            UPDATE attendance_sessions AS a
            SET marked_by = f.id
            FROM faculty AS f
            WHERE a.marked_by = f.user_id
        """)
    )

    # Restore the original Faculty foreign key.
    op.create_foreign_key(
        "fk_attendance_sessions_marked_by_faculty",
        "attendance_sessions",
        "faculty",
        ["marked_by"],
        ["id"],
        ondelete="RESTRICT",
    )
