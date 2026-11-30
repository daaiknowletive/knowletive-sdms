
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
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
from sqlalchemy.orm import relationship

from app.db.base import Base


class Student(Base):
    """Student registered with Knowletive."""

    __tablename__ = "students"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )

    # Relationship with the associated user account
    user = relationship("User", lazy="joined")

    student_code = Column(String(50), nullable=False, unique=True, index=True)
    roll_number = Column(String(50), nullable=True)
    phone = Column(String(30), nullable=True)
    date_of_birth = Column(Date, nullable=True)
    admission_date = Column(Date, nullable=True)
    status = Column(String(30), nullable=False, default="ACTIVE")
    profile_photo_url = Column(String(500), nullable=True)
    address = Column(Text, nullable=True)
    emergency_contact_name = Column(String(150), nullable=True)
    emergency_contact_phone = Column(String(30), nullable=True)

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


class StudentEducationRecord(Base):
    """Educational background records for a Knowletive student."""

    __tablename__ = "student_education_records"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    institution_id = Column(
        UUID(as_uuid=True),
        ForeignKey("educational_institutions.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    degree = Column(String(150), nullable=True)
    department = Column(String(150), nullable=True)
    specialization = Column(String(150), nullable=True)
    enrollment_year = Column(Integer, nullable=True)
    completion_year = Column(Integer, nullable=True)
    grade_or_percentage = Column(String(50), nullable=True)
    is_current = Column(Boolean, nullable=False, default=False)
    notes = Column(Text, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        CheckConstraint(
            "enrollment_year IS NULL OR enrollment_year >= 1900",
            name="ck_education_enrollment_year",
        ),
        CheckConstraint(
            "completion_year IS NULL OR completion_year >= 1900",
            name="ck_education_completion_year",
        ),
        CheckConstraint(
            "completion_year IS NULL OR enrollment_year IS NULL "
            "OR completion_year >= enrollment_year",
            name="ck_education_year_order",
        ),
    )


class StudentEnrollment(Base):
    """Enrollment of a student in a Knowletive batch."""

    __tablename__ = "student_enrollments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    academic_year_id = Column(
        UUID(as_uuid=True),
        ForeignKey("academic_years.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    enrollment_date = Column(Date, nullable=False)
    start_date = Column(Date, nullable=True)
    end_date = Column(Date, nullable=True)
    status = Column(String(30), nullable=False, default="ACTIVE")
    remarks = Column(Text, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "academic_year_id",
            "batch_id",
            name="uq_student_enrollment_year_batch",
        ),
        CheckConstraint(
            "end_date IS NULL OR start_date IS NULL OR end_date >= start_date",
            name="ck_student_enrollment_dates",
        ),
    )


class Faculty(Base):
    """Knowletive internal faculty member."""

    __tablename__ = "faculty"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )

    # Relationship with the associated faculty user account
    user = relationship("User", lazy="joined")

    employee_code = Column(
        String(50),
        nullable=False,
        unique=True,
        index=True,
    )

    designation = Column(String(150), nullable=True)
    department = Column(String(150), nullable=True)
    phone = Column(String(30), nullable=True)
    date_of_joining = Column(Date, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)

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


class FacultyBatchAssignment(Base):
    """Assignment of internal faculty to Knowletive batches."""

    __tablename__ = "faculty_batch_assignments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    faculty_id = Column(
        UUID(as_uuid=True),
        ForeignKey("faculty.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    assigned_from = Column(Date, nullable=True)
    assigned_until = Column(Date, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        UniqueConstraint(
            "faculty_id",
            "batch_id",
            name="uq_faculty_batch_assignment",
        ),
        CheckConstraint(
            "assigned_until IS NULL OR assigned_from IS NULL "
            "OR assigned_until >= assigned_from",
            name="ck_faculty_assignment_dates",
        ),
    )


class ExternalFacultyInstitutionAssignment(Base):
    """
    Associates an external college faculty user with an institution.

    This affiliation alone does not grant access to student records.
    Explicit student authorization is stored separately.
    """

    __tablename__ = "external_faculty_institution_assignments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    institution_id = Column(
        UUID(as_uuid=True),
        ForeignKey("educational_institutions.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    designation = Column(String(150), nullable=True)
    department = Column(String(150), nullable=True)
    assigned_from = Column(Date, nullable=True)
    assigned_until = Column(Date, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "institution_id",
            name="uq_external_faculty_institution",
        ),
        CheckConstraint(
            "assigned_until IS NULL OR assigned_from IS NULL "
            "OR assigned_until >= assigned_from",
            name="ck_external_faculty_assignment_dates",
        ),
    )


class ExternalFacultyStudentAccess(Base):
    """
    Explicit student-level read authorization for external faculty.

    The service layer must verify the external faculty institution
    affiliation and authorization validity before returning student data.
    """

    __tablename__ = "external_faculty_student_access"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    granted_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )

    granted_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    valid_from = Column(Date, nullable=True)
    valid_until = Column(Date, nullable=True)
    access_scope = Column(
        String(50),
        nullable=False,
        default="READ_ONLY",
    )
    reason = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "student_id",
            name="uq_external_faculty_student_access",
        ),
        CheckConstraint(
            "valid_until IS NULL OR valid_from IS NULL "
            "OR valid_until >= valid_from",
            name="ck_external_student_access_dates",
        ),
        CheckConstraint(
            "access_scope = 'READ_ONLY'",
            name="ck_external_student_access_read_only",
        ),
    )




class CollegeFacultyBatchAccess(Base):
    """Batch-level read-only access for College Faculty accounts."""

    __tablename__ = "college_faculty_batch_access"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    granted_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )

    granted_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    is_active = Column(Boolean, nullable=False, default=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "batch_id",
            name="uq_college_faculty_batch_access",
        ),
    )
