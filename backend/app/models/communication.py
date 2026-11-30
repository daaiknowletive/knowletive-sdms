
import uuid

from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Text,
    UniqueConstraint,
    Index,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


class CommunicationConversation(Base):
    __tablename__ = "communication_conversations"

    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "batch_id",
            name="uq_communication_student_batch",
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="RESTRICT"),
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

    student = relationship("Student")
    batch = relationship("Batch")
    messages = relationship(
        "CommunicationMessage",
        back_populates="conversation",
        cascade="all, delete-orphan",
        order_by="CommunicationMessage.created_at",
    )
    participant_reads = relationship(
        "CommunicationParticipantRead",
        back_populates="conversation",
        cascade="all, delete-orphan",
    )


class CommunicationMessage(Base):
    __tablename__ = "communication_messages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id = Column(
        UUID(as_uuid=True),
        ForeignKey("communication_conversations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    sender_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    message = Column(Text, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    conversation = relationship(
        "CommunicationConversation",
        back_populates="messages",
    )
    sender = relationship("User")


class CommunicationParticipantRead(Base):
    __tablename__ = "communication_participant_reads"

    __table_args__ = (
        UniqueConstraint(
            "conversation_id",
            "user_id",
            name="uq_communication_participant_read",
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id = Column(
        UUID(as_uuid=True),
        ForeignKey("communication_conversations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    last_read_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    conversation = relationship(
        "CommunicationConversation",
        back_populates="participant_reads",
    )
    user = relationship("User")


Index(
    "ix_communication_messages_conversation_created",
    CommunicationMessage.conversation_id,
    CommunicationMessage.created_at,
)
