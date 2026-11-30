
import uuid
from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    Table,
    Text,
    UniqueConstraint,
    Integer,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from app.db.base import Base


# ============================================================
# ENUMS
# ============================================================

class ActivityType(StrEnum):
    TECHNICAL = "TECHNICAL"
    CULTURAL = "CULTURAL"
    SPORTS = "SPORTS"
    FUN_AND_LEARN = "FUN_AND_LEARN"
    WORKSHOP = "WORKSHOP"
    SEMINAR = "SEMINAR"
    COMPETITION = "COMPETITION"
    OTHER = "OTHER"


class ActivityStatus(StrEnum):
    PLANNED = "PLANNED"
    ONGOING = "ONGOING"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class ParticipationStatus(StrEnum):
    REGISTERED = "REGISTERED"
    ATTENDED = "ATTENDED"
    ABSENT = "ABSENT"
    WITHDRAWN = "WITHDRAWN"


# ============================================================
# MANY-TO-MANY: ACTIVITIES AND BATCHES
# ============================================================

activity_batches = Table(
    "activity_batches",
    Base.metadata,
    Column(
        "activity_id",
        Uuid(as_uuid=True),
        ForeignKey("activities.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "batch_id",
        Uuid(as_uuid=True),
        ForeignKey("batches.id", ondelete="RESTRICT"),
        primary_key=True,
    ),
)


# ============================================================
# ACTIVITY MODEL
# ============================================================

class Activity(Base):
    """Institute-wide activities organized by Knowletive."""

    __tablename__ = "activities"

    __table_args__ = (
        CheckConstraint(
            "end_date IS NULL OR end_date >= start_date",
            name="ck_activity_dates",
        ),
        CheckConstraint(
            "status IN ('PLANNED', 'ONGOING', 'COMPLETED', 'CANCELLED')",
            name="ck_activity_status",
        ),
        CheckConstraint(
            "maximum_participants IS NULL OR maximum_participants > 0",
            name="ck_activity_maximum_participants",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    title: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
        index=True,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    activity_type: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
    )

    domain_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("domains.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )

    coordinator_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("faculty.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    start_date: Mapped[date] = mapped_column(
        Date,
        nullable=False,
        index=True,
    )

    end_date: Mapped[date | None] = mapped_column(
        Date,
        nullable=True,
    )

    venue: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )

    maximum_participants: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default=ActivityStatus.PLANNED.value,
        server_default="PLANNED",
        nullable=False,
    )

    created_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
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

    batches: Mapped[list["Batch"]] = relationship(
        "Batch",
        secondary=activity_batches,
    )

    participants: Mapped[list["ActivityParticipant"]] = relationship(
        "ActivityParticipant",
        back_populates="activity",
        cascade="all, delete-orphan",
    )

    coordinator: Mapped["Faculty | None"] = relationship("Faculty")

    domain: Mapped["Domain | None"] = relationship("Domain")


# ============================================================
# ACTIVITY PARTICIPANT MODEL
# ============================================================

class ActivityParticipant(Base):
    """Student registration and participation in an activity."""

    __tablename__ = "activity_participants"

    __table_args__ = (
        UniqueConstraint(
            "activity_id",
            "student_id",
            name="uq_activity_student",
        ),
        CheckConstraint(
            "status IN ('REGISTERED', 'ATTENDED', 'ABSENT', 'WITHDRAWN')",
            name="ck_activity_participation_status",
        ),
        CheckConstraint(
            "score IS NULL OR score >= 0",
            name="ck_activity_score_nonnegative",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    activity_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("activities.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default=ParticipationStatus.REGISTERED.value,
        server_default="REGISTERED",
        nullable=False,
    )

    score: Mapped[Decimal | None] = mapped_column(
        Numeric(7, 2),
        nullable=True,
    )

    feedback: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    registered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    activity: Mapped["Activity"] = relationship(
        "Activity",
        back_populates="participants",
    )
