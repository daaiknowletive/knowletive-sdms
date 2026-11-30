
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


class WorkAssignment(Base):
    """Assignment created by faculty or administration for a batch."""

    __tablename__ = "work_assignments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    instructions = Column(Text, nullable=True)

    due_at = Column(DateTime(timezone=True), nullable=True)

    max_marks = Column(Numeric(8, 2), nullable=False, default=100)

    allow_late_submissions = Column(Boolean, nullable=False, default=True)
    allow_resubmissions = Column(Boolean, nullable=False, default=True)

    status = Column(
        String(30),
        nullable=False,
        default="DRAFT",
        index=True,
    )

    published_at = Column(DateTime(timezone=True), nullable=True)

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

    batch = relationship("Batch")
    creator = relationship("User")

    attachments = relationship(
        "WorkAssignmentAttachment",
        back_populates="assignment",
        cascade="all, delete-orphan",
    )

    submissions = relationship(
        "WorkSubmission",
        back_populates="assignment",
    )

    __table_args__ = (
        CheckConstraint(
            "max_marks > 0",
            name="ck_work_assignment_max_marks_positive",
        ),
        CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED')",
            name="ck_work_assignment_status",
        ),
    )


class WorkAssignmentAttachment(Base):
    """Reference files attached to an assignment."""

    __tablename__ = "work_assignment_attachments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    assignment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("work_assignments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    uploaded_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )

    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False, unique=True)
    storage_path = Column(String(1000), nullable=False)
    content_type = Column(String(150), nullable=True)
    file_size = Column(Integer, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    assignment = relationship(
        "WorkAssignment",
        back_populates="attachments",
    )

    uploader = relationship("User")

    __table_args__ = (
        CheckConstraint(
            "file_size > 0",
            name="ck_work_assignment_attachment_size",
        ),
    )


class WorkSubmission(Base):
    """Individual student submission attempt for an assignment."""

    __tablename__ = "work_submissions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    assignment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("work_assignments.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    attempt_number = Column(Integer, nullable=False)

    submission_text = Column(Text, nullable=True)

    submitted_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )

    is_late = Column(Boolean, nullable=False, default=False)

    status = Column(
        String(30),
        nullable=False,
        default="SUBMITTED",
        index=True,
    )

    # Latest evaluation snapshot.
    # Complete evaluation history is stored separately
    # in the work_submission_evaluations table.
    marks_obtained = Column(Numeric(8, 2), nullable=True)
    feedback = Column(Text, nullable=True)

    evaluated_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=True,
    )

    evaluated_at = Column(DateTime(timezone=True), nullable=True)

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

    assignment = relationship(
        "WorkAssignment",
        back_populates="submissions",
    )

    student = relationship("Student")

    evaluator = relationship(
        "User",
        foreign_keys=[evaluated_by],
    )

    attachments = relationship(
        "WorkSubmissionAttachment",
        back_populates="submission",
        cascade="all, delete-orphan",
    )

    evaluations = relationship(
        "WorkSubmissionEvaluation",
        back_populates="submission",
        cascade="all, delete-orphan",
        order_by="WorkSubmissionEvaluation.revision_number",
    )

    __table_args__ = (
        UniqueConstraint(
            "assignment_id",
            "student_id",
            "attempt_number",
            name="uq_work_submission_attempt",
        ),
        CheckConstraint(
            "attempt_number > 0",
            name="ck_work_submission_attempt_positive",
        ),
        CheckConstraint(
            "status IN ('SUBMITTED', 'EVALUATED', 'RETURNED')",
            name="ck_work_submission_status",
        ),
        CheckConstraint(
            "marks_obtained IS NULL OR marks_obtained >= 0",
            name="ck_work_submission_marks_nonnegative",
        ),
        CheckConstraint(
            "evaluated_at IS NULL OR evaluated_by IS NOT NULL",
            name="ck_work_submission_evaluator_required",
        ),
    )


class WorkSubmissionAttachment(Base):
    """Files uploaded by a student with a submission attempt."""

    __tablename__ = "work_submission_attachments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    submission_id = Column(
        UUID(as_uuid=True),
        ForeignKey("work_submissions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False, unique=True)
    storage_path = Column(String(1000), nullable=False)
    content_type = Column(String(150), nullable=True)
    file_size = Column(Integer, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    submission = relationship(
        "WorkSubmission",
        back_populates="attachments",
    )

    __table_args__ = (
        CheckConstraint(
            "file_size > 0",
            name="ck_work_submission_attachment_size",
        ),
    )


class WorkSubmissionEvaluation(Base):
    """Stores every evaluation revision for a submission attempt."""

    __tablename__ = "work_submission_evaluations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    submission_id = Column(
        UUID(as_uuid=True),
        ForeignKey("work_submissions.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    revision_number = Column(Integer, nullable=False)

    marks_obtained = Column(Numeric(8, 2), nullable=False)

    feedback = Column(Text, nullable=True)

    evaluated_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    evaluated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    submission = relationship(
        "WorkSubmission",
        back_populates="evaluations",
    )

    evaluator = relationship("User")

    __table_args__ = (
        UniqueConstraint(
            "submission_id",
            "revision_number",
            name="uq_work_submission_evaluation_revision",
        ),
        CheckConstraint(
            "revision_number > 0",
            name="ck_work_submission_evaluation_revision_positive",
        ),
        CheckConstraint(
            "marks_obtained >= 0",
            name="ck_work_submission_evaluation_marks_nonnegative",
        ),
    )
