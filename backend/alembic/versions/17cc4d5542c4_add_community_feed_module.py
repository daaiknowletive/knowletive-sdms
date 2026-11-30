
"""add community feed module

Revision ID: 17cc4d5542c4
Revises: 7aee3a3fa990
Create Date: 2026-11-21 14:05:54.469201
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '17cc4d5542c4'
down_revision: Union[str, Sequence[str], None] = '7aee3a3fa990'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""

    # 1. Community Posts
    op.create_table(
        'community_posts',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('author_id', sa.UUID(), nullable=False),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('category', sa.String(length=50), nullable=False),
        sa.Column('visibility', sa.String(length=20), nullable=False),
        sa.Column('status', sa.String(length=20), nullable=False),
        sa.Column('published_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False
        ),
        sa.Column(
            'updated_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False
        ),
        sa.CheckConstraint(
            "category IN ('JOB_OPPORTUNITIES', 'INTERNSHIPS', "
            "'CAREER_GUIDANCE', 'STUDY_MATERIALS', 'CERTIFICATIONS', "
            "'WORKSHOPS_EVENTS', 'TECHNICAL_UPDATES', "
            "'COLLEGE_ANNOUNCEMENTS', 'OTHER')",
            name='ck_community_post_category'
        ),
        sa.CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')",
            name='ck_community_post_status'
        ),
        sa.CheckConstraint(
            "visibility IN ('ALL', 'BATCHES')",
            name='ck_community_post_visibility'
        ),
        sa.ForeignKeyConstraint(
            ['author_id'],
            ['users.id'],
            ondelete='RESTRICT'
        ),
        sa.PrimaryKeyConstraint('id')
    )

    op.create_index(
        op.f('ix_community_posts_author_id'),
        'community_posts',
        ['author_id'],
        unique=False
    )

    op.create_index(
        'ix_community_posts_category_created',
        'community_posts',
        ['category', 'created_at'],
        unique=False
    )

    op.create_index(
        'ix_community_posts_status_published',
        'community_posts',
        ['status', 'published_at'],
        unique=False
    )

    # 2. Community Comments
    op.create_table(
        'community_comments',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('post_id', sa.UUID(), nullable=False),
        sa.Column('user_id', sa.UUID(), nullable=False),
        sa.Column('parent_comment_id', sa.UUID(), nullable=True),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('is_deleted', sa.Boolean(), nullable=False),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False
        ),
        sa.Column(
            'updated_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False
        ),
        sa.ForeignKeyConstraint(
            ['parent_comment_id'],
            ['community_comments.id'],
            ondelete='CASCADE'
        ),
        sa.ForeignKeyConstraint(
            ['post_id'],
            ['community_posts.id'],
            ondelete='CASCADE'
        ),
        sa.ForeignKeyConstraint(
            ['user_id'],
            ['users.id'],
            ondelete='RESTRICT'
        ),
        sa.PrimaryKeyConstraint('id')
    )

    op.create_index(
        op.f('ix_community_comments_parent_comment_id'),
        'community_comments',
        ['parent_comment_id'],
        unique=False
    )

    op.create_index(
        'ix_community_comments_post_created',
        'community_comments',
        ['post_id', 'created_at'],
        unique=False
    )

    op.create_index(
        op.f('ix_community_comments_user_id'),
        'community_comments',
        ['user_id'],
        unique=False
    )

    # 3. Community Post Attachments
    op.create_table(
        'community_post_attachments',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('post_id', sa.UUID(), nullable=False),
        sa.Column('uploaded_by', sa.UUID(), nullable=False),
        sa.Column('attachment_type', sa.String(length=20), nullable=False),
        sa.Column('original_filename', sa.String(length=255), nullable=False),
        sa.Column('stored_filename', sa.String(length=255), nullable=False),
        sa.Column('storage_path', sa.String(length=1000), nullable=False),
        sa.Column('content_type', sa.String(length=150), nullable=False),
        sa.Column('file_size', sa.Integer(), nullable=False),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False
        ),
        sa.CheckConstraint(
            "attachment_type IN ('IMAGE', 'FILE')",
            name='ck_community_attachment_type'
        ),
        sa.CheckConstraint(
            'file_size > 0',
            name='ck_community_attachment_size'
        ),
        sa.ForeignKeyConstraint(
            ['post_id'],
            ['community_posts.id'],
            ondelete='CASCADE'
        ),
        sa.ForeignKeyConstraint(
            ['uploaded_by'],
            ['users.id'],
            ondelete='RESTRICT'
        ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('stored_filename')
    )

    op.create_index(
        op.f('ix_community_post_attachments_post_id'),
        'community_post_attachments',
        ['post_id'],
        unique=False
    )

    # 4. Community Post Batches
    op.create_table(
        'community_post_batches',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('post_id', sa.UUID(), nullable=False),
        sa.Column('batch_id', sa.UUID(), nullable=False),
        sa.ForeignKeyConstraint(
            ['batch_id'],
            ['batches.id'],
            ondelete='RESTRICT'
        ),
        sa.ForeignKeyConstraint(
            ['post_id'],
            ['community_posts.id'],
            ondelete='CASCADE'
        ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint(
            'post_id',
            'batch_id',
            name='uq_community_post_batch'
        )
    )

    op.create_index(
        op.f('ix_community_post_batches_batch_id'),
        'community_post_batches',
        ['batch_id'],
        unique=False
    )

    op.create_index(
        op.f('ix_community_post_batches_post_id'),
        'community_post_batches',
        ['post_id'],
        unique=False
    )

    # 5. Community Post Likes
    op.create_table(
        'community_post_likes',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('post_id', sa.UUID(), nullable=False),
        sa.Column('user_id', sa.UUID(), nullable=False),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False
        ),
        sa.ForeignKeyConstraint(
            ['post_id'],
            ['community_posts.id'],
            ondelete='CASCADE'
        ),
        sa.ForeignKeyConstraint(
            ['user_id'],
            ['users.id'],
            ondelete='CASCADE'
        ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint(
            'post_id',
            'user_id',
            name='uq_community_post_like_user'
        )
    )

    op.create_index(
        op.f('ix_community_post_likes_post_id'),
        'community_post_likes',
        ['post_id'],
        unique=False
    )

    op.create_index(
        op.f('ix_community_post_likes_user_id'),
        'community_post_likes',
        ['user_id'],
        unique=False
    )

    # 6. Extend Existing Notifications
    # Nullable so existing announcement notifications remain unaffected.
    op.add_column(
        'notifications',
        sa.Column(
            'community_post_id',
            sa.UUID(),
            nullable=True
        )
    )

    op.create_foreign_key(
        'fk_notifications_community_post_id_community_posts',
        'notifications',
        'community_posts',
        ['community_post_id'],
        ['id'],
        ondelete='SET NULL'
    )

    op.create_index(
        'ix_notifications_community_post_id',
        'notifications',
        ['community_post_id'],
        unique=False
    )


def downgrade() -> None:
    """Downgrade schema."""

    # 1. Remove Community notification integration
    op.drop_index(
        'ix_notifications_community_post_id',
        table_name='notifications'
    )

    op.drop_constraint(
        'fk_notifications_community_post_id_community_posts',
        'notifications',
        type_='foreignkey'
    )

    op.drop_column(
        'notifications',
        'community_post_id'
    )

    # 2. Community Post Likes
    op.drop_index(
        op.f('ix_community_post_likes_user_id'),
        table_name='community_post_likes'
    )
    op.drop_index(
        op.f('ix_community_post_likes_post_id'),
        table_name='community_post_likes'
    )
    op.drop_table('community_post_likes')

    # 3. Community Post Batches
    op.drop_index(
        op.f('ix_community_post_batches_post_id'),
        table_name='community_post_batches'
    )
    op.drop_index(
        op.f('ix_community_post_batches_batch_id'),
        table_name='community_post_batches'
    )
    op.drop_table('community_post_batches')

    # 4. Community Post Attachments
    op.drop_index(
        op.f('ix_community_post_attachments_post_id'),
        table_name='community_post_attachments'
    )
    op.drop_table('community_post_attachments')

    # 5. Community Comments
    op.drop_index(
        op.f('ix_community_comments_user_id'),
        table_name='community_comments'
    )
    op.drop_index(
        'ix_community_comments_post_created',
        table_name='community_comments'
    )
    op.drop_index(
        op.f('ix_community_comments_parent_comment_id'),
        table_name='community_comments'
    )
    op.drop_table('community_comments')

    # 6. Community Posts
    op.drop_index(
        'ix_community_posts_status_published',
        table_name='community_posts'
    )
    op.drop_index(
        'ix_community_posts_category_created',
        table_name='community_posts'
    )
    op.drop_index(
        op.f('ix_community_posts_author_id'),
        table_name='community_posts'
    )
    op.drop_table('community_posts')
