import uuid
from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import Uuid

from app.db.base import Base


class College(Base):
    __tablename__ = "colleges"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )

    code: Mapped[str] = mapped_column(
        String(50), unique=True, nullable=False
    )

    name: Mapped[str] = mapped_column(
        String(200), nullable=False
    )

    address: Mapped[str | None] = mapped_column(
        String(500), nullable=True
    )

    city: Mapped[str | None] = mapped_column(
        String(100), nullable=True
    )

    state: Mapped[str | None] = mapped_column(
        String(100), nullable=True
    )

    contact_email: Mapped[str | None] = mapped_column(
        String(255), nullable=True
    )

    contact_phone: Mapped[str | None] = mapped_column(
        String(20), nullable=True
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class AcademicYear(Base):
    __tablename__ = "academic_years"

    __table_args__ = (
        UniqueConstraint(
            "college_id",
            "name",
            name="uq_academic_year_college_name",
        ),

        # Supports composite foreign keys from batches and enrollments.
        UniqueConstraint(
            "id",
            "college_id",
            name="uq_academic_year_id_college",
        ),

        CheckConstraint(
            "end_date > start_date",
            name="ck_academic_year_dates",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )

    college_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("colleges.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column(
        String(30), nullable=False
    )

    start_date: Mapped[date] = mapped_column(
        Date, nullable=False
    )

    end_date: Mapped[date] = mapped_column(
        Date, nullable=False
    )

    is_current: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )


class Batch(Base):
    __tablename__ = "batches"

    __table_args__ = (
        UniqueConstraint(
            "college_id",
            "academic_year_id",
            "name",
            name="uq_batch_college_year_name",
        ),

        # Supports faculty assignments referencing a batch and college.
        UniqueConstraint(
            "id",
            "college_id",
            name="uq_batch_id_college",
        ),

        # Supports student enrollment references to a batch,
        # college and academic year.
        UniqueConstraint(
            "id",
            "college_id",
            "academic_year_id",
            name="uq_batch_id_college_year",
        ),

        # Ensures that the academic year belongs to the same college.
        ForeignKeyConstraint(
            ["academic_year_id", "college_id"],
            ["academic_years.id", "academic_years.college_id"],
            name="fk_batch_academic_year_college",
            ondelete="RESTRICT",
        ),

        CheckConstraint(
            "capacity > 0",
            name="ck_batch_capacity_positive",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )

    college_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("colleges.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    academic_year_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column(
        String(100), nullable=False
    )

    capacity: Mapped[int] = mapped_column(
        Integer, default=60, server_default="60", nullable=False
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )