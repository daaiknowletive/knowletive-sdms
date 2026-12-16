
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Table,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


# Connects study materials with one or more batches.
study_material_batches = Table(
    "study_material_batches",
    Base.metadata,
    Column(
        "material_id",
        UUID(as_uuid=True),
        ForeignKey("study_materials.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "batch_id",
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


class StudyMaterial(Base):
    """Study material uploaded by faculty or administration."""

    __tablename__ = "study_materials"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)

    subject = Column(String(150), nullable=True, index=True)
    topic = Column(String(200), nullable=True)

    category = Column(
        String(40),
        nullable=False,
        default="NOTES",
        index=True,
    )

    status = Column(
        String(20),
        nullable=False,
        default="DRAFT",
        index=True,
    )

    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(
        String(255),
        nullable=False,
        unique=True,
    )

    storage_path = Column(Text, nullable=False)
    content_type = Column(String(150), nullable=True)
    file_extension = Column(String(15), nullable=False)
    file_size = Column(Integer, nullable=False)

    download_count = Column(
        Integer,
        nullable=False,
        default=0,
    )

    uploaded_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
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

    published_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    # Assignment-specific fields (only populated when category == 'ASSIGNMENTS')
    issue_date = Column(
        DateTime(timezone=True),
        nullable=True,
    )
    submission_deadline = Column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    max_marks = Column(
        Numeric(8, 2),
        nullable=True,
    )
    allowed_file_types = Column(
        Text,
        nullable=True,
    )
    max_submission_file_size_mb = Column(
        Integer,
        nullable=True,
    )
    allow_late_submission = Column(
        Boolean,
        nullable=False,
        server_default="false",
        default=False,
    )
    allow_resubmission = Column(
        Boolean,
        nullable=False,
        server_default="false",
        default=False,
    )

    uploader = relationship("User")

    batches = relationship(
        "Batch",
        secondary=study_material_batches,
    )

    submissions = relationship(
        "AssignmentSubmission",
        back_populates="assignment",
        cascade="all, delete-orphan",
    )


class AssignmentSubmission(Base):
    """Student submission record for an assignment in study_materials."""

    __tablename__ = "assignment_submissions"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    assignment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("study_materials.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    attempt_number = Column(
        Integer,
        nullable=False,
        default=1,
    )

    submission_comments = Column(Text, nullable=True)

    submission_status = Column(
        String(30),
        nullable=False,
        default="SUBMITTED",
        index=True,
    )

    submitted_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )

    is_late = Column(
        Boolean,
        nullable=False,
        server_default="false",
        default=False,
    )

    marks_obtained = Column(Numeric(8, 2), nullable=True)
    faculty_feedback = Column(Text, nullable=True)

    is_evaluation_draft = Column(
        Boolean,
        nullable=False,
        server_default="false",
        default=False,
    )
    draft_marks_obtained = Column(Numeric(8, 2), nullable=True)
    draft_faculty_feedback = Column(Text, nullable=True)

    evaluated_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=True,
    )

    evaluated_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    resubmission_requested = Column(
        Boolean,
        nullable=False,
        server_default="false",
        default=False,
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

    assignment = relationship(
        "StudyMaterial",
        back_populates="submissions",
    )
    student = relationship("Student")
    evaluator = relationship("User", foreign_keys=[evaluated_by])
    files = relationship(
        "AssignmentSubmissionFile",
        back_populates="submission",
        cascade="all, delete-orphan",
        order_by="AssignmentSubmissionFile.uploaded_at.asc()",
    )

    __table_args__ = (
        UniqueConstraint(
            "assignment_id",
            "student_id",
            "attempt_number",
            name="uq_assignment_submission_attempt",
        ),
        CheckConstraint(
            "attempt_number > 0",
            name="ck_assignment_submission_attempt",
        ),
        CheckConstraint(
            "submission_status IN ('SUBMITTED', 'UNDER_REVIEW', 'EVALUATED', 'RESUBMISSION_REQUIRED')",
            name="ck_assignment_submission_status",
        ),
        Index(
            "ix_assignment_submissions_assignment_student",
            "assignment_id",
            "student_id",
        ),
    )


class AssignmentSubmissionFile(Base):
    """Uploaded file belonging to an assignment submission."""

    __tablename__ = "assignment_submission_files"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    submission_id = Column(
        UUID(as_uuid=True),
        ForeignKey("assignment_submissions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(
        String(255),
        nullable=False,
        unique=True,
    )
    storage_path = Column(Text, nullable=False)
    file_extension = Column(String(15), nullable=False)
    file_size = Column(Integer, nullable=False)
    mime_type = Column(String(150), nullable=True)

    uploaded_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    submission = relationship(
        "AssignmentSubmission",
        back_populates="files",
    )


class StudyMaterialNotification(Base):
    """Per-user study material and assignment notification record."""

    __tablename__ = "study_material_notifications"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )

    recipient_user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    recipient_role = Column(
        String(20),
        nullable=False,
        index=True,
    )

    material_id = Column(
        UUID(as_uuid=True),
        ForeignKey("study_materials.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    submission_id = Column(
        UUID(as_uuid=True),
        ForeignKey("assignment_submissions.id", ondelete="SET NULL"),
        nullable=True,
    )

    category = Column(
        String(40),
        nullable=False,
        index=True,
    )

    event_type = Column(
        String(50),
        nullable=False,
    )

    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    material_title = Column(String(255), nullable=False)
    subject = Column(String(150), nullable=True)
    topic = Column(String(200), nullable=True)

    batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="SET NULL"),
        nullable=True,
    )

    actor_user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    dedup_key = Column(
        String(160),
        nullable=False,
    )

    is_read = Column(
        Boolean,
        nullable=False,
        server_default="false",
        default=False,
        index=True,
    )

    read_at = Column(
        DateTime(timezone=True),
        nullable=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )

    recipient = relationship("User", foreign_keys=[recipient_user_id])
    actor = relationship("User", foreign_keys=[actor_user_id])
    material = relationship("StudyMaterial")

    __table_args__ = (
        UniqueConstraint(
            "recipient_user_id",
            "dedup_key",
            name="uq_study_material_notif_user_dedup",
        ),
        Index(
            "ix_sm_notif_user_read_cat_created",
            "recipient_user_id",
            "is_read",
            "category",
            "created_at",
        ),
    )
