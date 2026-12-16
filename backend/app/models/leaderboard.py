import uuid

from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


class StudentLeaderboardSnapshot(Base):
    """Persisted ranking snapshot per student and scope for historical rank movement."""

    __tablename__ = "student_leaderboard_snapshots"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    scope_type = Column(String(20), nullable=False, index=True)
    scope_id = Column(UUID(as_uuid=True), nullable=False, index=True)

    student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    current_rank = Column(Integer, nullable=False)
    previous_rank = Column(Integer, nullable=True)

    overall_score = Column(Numeric(6, 2), nullable=False)
    attendance_percent = Column(Numeric(6, 2), nullable=True)
    assignment_percent = Column(Numeric(6, 2), nullable=True)
    assessment_percent = Column(Numeric(6, 2), nullable=True)
    project_percent = Column(Numeric(6, 2), nullable=True)

    total_students = Column(Integer, nullable=False, default=0)

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    student = relationship("Student")

    __table_args__ = (
        UniqueConstraint(
            "scope_type",
            "scope_id",
            "student_id",
            name="uq_leaderboard_snapshot_scope_student",
        ),
        CheckConstraint(
            "scope_type IN ('BATCH', 'INSTITUTE')",
            name="ck_leaderboard_scope_type",
        ),
        CheckConstraint(
            "current_rank > 0",
            name="ck_leaderboard_current_rank_positive",
        ),
        Index(
            "ix_leaderboard_scope_rank",
            "scope_type",
            "scope_id",
            "current_rank",
        ),
    )
