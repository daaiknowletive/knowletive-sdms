
from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


# =========================================================
# ALLOWED VALUES
# =========================================================

PROJECT_TYPES = {"INDIVIDUAL", "GROUP"}

PROJECT_STATUSES = {
    "PROPOSED",
    "PENDING_APPROVAL",
    "ACTIVE",
    "ON_HOLD",
    "COMPLETED",
    "REJECTED",
    "ARCHIVED",
}

PROJECT_SESSION_STATUSES = {
    "SUBMITTED",
    "UNDER_REVIEW",
    "APPROVED",
    "NEEDS_CHANGES",
}

PROJECT_MEMBER_ROLES = {"LEAD", "MEMBER"}

TASK_PRIORITIES = {"LOW", "MEDIUM", "HIGH", "URGENT"}

TASK_STATUSES = {"TODO", "IN_PROGRESS", "BLOCKED", "COMPLETED"}

MILESTONE_STATUSES = {
    "PENDING",
    "IN_PROGRESS",
    "COMPLETED",
    "OVERDUE",
}

ISSUE_STATUSES = {"OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"}

RESOURCE_TYPES = {
    "GITHUB",
    "DEPLOYMENT",
    "DOCUMENTATION",
    "DEMO",
    "OTHER",
}

REVIEW_DECISIONS = {
    "APPROVED",
    "NEEDS_CHANGES",
    "REJECTED",
    "COMMENTED",
}


# =========================================================
# COMMON VALIDATION
# =========================================================

def normalize_choice(value: str, allowed: set[str]) -> str:
    value = value.strip().upper()

    if value not in allowed:
        raise ValueError(f"Invalid value: {value}")

    return value


def validate_http_url(value: str) -> str:
    value = value.strip()

    if not value.startswith(("https://", "http://")):
        raise ValueError("URL must start with https:// or http://")

    return value


# =========================================================
# PROJECT MEMBER SCHEMAS
# =========================================================

class ProjectMemberCreate(BaseModel):
    student_id: UUID
    member_role: str = "MEMBER"

    @field_validator("member_role")
    @classmethod
    def validate_member_role(cls, value: str) -> str:
        return normalize_choice(value, PROJECT_MEMBER_ROLES)


class ProjectMemberUserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    full_name: str
    email: str


class ProjectMemberResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    student_id: UUID
    member_role: str
    is_lead: bool
    joined_at: datetime
    left_at: datetime | None = None
    full_name: str | None = None
    student_code: str | None = None
    roll_number: str | None = None
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None

    @model_validator(mode="before")
    @classmethod
    def populate_student_identity(cls, value):
        if isinstance(value, dict):
            return value
        student = getattr(value, "student", None)
        user = getattr(student, "user", None) if student else None
        photo_url = getattr(student, "profile_photo_url", None) if student else None
        return {
            "id": value.id,
            "project_id": value.project_id,
            "student_id": value.student_id,
            "member_role": value.member_role,
            "is_lead": value.is_lead,
            "joined_at": value.joined_at,
            "left_at": value.left_at,
            "full_name": getattr(user, "full_name", None),
            "student_code": getattr(student, "student_code", None),
            "roll_number": getattr(student, "roll_number", None),
            "profile_photo_url": photo_url,
            "profile_pic_url": photo_url,
        }


# =========================================================
# PROJECT CREATE / UPDATE
# =========================================================

class ProjectCreate(BaseModel):
    batch_id: UUID
    guide_faculty_id: UUID | None = None

    title: str = Field(min_length=2, max_length=255)
    description: str | None = None
    objectives: str | None = None
    expected_outcome: str | None = None

    project_type: str = "INDIVIDUAL"
    technology_stack: str | None = None

    start_date: date
    expected_end_date: date

    members: list[ProjectMemberCreate] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Project title cannot be empty.")

        return value

    @field_validator("project_type")
    @classmethod
    def validate_project_type(cls, value: str) -> str:
        return normalize_choice(value, PROJECT_TYPES)

    @model_validator(mode="after")
    def validate_dates_and_members(self):
        if self.expected_end_date < self.start_date:
            raise ValueError(
                "Expected end date cannot be before start date."
            )

        student_ids = [member.student_id for member in self.members]

        if len(student_ids) != len(set(student_ids)):
            raise ValueError("Duplicate project members are not allowed.")

        if self.project_type == "INDIVIDUAL" and len(self.members) > 1:
            raise ValueError(
                "An individual project can have only one student member."
            )

        return self


