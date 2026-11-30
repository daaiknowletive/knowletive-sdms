
import uuid

from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


class Suggestion(Base):
    __tablename__ = "suggestions"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    submitted_by_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    category = Column(
        String(80),
        nullable=False,
        index=True,
    )

    subject = Column(
        String(255),
        nullable=False,
    )

    description = Column(
        Text,
        nullable=False,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )

    # Super Admin reply
    admin_reply = Column(
        Text,
        nullable=True,
    )

    replied_by_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    replied_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    # Relationships
    submitted_by = relationship(
        "User",
        foreign_keys=[submitted_by_id],
    )

    replied_by = relationship(
        "User",
        foreign_keys=[replied_by_id],
    )
