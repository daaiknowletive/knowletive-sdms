
import uuid

from sqlalchemy import (
    CheckConstraint,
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


class StudentIssue(Base):
    __tablename__ = "student_issues"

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

    category = Column(String(80), nullable=False)
    subject = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)

    status = Column(
        String(30),
        nullable=False,
        default="OPEN",
        index=True,
    )

    priority = Column(
        String(20),
        nullable=False,
        default="NORMAL",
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

    student = relationship("Student")
    batch = relationship("Batch")

    messages = relationship(
        "StudentIssueMessage",
        back_populates="issue",
        cascade="all, delete-orphan",
        order_by="StudentIssueMessage.created_at",
    )

    __table_args__ = (
        CheckConstraint(
            "status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED')",
            name="ck_student_issue_status",
        ),
        CheckConstraint(
            "priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')",
            name="ck_student_issue_priority",
        ),
    )


class StudentIssueMessage(Base):
    __tablename__ = "student_issue_messages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    issue_id = Column(
        UUID(as_uuid=True),
        ForeignKey("student_issues.id", ondelete="CASCADE"),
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
        nullable=False,
        server_default=func.now(),
    )

    issue = relationship(
        "StudentIssue",
        back_populates="messages",
    )

    sender = relationship("User")