class ProjectUpdate(BaseModel):
    guide_faculty_id: UUID | None = None

    title: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = None
    objectives: str | None = None
    expected_outcome: str | None = None
    technology_stack: str | None = None

    start_date: date | None = None
    expected_end_date: date | None = None
    actual_end_date: date | None = None

    status: str | None = None
    progress_percent: int | None = Field(default=None, ge=0, le=100)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value):
        if value is not None:
            value = value.strip()
            if not value:
                raise ValueError("Project title cannot be empty.")
        return value

    @field_validator("status")
    @classmethod
    def validate_status(cls, value):
        if value is not None:
            value = normalize_choice(value, PROJECT_STATUSES)
        return value

    @model_validator(mode="after")
    def validate_dates(self):
        if (
            self.start_date is not None
            and self.expected_end_date is not None
            and self.expected_end_date < self.start_date
        ):
            raise ValueError(
                "Expected end date cannot be before start date."
            )
        return self


# =========================================================
# PROJECT RESPONSE
# =========================================================

class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    batch_id: UUID
    created_by: UUID
    guide_faculty_id: UUID | None = None

    title: str
    description: str | None = None
    objectives: str | None = None
    expected_outcome: str | None = None

    project_type: str
    technology_stack: str | None = None

    start_date: date
    expected_end_date: date
    actual_end_date: date | None = None

    progress_percent: int
    status: str

    created_at: datetime
    updated_at: datetime


class ProjectDetailResponse(ProjectResponse):
    members: list[ProjectMemberResponse] = Field(default_factory=list)


class ProjectListResponse(BaseModel):
    items: list[ProjectResponse]
    total: int


# =========================================================
# DAILY PROJECT SESSION
# =========================================================

class ProjectSessionCreate(BaseModel):
    session_date: date

    title: str = Field(min_length=2, max_length=255)
    work_done: str = Field(min_length=1)

    prompt_or_task: str | None = None
    response_or_result: str | None = None

    progress_percent: int = Field(ge=0, le=100)

    issues_faced: str | None = None
    solutions_applied: str | None = None
    next_day_plan: str | None = None

    @field_validator("title", "work_done")
    @classmethod
    def validate_required_text(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("This field cannot be empty.")

        return value


class ProjectSessionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=255)
    work_done: str | None = None
    prompt_or_task: str | None = None
    response_or_result: str | None = None
    progress_percent: int | None = Field(default=None, ge=0, le=100)
    issues_faced: str | None = None
    solutions_applied: str | None = None
    next_day_plan: str | None = None

    @field_validator("title", "work_done")
    @classmethod
    def validate_optional_text(cls, value):
        if value is not None:
            value = value.strip()
            if not value:
                raise ValueError("This field cannot be empty.")
        return value


class ProjectSessionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    submitted_by_student_id: UUID
    full_name: str | None = None
    student_code: str | None = None
    roll_number: str | None = None

    session_date: date
    revision_number: int

    title: str
    work_done: str
    prompt_or_task: str | None = None
    response_or_result: str | None = None

    progress_percent: int
    issues_faced: str | None = None
    solutions_applied: str | None = None
    next_day_plan: str | None = None

    status: str
    submitted_at: datetime
    reviews: list["ProjectReviewResponse"] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def populate_student_identity(cls, value):
        if isinstance(value, dict):
            return value
        student = getattr(value, "submitted_by", None)
        user = getattr(student, "user", None) if student else None
        return {
            "id": value.id,
            "project_id": value.project_id,
            "submitted_by_student_id": value.submitted_by_student_id,
            "full_name": getattr(user, "full_name", None),
            "student_code": getattr(student, "student_code", None),
            "roll_number": getattr(student, "roll_number", None),
            "session_date": value.session_date,
            "revision_number": value.revision_number,
            "title": value.title,
            "work_done": value.work_done,
            "prompt_or_task": value.prompt_or_task,
            "response_or_result": value.response_or_result,
            "progress_percent": value.progress_percent,
            "issues_faced": value.issues_faced,
            "solutions_applied": value.solutions_applied,
            "next_day_plan": value.next_day_plan,
            "status": value.status,
            "submitted_at": value.submitted_at,
            "reviews": getattr(value, "reviews", []),
        }


