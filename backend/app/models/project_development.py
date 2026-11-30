import uuid

from sqlalchemy import (
    Boolean, CheckConstraint, Column, Date, DateTime, ForeignKey, Integer,
    Numeric, String, Text, UniqueConstraint, func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


class Project(Base):
    __tablename__ = "projects"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    batch_id = Column(UUID(as_uuid=True), ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False, index=True)
    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    guide_faculty_id = Column(UUID(as_uuid=True), ForeignKey("faculty.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text)
    objectives = Column(Text)
    expected_outcome = Column(Text)
    project_type = Column(String(20), nullable=False, default="INDIVIDUAL")
    technology_stack = Column(Text)
    start_date = Column(Date)
    expected_end_date = Column(Date)
    actual_end_date = Column(Date)
    progress_percent = Column(Numeric(5, 2), nullable=False, default=0)
    status = Column(String(30), nullable=False, default="PROPOSED", index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())

    batch = relationship("Batch")
    creator = relationship("User", foreign_keys=[created_by])
    guide = relationship("Faculty", foreign_keys=[guide_faculty_id])
    members = relationship("ProjectMember", back_populates="project", cascade="all, delete-orphan")
    sessions = relationship("ProjectSession", back_populates="project", cascade="all, delete-orphan")
    tasks = relationship("ProjectTask", back_populates="project", cascade="all, delete-orphan")
    milestones = relationship("ProjectMilestone", back_populates="project", cascade="all, delete-orphan")
    issues = relationship("ProjectIssue", back_populates="project", cascade="all, delete-orphan")
    resources = relationship("ProjectResource", back_populates="project", cascade="all, delete-orphan")
    attachments = relationship("ProjectAttachment", back_populates="project", cascade="all, delete-orphan")
    reviews = relationship("ProjectReview", back_populates="project", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("project_type IN ('INDIVIDUAL', 'GROUP')", name="ck_project_type"),
        CheckConstraint("progress_percent >= 0 AND progress_percent <= 100", name="ck_project_progress_range"),
        CheckConstraint("status IN ('PROPOSED', 'PENDING_APPROVAL', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'REJECTED', 'ARCHIVED')", name="ck_project_status"),
        CheckConstraint("expected_end_date IS NULL OR start_date IS NULL OR expected_end_date >= start_date", name="ck_project_date_order"),
    )


class ProjectMember(Base):
    __tablename__ = "project_members"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id = Column(UUID(as_uuid=True), ForeignKey("students.id", ondelete="RESTRICT"), nullable=False, index=True)
    member_role = Column(String(50), nullable=False, default="MEMBER")
    is_lead = Column(Boolean, nullable=False, default=False)
    joined_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    left_at = Column(DateTime(timezone=True))

    project = relationship("Project", back_populates="members")
    student = relationship("Student")

    __table_args__ = (
        UniqueConstraint("project_id", "student_id", name="uq_project_member_student"),
        CheckConstraint("member_role IN ('LEAD', 'MEMBER')", name="ck_project_member_role"),
    )


class ProjectSession(Base):
    __tablename__ = "project_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    submitted_by_student_id = Column(UUID(as_uuid=True), ForeignKey("students.id", ondelete="RESTRICT"), nullable=False, index=True)
    session_date = Column(Date, nullable=False, index=True)
    revision_number = Column(Integer, nullable=False, default=1)
    title = Column(String(255), nullable=False)
    work_done = Column(Text, nullable=False)
    prompt_or_task = Column(Text)
    response_or_result = Column(Text)
    progress_percent = Column(Numeric(5, 2))
    issues_faced = Column(Text)
    solutions_applied = Column(Text)
    next_day_plan = Column(Text)
    status = Column(String(30), nullable=False, default="SUBMITTED", index=True)
    submitted_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    project = relationship("Project", back_populates="sessions")
    submitted_by = relationship("Student")
    attachments = relationship("ProjectAttachment", back_populates="session")
    reviews = relationship("ProjectReview", back_populates="session")

    __table_args__ = (
        UniqueConstraint("project_id", "submitted_by_student_id", "session_date", "revision_number", name="uq_project_session_revision"),
        CheckConstraint("revision_number > 0", name="ck_project_session_revision_positive"),
        CheckConstraint("progress_percent IS NULL OR (progress_percent >= 0 AND progress_percent <= 100)", name="ck_project_session_progress_range"),
        CheckConstraint("status IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'NEEDS_CHANGES')", name="ck_project_session_status"),
    )


class ProjectTask(Base):
    __tablename__ = "project_tasks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    assigned_to_student_id = Column(UUID(as_uuid=True), ForeignKey("students.id", ondelete="SET NULL"), index=True)
    created_by_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text)
    priority = Column(String(20), nullable=False, default="MEDIUM")
    status = Column(String(30), nullable=False, default="TODO", index=True)
    due_date = Column(Date)
    completed_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())

    project = relationship("Project", back_populates="tasks")
    assignee = relationship("Student")
    creator = relationship("User")

    __table_args__ = (
        CheckConstraint("priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')", name="ck_project_task_priority"),
        CheckConstraint("status IN ('TODO', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED')", name="ck_project_task_status"),
    )


class ProjectMilestone(Base):
    __tablename__ = "project_milestones"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text)
    due_date = Column(Date)
    completed_at = Column(DateTime(timezone=True))
    status = Column(String(30), nullable=False, default="PENDING")
    display_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    project = relationship("Project", back_populates="milestones")

    __table_args__ = (
        CheckConstraint("status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE')", name="ck_project_milestone_status"),
    )


