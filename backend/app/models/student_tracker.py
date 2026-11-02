
import uuid
from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from app.db.base import Base


class TrackerStatus(StrEnum):
    DRAFT = "DRAFT"
    SUBMITTED = "SUBMITTED"
    REVIEWED = "REVIEWED"


class TrackerTaskStatus(StrEnum):
    COMPLETED = "COMPLETED"
    PENDING = "PENDING"


class StudentDailyTracker(Base):
    __tablename__ = "student_daily_trackers"

    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "tracking_date",
            name="uq_student_tracker_date",
        ),
        CheckConstraint(
            "learning_hours >= 0 AND learning_hours <= 24",
            name="ck_tracker_learning_hours",
        ),
        CheckConstraint(
            "status IN ('DRAFT', 'SUBMITTED', 'REVIEWED')",
            name="ck_tracker_status",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    tracking_date: Mapped[date] = mapped_column(
        Date,
        nullable=False,
        index=True,
    )

    learning_hours: Mapped[Decimal] = mapped_column(
        Numeric(5, 2),
        default=0,
        server_default="0",
        nullable=False,
    )

    daily_summary: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    achievements: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    challenges: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    tomorrow_plan: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default=TrackerStatus.DRAFT.value,
        server_default="DRAFT",
        nullable=False,
    )

    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("faculty.id", ondelete="RESTRICT"),
        nullable=True,
    )

    faculty_feedback: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    tasks: Mapped[list["StudentTrackerTask"]] = relationship(
        back_populates="tracker",
        cascade="all, delete-orphan",
    )


class StudentTrackerTask(Base):
    __tablename__ = "student_tracker_tasks"

    __table_args__ = (
        CheckConstraint(
            "status IN ('COMPLETED', 'PENDING')",
            name="ck_tracker_task_status",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    tracker_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("student_daily_trackers.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    title: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default=TrackerTaskStatus.PENDING.value,
        server_default="PENDING",
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    tracker: Mapped["StudentDailyTracker"] = relationship(
        back_populates="tasks",
    )