# =========================================================
# PROJECT TASKS
# =========================================================

class ProjectTaskCreate(BaseModel):
    assigned_to_student_id: UUID | None = None

    title: str = Field(min_length=2, max_length=255)
    description: str | None = None

    priority: str = "MEDIUM"
    status: str = "TODO"

    due_date: date | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Task title cannot be empty.")
        return value

    @field_validator("priority")
    @classmethod
    def validate_priority(cls, value: str) -> str:
        return normalize_choice(value, TASK_PRIORITIES)

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str) -> str:
        return normalize_choice(value, TASK_STATUSES)


class ProjectTaskUpdate(BaseModel):
    assigned_to_student_id: UUID | None = None
    title: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = None
    priority: str | None = None
    status: str | None = None
    due_date: date | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value):
        if value is not None:
            value = value.strip()
            if not value:
                raise ValueError("Task title cannot be empty.")
        return value

    @field_validator("priority")
    @classmethod
    def validate_priority(cls, value):
        if value is not None:
            value = normalize_choice(value, TASK_PRIORITIES)
        return value

    @field_validator("status")
    @classmethod
    def validate_status(cls, value):
        if value is not None:
            value = normalize_choice(value, TASK_STATUSES)
        return value


class ProjectTaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    assigned_to_student_id: UUID | None = None
    created_by_user_id: UUID

    title: str
    description: str | None = None
    priority: str
    status: str

    due_date: date | None = None
    completed_at: datetime | None = None

    created_at: datetime
    updated_at: datetime


# =========================================================
# PROJECT MILESTONES
# =========================================================