class ProjectIssue(Base):
    __tablename__ = "project_issues"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    reported_by_student_id = Column(UUID(as_uuid=True), ForeignKey("students.id", ondelete="RESTRICT"), nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    solution = Column(Text)
    status = Column(String(30), nullable=False, default="OPEN")
    resolved_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())

    project = relationship("Project", back_populates="issues")
    reporter = relationship("Student")

    __table_args__ = (
        CheckConstraint("status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED')", name="ck_project_issue_status"),
    )


class ProjectResource(Base):
    __tablename__ = "project_resources"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    added_by_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    resource_type = Column(String(30), nullable=False, default="OTHER")
    title = Column(String(255), nullable=False)
    url = Column(String(2000), nullable=False)
    description = Column(Text)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    project = relationship("Project", back_populates="resources")
    added_by = relationship("User")

    __table_args__ = (
        CheckConstraint("resource_type IN ('GITHUB', 'DEPLOYMENT', 'DOCUMENTATION', 'DEMO', 'OTHER')", name="ck_project_resource_type"),
    )


class ProjectAttachment(Base):
    __tablename__ = "project_attachments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    session_id = Column(UUID(as_uuid=True), ForeignKey("project_sessions.id", ondelete="CASCADE"), index=True)
    uploaded_by_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False, unique=True)
    storage_path = Column(String(1000), nullable=False)
    content_type = Column(String(150))
    file_size = Column(Integer, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    project = relationship("Project", back_populates="attachments")
    session = relationship("ProjectSession", back_populates="attachments")
    uploader = relationship("User")

    __table_args__ = (
        CheckConstraint("file_size > 0", name="ck_project_attachment_size"),
    )


class ProjectReview(Base):
    __tablename__ = "project_reviews"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    session_id = Column(UUID(as_uuid=True), ForeignKey("project_sessions.id", ondelete="RESTRICT"), index=True)
    reviewer_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    revision_number = Column(Integer, nullable=False, default=1)
    marks_obtained = Column(Numeric(8, 2))
    max_marks = Column(Numeric(8, 2))
    feedback = Column(Text, nullable=False)
    decision = Column(String(30), nullable=False, default="NEEDS_CHANGES")
    reviewed_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    project = relationship("Project", back_populates="reviews")
    session = relationship("ProjectSession", back_populates="reviews")
    reviewer = relationship("User")

    __table_args__ = (
        CheckConstraint("revision_number > 0", name="ck_project_review_revision_positive"),
        CheckConstraint("marks_obtained IS NULL OR marks_obtained >= 0", name="ck_project_review_marks_nonnegative"),
        CheckConstraint("max_marks IS NULL OR max_marks > 0", name="ck_project_review_max_marks_positive"),
        CheckConstraint("marks_obtained IS NULL OR max_marks IS NULL OR marks_obtained <= max_marks", name="ck_project_review_marks_lte_max"),
        CheckConstraint("decision IN ('APPROVED', 'NEEDS_CHANGES', 'REJECTED', 'COMMENTED')", name="ck_project_review_decision"),
    )
