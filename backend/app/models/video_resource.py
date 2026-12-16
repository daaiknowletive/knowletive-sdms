import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    String,
    Table,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


video_resource_batches = Table(
    "video_resource_batches",
    Base.metadata,
    Column(
        "video_resource_id",
        UUID(as_uuid=True),
        ForeignKey("video_resources.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "batch_id",
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)

video_resource_students = Table(
    "video_resource_students",
    Base.metadata,
    Column(
        "video_resource_id",
        UUID(as_uuid=True),
        ForeignKey("video_resources.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "student_id",
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


class VideoResource(Base):
    """Faculty/Super Admin curated video resource shared with students."""

    __tablename__ = "video_resources"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)

    video_url = Column(Text, nullable=False)
    embed_url = Column(Text, nullable=True)
    thumbnail_url = Column(Text, nullable=True)

    platform = Column(
        String(30),
        nullable=False,
        default="OTHER",
        index=True,
    )
    category = Column(
        String(80),
        nullable=False,
        default="General",
        index=True,
    )
    target_scope = Column(
        String(20),
        nullable=False,
        default="ALL",
        index=True,
    )
    status = Column(
        String(20),
        nullable=False,
        default="PUBLISHED",
        index=True,
    )

    posted_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    published_at = Column(DateTime(timezone=True), nullable=True, index=True)

    is_deleted = Column(
        Boolean,
        nullable=False,
        server_default="false",
        default=False,
        index=True,
    )
    deleted_at = Column(DateTime(timezone=True), nullable=True)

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

    __table_args__ = (
        CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED')",
            name="ck_video_resources_status",
        ),
        CheckConstraint(
            "target_scope IN ('ALL', 'BATCH', 'STUDENT')",
            name="ck_video_resources_target_scope",
        ),
        CheckConstraint(
            "platform IN ('YOUTUBE', 'YOUTUBE_SHORTS', 'GOOGLE_DRIVE', 'VIMEO', 'OTHER')",
            name="ck_video_resources_platform",
        ),
        Index(
            "ix_video_resources_feed_lookup",
            "status",
            "is_deleted",
            "published_at",
        ),
        Index(
            "ix_video_resources_category_status",
            "category",
            "status",
            "is_deleted",
        ),
    )

    author = relationship("User", foreign_keys=[posted_by])
    batches = relationship("Batch", secondary=video_resource_batches)
    students = relationship("Student", secondary=video_resource_students)
