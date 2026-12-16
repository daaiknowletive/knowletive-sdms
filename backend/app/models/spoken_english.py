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


# =========================================================
# SPOKEN ENGLISH LESSONS
# =========================================================

class SpokenEnglishLesson(Base):
    __tablename__ = "spoken_english_lessons"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    batch_id = Column(
        UUID(as_uuid=True),
        ForeignKey("batches.id", ondelete="RESTRICT"),
        nullable=True,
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
    content = Column(Text, nullable=True)

    lesson_type = Column(
        String(30),
        nullable=False,
        default="GENERAL",
    )

    difficulty = Column(
        String(20),
        nullable=False,
        default="BEGINNER",
    )

    status = Column(
        String(20),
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

    materials = relationship(
        "SpokenEnglishMaterial",
        back_populates="lesson",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        CheckConstraint(
            "lesson_type IN ('GENERAL', 'GRAMMAR', 'SPEAKING', "
            "'LISTENING', 'PRONUNCIATION', 'VOCABULARY')",
            name="ck_spoken_english_lesson_type",
        ),
        CheckConstraint(
            "difficulty IN ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')",
            name="ck_spoken_english_lesson_difficulty",
        ),
        CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')",
            name="ck_spoken_english_lesson_status",
        ),
    )


# =========================================================
# LESSON MATERIALS
# =========================================================

class SpokenEnglishMaterial(Base):
    __tablename__ = "spoken_english_materials"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    lesson_id = Column(
        UUID(as_uuid=True),
        ForeignKey("spoken_english_lessons.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    uploaded_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )

    title = Column(String(255), nullable=False)
    material_type = Column(String(30), nullable=False)

    original_filename = Column(String(255), nullable=True)
    stored_filename = Column(String(255), nullable=True, unique=True)
    storage_path = Column(String(1000), nullable=True)

    content_type = Column(String(150), nullable=True)
    file_size = Column(Integer, nullable=True)

    external_url = Column(String(1000), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    lesson = relationship(
        "SpokenEnglishLesson",
        back_populates="materials",
    )

    uploader = relationship("User")

    __table_args__ = (
        CheckConstraint(
            "material_type IN ('PDF', 'PPT', 'AUDIO', 'VIDEO', 'LINK', 'OTHER')",
            name="ck_spoken_english_material_type",
        ),
        CheckConstraint(
            "file_size IS NULL OR file_size > 0",
            name="ck_spoken_english_material_size",
        ),
    )


# =========================================================
# VOCABULARY
# =========================================================

class SpokenEnglishVocabulary(Base):
    __tablename__ = "spoken_english_vocabulary"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )

    word = Column(String(150), nullable=False, index=True)
    meaning = Column(Text, nullable=False)
    pronunciation = Column(String(255), nullable=True)
    example_sentence = Column(Text, nullable=True)
    synonyms = Column(Text, nullable=True)

    difficulty = Column(
        String(20),
        nullable=False,
        default="BEGINNER",
    )

    is_word_of_the_day = Column(
        Boolean,
        nullable=False,
        default=False,
    )

    is_active = Column(Boolean, nullable=False, default=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    creator = relationship("User")

    __table_args__ = (
        CheckConstraint(
            "difficulty IN ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')",
            name="ck_spoken_english_vocabulary_difficulty",
        ),
    )


# =========================================================
# PRACTICE ASSIGNMENTS
# =========================================================

class SpokenEnglishAssignment(Base):
    __tablename__ = "spoken_english_assignments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    lesson_id = Column(
        UUID(as_uuid=True),
        ForeignKey("spoken_english_lessons.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )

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
    )

    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    instructions = Column(Text, nullable=True)

    assignment_type = Column(
        String(30),
        nullable=False,
        default="SPEAKING",
    )

    due_at = Column(DateTime(timezone=True), nullable=True)

    max_marks = Column(Numeric(8, 2), nullable=False, default=100)

    allow_resubmissions = Column(Boolean, nullable=False, default=True)

    status = Column(
        String(20),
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

    lesson = relationship("SpokenEnglishLesson")
    batch = relationship("Batch")
    creator = relationship("User")

    submissions = relationship(
        "SpokenEnglishSubmission",
        back_populates="assignment",
    )

    __table_args__ = (
        CheckConstraint(
            "assignment_type IN ('SPEAKING', 'WRITING', 'LISTENING', 'GRAMMAR')",
            name="ck_spoken_english_assignment_type",
        ),
        CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED')",
            name="ck_spoken_english_assignment_status",
        ),
        CheckConstraint(
            "max_marks > 0",
            name="ck_spoken_english_assignment_max_marks",
        ),
    )


# =========================================================
# STUDENT SUBMISSIONS
# =========================================================

class SpokenEnglishSubmission(Base):
    __tablename__ = "spoken_english_submissions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    assignment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("spoken_english_assignments.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    student_id = Column(
        UUID(as_uuid=True),
        ForeignKey("students.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    @property
    def student_name(self):
        if self.student and self.student.user:
            return self.student.user.full_name
        return None

    @property
    def student_profile_pic_url(self):
        if self.student:
            return self.student.profile_photo_url
        return None

    @property
    def profile_pic_url(self):
        if self.student:
            return self.student.profile_photo_url
        return None

    submission_text = Column(Text, nullable=True)

    original_filename = Column(String(255), nullable=True)
    stored_filename = Column(String(255), nullable=True, unique=True)
    storage_path = Column(String(1000), nullable=True)
    content_type = Column(String(150), nullable=True)
    file_size = Column(Integer, nullable=True)

    attempt_number = Column(Integer, nullable=False, default=1)

    status = Column(
        String(20),
        nullable=False,
        default="SUBMITTED",
        index=True,
    )

    submitted_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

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
        "SpokenEnglishAssignment",
        back_populates="submissions",
    )

    student = relationship("Student")
    evaluator = relationship("User")

    evaluations = relationship(
        "SpokenEnglishEvaluation",
        back_populates="submission",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        UniqueConstraint(
            "assignment_id",
            "student_id",
            "attempt_number",
            name="uq_spoken_english_submission_attempt",
        ),
        CheckConstraint(
            "attempt_number > 0",
            name="ck_spoken_english_submission_attempt",
        ),
        CheckConstraint(
            "status IN ('SUBMITTED', 'EVALUATED', 'RETURNED')",
            name="ck_spoken_english_submission_status",
        ),
        CheckConstraint(
            "file_size IS NULL OR file_size > 0",
            name="ck_spoken_english_submission_size",
        ),
        CheckConstraint(
            "marks_obtained IS NULL OR marks_obtained >= 0",
            name="ck_spoken_english_submission_marks",
        ),
        
    )


# =========================================================
# FACULTY EVALUATION HISTORY
# =========================================================

class SpokenEnglishEvaluation(Base):
    __tablename__ = "spoken_english_evaluations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    submission_id = Column(
        UUID(as_uuid=True),
        ForeignKey("spoken_english_submissions.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    revision_number = Column(Integer, nullable=False)

    marks_obtained = Column(Numeric(8, 2), nullable=False)

    pronunciation_feedback = Column(Text, nullable=True)
    grammar_feedback = Column(Text, nullable=True)
    fluency_feedback = Column(Text, nullable=True)
    overall_feedback = Column(Text, nullable=True)

    evaluated_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )

    evaluated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    submission = relationship(
        "SpokenEnglishSubmission",
        back_populates="evaluations",
    )

    evaluator = relationship("User")

    __table_args__ = (
        UniqueConstraint(
            "submission_id",
            "revision_number",
            name="uq_spoken_english_evaluation_revision",
        ),
        CheckConstraint(
            "revision_number > 0",
            name="ck_spoken_english_evaluation_revision",
        ),
        CheckConstraint(
            "marks_obtained >= 0",
            name="ck_spoken_english_evaluation_marks",
        ),
    )