class ProjectMilestoneCreate(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    description: str | None = None
    due_date: date | None = None
    display_order: int = Field(default=0, ge=0)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Milestone title cannot be empty.")
        return value


class ProjectMilestoneUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = None
    due_date: date | None = None
    status: str | None = None
    display_order: int | None = Field(default=None, ge=0)

    @field_validator("status")
    @classmethod
    def validate_status(cls, value):
        if value is not None:
            value = normalize_choice(value, MILESTONE_STATUSES)
        return value


class ProjectMilestoneResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    title: str
    description: str | None = None

    due_date: date | None = None
    completed_at: datetime | None = None

    status: str
    display_order: int
    created_at: datetime


# =========================================================
# PROJECT ISSUES
# =========================================================

class ProjectIssueCreate(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    description: str = Field(min_length=1)
    solution: str | None = None

    @field_validator("title", "description")
    @classmethod
    def validate_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be empty.")
        return value


class ProjectIssueUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = None
    solution: str | None = None
    status: str | None = None

    @field_validator("status")
    @classmethod
    def validate_status(cls, value):
        if value is not None:
            value = normalize_choice(value, ISSUE_STATUSES)
        return value


class ProjectIssueResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    reported_by_student_id: UUID

    title: str
    description: str
    solution: str | None = None

    status: str
    resolved_at: datetime | None = None

    created_at: datetime
    updated_at: datetime


# =========================================================
# PROJECT RESOURCE LINKS
# =========================================================

class ProjectResourceCreate(BaseModel):
    resource_type: str
    title: str = Field(min_length=2, max_length=255)
    url: str = Field(min_length=8, max_length=2048)
    description: str | None = None

    @field_validator("resource_type")
    @classmethod
    def validate_resource_type(cls, value: str) -> str:
        return normalize_choice(value, RESOURCE_TYPES)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Resource title cannot be empty.")
        return value

    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        return validate_http_url(value)


class ProjectResourceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    added_by_user_id: UUID

    resource_type: str
    title: str
    url: str
    description: str | None = None

    created_at: datetime


# =========================================================
# PROJECT ATTACHMENTS
# =========================================================

class ProjectAttachmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    session_id: UUID | None = None
    uploaded_by_user_id: UUID

    original_filename: str
    content_type: str | None = None
    file_size: int

    created_at: datetime


# =========================================================
# FACULTY PROJECT REVIEWS
# =========================================================

class ProjectReviewCreate(BaseModel):
    session_id: UUID | None = None

    marks_obtained: Decimal | None = Field(
        default=None,
        ge=0,
        max_digits=8,
        decimal_places=2,
    )

    max_marks: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=8,
        decimal_places=2,
    )

    feedback: str = Field(min_length=1)
    decision: str = "COMMENTED"

    @field_validator("decision")
    @classmethod
    def validate_decision(cls, value: str) -> str:
        return normalize_choice(value, REVIEW_DECISIONS)

    @model_validator(mode="after")
    def validate_marks(self):
        if self.marks_obtained is not None and self.max_marks is None:
            raise ValueError(
                "Maximum marks are required when marks are provided."
            )

        if (
            self.marks_obtained is not None
            and self.max_marks is not None
            and self.marks_obtained > self.max_marks
        ):
            raise ValueError("Marks obtained cannot exceed maximum marks.")

        return self


class ProjectReviewResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    session_id: UUID | None = None
    reviewer_user_id: UUID

    revision_number: int

    marks_obtained: Decimal | None = None
    max_marks: Decimal | None = None

    feedback: str | None = None
    decision: str

    reviewed_at: datetime


# =========================================================
# PROJECT DASHBOARD / PAGINATION
# =========================================================

class ProjectDashboardResponse(BaseModel):
    project: ProjectDetailResponse

    sessions: list[ProjectSessionResponse] = Field(default_factory=list)
    tasks: list[ProjectTaskResponse] = Field(default_factory=list)
    milestones: list[ProjectMilestoneResponse] = Field(default_factory=list)
    issues: list[ProjectIssueResponse] = Field(default_factory=list)
    resources: list[ProjectResourceResponse] = Field(default_factory=list)
    attachments: list[ProjectAttachmentResponse] = Field(default_factory=list)
    reviews: list[ProjectReviewResponse] = Field(default_factory=list)


class ProjectPaginationResponse(BaseModel):
    page: int
    page_size: int
    total: int
    total_pages: int


class ProjectPaginatedResponse(BaseModel):
    items: list[ProjectDetailResponse]
    pagination: ProjectPaginationResponse


# =========================================================
# SUPER ADMIN PROJECT MONITORING DASHBOARD
# =========================================================

class ProjectMonitoringSummary(BaseModel):
    total_projects: int = 0
    active_projects: int = 0
    completed_projects: int = 0
    on_hold_projects: int = 0
    total_student_memberships: int = 0
    total_daily_submissions: int = 0
    total_faculty_reviews: int = 0
    average_progress: Decimal = Decimal("0.00")


class ProjectMonitoringItem(BaseModel):
    id: UUID
    title: str
    project_type: str
    status: str
    progress_percent: Decimal

    batch_id: UUID
    batch_name: str
    academic_year_id: UUID
    academic_year_name: str

    guide_faculty_id: UUID | None = None
    guide_faculty_name: str | None = None

    student_count: int = 0
    submission_count: int = 0
    review_count: int = 0

    start_date: date
    expected_end_date: date
    actual_end_date: date | None = None


class ProjectMonitoringFilterOption(BaseModel):
    id: UUID
    name: str


class ProjectMonitoringFilters(BaseModel):
    academic_years: list[ProjectMonitoringFilterOption] = Field(
        default_factory=list
    )
    batches: list[ProjectMonitoringFilterOption] = Field(
        default_factory=list
    )
    faculty: list[ProjectMonitoringFilterOption] = Field(
        default_factory=list
    )


class ProjectMonitoringResponse(BaseModel):
    summary: ProjectMonitoringSummary
    projects: list[ProjectMonitoringItem] = Field(
        default_factory=list
    )
    pagination: ProjectPaginationResponse
    filters: ProjectMonitoringFilters


class ProjectSessionPaginatedResponse(BaseModel):
    items: list[ProjectSessionResponse]
    pagination: ProjectPaginationResponse


class ProjectEligibleBatchResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    code: str | None = None
    course_name: str
    academic_year_name: str
    start_date: date | None = None
    end_date: date | None = None


class ProjectEligibleStudentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    student_code: str
    roll_number: str | None = None
    full_name: str
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None


class ProjectEligibleStudentsResponse(BaseModel):
    batch_id: UUID
    items: list[ProjectEligibleStudentResponse]
    total: int


# Resolve the forward reference used by ProjectSessionResponse.reviews.
ProjectSessionResponse.model_rebuild()
