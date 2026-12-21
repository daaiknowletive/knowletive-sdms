import uuid

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


class LiveClassMeeting(Base):
    """Stores faculty-managed Google Meet live class links displayed to students."""

    __tablename__ = "live_class_meetings"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )

    title = Column(String(200), nullable=True)
    description = Column(Text, nullable=True)
    meeting_url = Column(Text, nullable=False)
    scheduled_at = Column(DateTime(timezone=True), nullable=True)

    is_active = Column(
        Boolean,
        nullable=False,
        default=True,
        server_default="true",
        index=True,
    )

    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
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

    batch = relationship("Batch", foreign_keys=[batch_id], lazy="joined")
    creator = relationship("User", foreign_keys=[created_by], lazy="joined")

    __table_args__ = (
        Index(
            "ix_live_class_meetings_active_updated",
            "is_active",
            "updated_at",
        ),
        Index(
            "ix_live_class_meetings_batch_active_updated",
            "batch_id",
            "is_active",
            "updated_at",
        ),
    )
