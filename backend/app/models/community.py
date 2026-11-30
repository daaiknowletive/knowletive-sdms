
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


class CommunityPostBatch(Base):
    """Batch visibility mapping for a community post."""

    __tablename__ = "community_post_batches"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    post_id = Column(
        UUID(as_uuid=True),
        ForeignKey("community_posts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    __table_args__ = (
        UniqueConstraint(
            "post_id",
            "batch_id",
            name="uq_community_post_batch",
        ),
    )


class CommunityPost(Base):
    """A career, learning, event or institutional post."""

    __tablename__ = "community_posts"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    author_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(50), nullable=False)
    visibility = Column(String(20), nullable=False, default="ALL")
    status = Column(String(20), nullable=False, default="DRAFT")

    published_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    # Relationships
    author = relationship("User")

    batches = relationship(
        "CommunityPostBatch",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    attachments = relationship(
        "CommunityPostAttachment",
        back_populates="post",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="CommunityPostAttachment.created_at",
    )

    comments = relationship(
        "CommunityComment",
        back_populates="post",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    likes = relationship(
        "CommunityPostLike",
        back_populates="post",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    __table_args__ = (
        CheckConstraint(
            "category IN ("
            "'JOB_OPPORTUNITIES', "
            "'INTERNSHIPS', "
            "'CAREER_GUIDANCE', "
            "'STUDY_MATERIALS', "
            "'CERTIFICATIONS', "
            "'WORKSHOPS_EVENTS', "
            "'TECHNICAL_UPDATES', "
            "'COLLEGE_ANNOUNCEMENTS', "
            "'OTHER'"
            ")",
            name="ck_community_post_category",
        ),
        CheckConstraint(
            "visibility IN ('ALL', 'BATCHES')",
            name="ck_community_post_visibility",
        ),
        CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')",
            name="ck_community_post_status",
        ),
        Index(
            "ix_community_posts_status_published",
            "status",
            "published_at",
        ),
        Index(
            "ix_community_posts_category_created",
            "category",
            "created_at",
        ),
    )


class CommunityPostAttachment(Base):
    """Image or document attached to a community post."""

    __tablename__ = "community_post_attachments"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    post_id = Column(
        UUID(as_uuid=True),
        ForeignKey("community_posts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    uploaded_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )

    attachment_type = Column(String(20), nullable=False)
    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False, unique=True)
    storage_path = Column(String(1000), nullable=False)
    content_type = Column(String(150), nullable=False)
    file_size = Column(Integer, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    # Relationships
    post = relationship(
        "CommunityPost",
        back_populates="attachments",
    )

    uploader = relationship("User")

    __table_args__ = (
        CheckConstraint(
            "attachment_type IN ('IMAGE', 'FILE')",
            name="ck_community_attachment_type",
        ),
        CheckConstraint(
            "file_size > 0",
            name="ck_community_attachment_size",
        ),
    )


class CommunityComment(Base):
    """A comment or reply on a community post."""

    __tablename__ = "community_comments"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    # No standalone index here.
    # The composite post_id + created_at index is used instead.
    post_id = Column(
        UUID(as_uuid=True),
        ForeignKey("community_posts.id", ondelete="CASCADE"),
        nullable=False,
    )

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    parent_comment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("community_comments.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )

    content = Column(Text, nullable=False)
    is_deleted = Column(Boolean, nullable=False, default=False)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    # Relationships
    post = relationship(
        "CommunityPost",
        back_populates="comments",
    )

    user = relationship("User")

    parent = relationship(
        "CommunityComment",
        remote_side="CommunityComment.id",
        back_populates="replies",
    )

    replies = relationship(
        "CommunityComment",
        back_populates="parent",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="CommunityComment.created_at",
    )

    __table_args__ = (
        Index(
            "ix_community_comments_post_created",
            "post_id",
            "created_at",
        ),
    )


class CommunityPostLike(Base):
    """One like per user per community post."""

    __tablename__ = "community_post_likes"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    post_id = Column(
        UUID(as_uuid=True),
        ForeignKey("community_posts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    # Relationships
    post = relationship(
        "CommunityPost",
        back_populates="likes",
    )

    user = relationship("User")

    __table_args__ = (
        UniqueConstraint(
            "post_id",
            "user_id",
            name="uq_community_post_like_user",
        ),
    )
