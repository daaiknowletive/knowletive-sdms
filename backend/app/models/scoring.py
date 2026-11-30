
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
from app.models.people import Student, Faculty
from app.models.organization import Batch


class ScoringPeriodStatus(StrEnum):
    DRAFT = "DRAFT"
    ACTIVE = "ACTIVE"
    COMPLETED = "COMPLETED"


class StudentScoreStatus(StrEnum):
    DRAFT = "DRAFT"
    PUBLISHED = "PUBLISHED"


class ScoringCategory(Base):
    __tablename__ = "scoring_categories"

    __table_args__ = (
        UniqueConstraint("code", name="uq_scoring_category_code"),
        CheckConstraint(
            "max_points > 0",
            name="ck_scoring_category_max_points",
        ),
        CheckConstraint(
            "weight >= 0",
            name="ck_scoring_category_weight",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    code: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    name: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    weight: Mapped[Decimal] = mapped_column(
        Numeric(6, 2),
        nullable=False,
    )

    max_points: Mapped[Decimal] = mapped_column(
        Numeric(6, 2),
        default=100,
        server_default="100",
        nullable=False,
    )

    is_active: Mapped[bool] = mapped_column(
        default=True,
        server_default="true",
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class ScoringPeriod(Base):
    __tablename__ = "scoring_periods"

    __table_args__ = (
        UniqueConstraint(
            "name",
            "batch_id",
            name="uq_scoring_period_batch_name",
        ),
        CheckConstraint(
            "end_date >= start_date",
            name="ck_scoring_period_dates",
        ),
        CheckConstraint(
            "status IN ('DRAFT', 'ACTIVE', 'COMPLETED')",
            name="ck_scoring_period_status",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    batch_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("batches.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )

    start_date: Mapped[date] = mapped_column(
        Date,
        nullable=False,
    )

    end_date: Mapped[date] = mapped_column(
        Date,
        nullable=False,
    )

    total_points: Mapped[Decimal] = mapped_column(
        Numeric(7, 2),
        default=100,
        server_default="100",
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default=ScoringPeriodStatus.DRAFT.value,
        server_default="DRAFT",
        nullable=False,
    )

    created_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    batch: Mapped["Batch"] = relationship(
        "Batch",
        foreign_keys=[batch_id],
    )

    scores: Mapped[list["StudentScore"]] = relationship(
        back_populates="period",
        cascade="all, delete-orphan",
    )


class StudentScore(Base):
    __tablename__ = "student_scores"

    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "period_id",
            name="uq_student_score_period",
        ),
        CheckConstraint(
            "total_score >= 0 AND total_score <= 100",
            name="ck_student_total_score",
        ),
        CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED')",
            name="ck_student_score_status",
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

    period_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("scoring_periods.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    total_score: Mapped[Decimal] = mapped_column(
        Numeric(6, 2),
        default=0,
        server_default="0",
        nullable=False,
    )

    remarks: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default=StudentScoreStatus.DRAFT.value,
        server_default="DRAFT",
        nullable=False,
    )

    evaluated_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("faculty.id", ondelete="RESTRICT"),
        nullable=False,
    )

    evaluated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    period: Mapped["ScoringPeriod"] = relationship(
        back_populates="scores",
    )

    student: Mapped["Student"] = relationship(
        "Student",
        foreign_keys=[student_id],
    )

    evaluator: Mapped["Faculty"] = relationship(
        "Faculty",
        foreign_keys=[evaluated_by],
    )

    details: Mapped[list["StudentScoreDetail"]] = relationship(
        back_populates="score",
        cascade="all, delete-orphan",
    )


class StudentScoreDetail(Base):
    __tablename__ = "student_score_details"

    __table_args__ = (
        UniqueConstraint(
            "score_id",
            "category_id",
            name="uq_student_score_category",
        ),
        CheckConstraint(
            "awarded_points >= 0",
            name="ck_score_awarded_nonnegative",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    score_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("student_scores.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("scoring_categories.id", ondelete="RESTRICT"),
        nullable=False,
    )

    awarded_points: Mapped[Decimal] = mapped_column(
        Numeric(6, 2),
        nullable=False,
    )

    feedback: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    score: Mapped["StudentScore"] = relationship(
        back_populates="details",
    )

    category: Mapped["ScoringCategory"] = relationship()
