
import uuid

from sqlalchemy import (
    Column,
    String,
    Table,
    Text,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


announcement_target_students = Table(
    "announcement_target_students",
    Base.metadata,
    Column(
        "announcement_id",
        UUID(as_uuid=True),
        ForeignKey("announcements.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "student_id",
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


class Announcement(Base):
    __tablename__ = "announcements"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)

    # ALL, FACULTY, STUDENTS, BATCH, COURSE, SELECTED_STUDENTS
    audience = Column(String(30), nullable=False, default="ALL")

    category = Column(String(60), nullable=True, default="GENERAL")
    priority = Column(
        String(20),
        nullable=False,
        default="NORMAL",
        server_default="NORMAL",
    )

    target_batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    target_course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("courses.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # DRAFT, PUBLISHED, ARCHIVED
    status = Column(String(20), nullable=False, default="DRAFT")

    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    published_at = Column(DateTime(timezone=True), nullable=True)

    creator = relationship("User")
    target_batch = relationship("Batch")
    target_course = relationship("Course")
    target_students = relationship(
        "Student",
        secondary=announcement_target_students,
        lazy="selectin",
    )

    notifications = relationship(
        "Notification",
        back_populates="announcement",
    )

    @property
    def target_student_ids(self) -> list[uuid.UUID]:
        return [student.id for student in (self.target_students or [])]


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )

    module_slug = Column(String(50), nullable=True, index=True)
    notification_type = Column(String(50), nullable=True)
    reference_id = Column(UUID(as_uuid=True), nullable=True)
    reference_type = Column(String(50), nullable=True)

    # Existing announcement notification support
    announcement_id = Column(
        UUID(as_uuid=True),
        ForeignKey("announcements.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )

    # New Community Feed notification support
    community_post_id = Column(
        UUID(as_uuid=True),
        ForeignKey("community_posts.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)

    is_read = Column(Boolean, nullable=False, default=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    read_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User")

    announcement = relationship(
        "Announcement",
        back_populates="notifications",
    )

    community_post = relationship("CommunityPost")


Index(
    "ix_notifications_user_read_created",
    Notification.user_id,
    Notification.is_read,
    Notification.created_at,
)

Index(
    "ix_notifications_student_module_read",
    Notification.student_id,
    Notification.module_slug,
    Notification.is_read,
)

Index(
    "ix_notifications_is_read",
    Notification.is_read,
)

Index(
    "ix_notifications_created_at",
    Notification.created_at,
)

Index(
    "uq_notifications_student_event",
    Notification.user_id,
    Notification.module_slug,
    Notification.notification_type,
    Notification.reference_type,
    Notification.reference_id,
    unique=True,
    postgresql_where=text(
        "module_slug IS NOT NULL AND reference_id IS NOT NULL"
    ),
)
