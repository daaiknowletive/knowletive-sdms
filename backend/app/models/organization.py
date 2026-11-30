import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID

from app.db.base import Base


class EducationalInstitution(Base):
    """
    External colleges and universities attended by Knowletive students.
    These institutions are educational backgrounds, not system tenants.
    """

    __tablename__ = "educational_institutions"

    id = UUID(as_uuid=True).with_variant(
        UUID(as_uuid=True), "postgresql"
    )
    id = __import__("sqlalchemy").Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    code = __import__("sqlalchemy").Column(
        String(50),
        unique=True,
        nullable=True,
        index=True,
    )
    name = __import__("sqlalchemy").Column(
        String(255),
        nullable=False,
        index=True,
    )
    institution_type = __import__("sqlalchemy").Column(
        String(50),
        nullable=True,
    )
    address = __import__("sqlalchemy").Column(Text, nullable=True)
    city = __import__("sqlalchemy").Column(String(100), nullable=True)
    state = __import__("sqlalchemy").Column(String(100), nullable=True)
    country = __import__("sqlalchemy").Column(
        String(100),
        nullable=False,
        default="India",
    )
    postal_code = __import__("sqlalchemy").Column(
        String(20),
        nullable=True,
    )
    website = __import__("sqlalchemy").Column(
        String(255),
        nullable=True,
    )
    contact_email = __import__("sqlalchemy").Column(
        String(255),
        nullable=True,
    )
    contact_phone = __import__("sqlalchemy").Column(
        String(30),
        nullable=True,
    )
    is_active = __import__("sqlalchemy").Column(
        Boolean,
        nullable=False,
        default=True,
    )
    created_at = __import__("sqlalchemy").Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at = __import__("sqlalchemy").Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class Course(Base):
    """Programs and courses offered by Knowletive."""

    __tablename__ = "courses"

    id = __import__("sqlalchemy").Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    code = __import__("sqlalchemy").Column(
        String(50),
        nullable=False,
        unique=True,
    )
    name = __import__("sqlalchemy").Column(
        String(255),
        nullable=False,
    )
    description = __import__("sqlalchemy").Column(Text, nullable=True)
    duration_months = __import__("sqlalchemy").Column(
        Integer,
        nullable=True,
    )
    is_active = __import__("sqlalchemy").Column(
        Boolean,
        nullable=False,
        default=True,
    )
    created_at = __import__("sqlalchemy").Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        CheckConstraint(
            "duration_months IS NULL OR duration_months > 0",
            name="ck_courses_duration_positive",
        ),
    )


class AcademicYear(Base):
    """Institute-level academic years, independent of external colleges."""

    __tablename__ = "academic_years"

    id = __import__("sqlalchemy").Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    name = __import__("sqlalchemy").Column(
        String(30),
        nullable=False,
        unique=True,
    )
    start_date = __import__("sqlalchemy").Column(
        Date,
        nullable=False,
    )
    end_date = __import__("sqlalchemy").Column(
        Date,
        nullable=False,
    )
    is_current = __import__("sqlalchemy").Column(
        Boolean,
        nullable=False,
        default=False,
    )
    created_at = __import__("sqlalchemy").Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        CheckConstraint(
            "end_date >= start_date",
            name="ck_academic_year_dates",
        ),
    )


class Batch(Base):
    """Knowletive coaching batches linked to a course and academic year."""

    __tablename__ = "batches"

    id = __import__("sqlalchemy").Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    course_id = __import__("sqlalchemy").Column(
        UUID(as_uuid=True),
        ForeignKey("courses.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    academic_year_id = __import__("sqlalchemy").Column(
        UUID(as_uuid=True),
        ForeignKey("academic_years.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    name = __import__("sqlalchemy").Column(
        String(150),
        nullable=False,
    )
    code = __import__("sqlalchemy").Column(
        String(50),
        nullable=True,
    )
    capacity = __import__("sqlalchemy").Column(
        Integer,
        nullable=True,
    )
    start_date = __import__("sqlalchemy").Column(
        Date,
        nullable=True,
    )
    end_date = __import__("sqlalchemy").Column(
        Date,
        nullable=True,
    )
    is_active = __import__("sqlalchemy").Column(
        Boolean,
        nullable=False,
        default=True,
    )
    created_at = __import__("sqlalchemy").Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        UniqueConstraint(
            "course_id",
            "academic_year_id",
            "name",
            name="uq_batch_course_academic_year_name",
        ),
        CheckConstraint(
            "capacity IS NULL OR capacity > 0",
            name="ck_batches_capacity_positive",
        ),
        CheckConstraint(
            "end_date IS NULL OR start_date IS NULL OR end_date >= start_date",
            name="ck_batches_dates",
        ),
    )
