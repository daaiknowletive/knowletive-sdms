import uuid

from sqlalchemy import (
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


class StudentHold(Base):
    """Tracks temporary internship breaks (On Hold) and batch transfers for students."""

    __tablename__ = "student_holds"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    previous_batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    target_batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # TEMPORARY_BREAK | BATCH_TRANSFER
    hold_type = Column(String(30), nullable=False)
    reason = Column(Text, nullable=False)
    remarks = Column(Text, nullable=True)

    hold_start_date = Column(Date, nullable=False)
    expected_return_date = Column(Date, nullable=True)
    actual_return_date = Column(Date, nullable=True)

    # ON_HOLD | REJOINED | TRANSFERRED
    status = Column(
        String(30),
        nullable=False,
        default="ON_HOLD",
        server_default="ON_HOLD",
        index=True,
    )

    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    resolved_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    resolution_remarks = Column(Text, nullable=True)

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

    student = relationship("Student", foreign_keys=[student_id])
    user = relationship("User", foreign_keys=[user_id])
    previous_batch = relationship("Batch", foreign_keys=[previous_batch_id])
    target_batch = relationship("Batch", foreign_keys=[target_batch_id])
    creator = relationship("User", foreign_keys=[created_by])
    resolver = relationship("User", foreign_keys=[resolved_by])
    history = relationship(
        "StudentHoldHistory",
        back_populates="hold",
        cascade="all, delete-orphan",
        order_by="StudentHoldHistory.performed_at.desc()",
    )

    __table_args__ = (
        Index(
            "uq_student_holds_active_per_student",
            "student_id",
            unique=True,
            postgresql_where=text("status = 'ON_HOLD'"),
        ),
        Index(
            "ix_student_holds_status_created",
            "status",
            "created_at",
        ),
    )


class StudentHoldHistory(Base):
    """Audit trail of all hold, return-date update, rejoin, and batch transfer events."""

    __tablename__ = "student_hold_history"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    hold_id = Column(
        UUID(as_uuid=True),
        ForeignKey("student_holds.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # PLACED_ON_HOLD | EXPECTED_RETURN_UPDATED | TARGET_BATCH_UPDATED | REJOINED_SAME_BATCH | TRANSFERRED_TO_BATCH
    action = Column(String(40), nullable=False)
    details = Column(Text, nullable=True)

    previous_batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="SET NULL"),
        nullable=True,
    )
    new_batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="SET NULL"),
        nullable=True,
    )
    performed_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    performed_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    hold = relationship("StudentHold", back_populates="history")
    performer = relationship("User", foreign_keys=[performed_by])
    previous_batch = relationship("Batch", foreign_keys=[previous_batch_id])
    new_batch = relationship("Batch", foreign_keys=[new_batch_id])
