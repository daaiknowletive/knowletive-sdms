
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


# =========================================================
# STATUS CONSTANTS
# =========================================================

WORK_ASSIGNMENT_STATUSES = {
    "DRAFT",
    "PUBLISHED",
    "CLOSED",
    "ARCHIVED",
}

WORK_SUBMISSION_STATUSES = {
    "SUBMITTED",
    "EVALUATED",
    "RETURNED",
}


# =========================================================
# ASSIGNMENT SCHEMAS
# =========================================================

class WorkAssignmentCreate(BaseModel):
    batch_id: UUID

    title: str = Field(min_length=2, max_length=255)
    description: str | None = None
    instructions: str | None = None

    due_at: datetime | None = None

    max_marks: Decimal = Field(
        default=Decimal("100"),
        gt=0,
        max_digits=8,
        decimal_places=2,
    )

    allow_late_submissions: bool = True
    allow_resubmissions: bool = True

    status: str = "DRAFT"

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Assignment title cannot be empty.")

        return value

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str) -> str:
        value = value.upper()

        if value not in WORK_ASSIGNMENT_STATUSES:
            raise ValueError("Invalid assignment status.")

        return value


class WorkAssignmentUpdate(BaseModel):
    title: str | None = Field(
        default=None,
        min_length=2,
        max_length=255,
    )

    description: str | None = None
    instructions: str | None = None
    due_at: datetime | None = None

    max_marks: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=8,
        decimal_places=2,
    )

    allow_late_submissions: bool | None = None
    allow_resubmissions: bool | None = None

    status: str | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value):
        if value is not None:
            value = value.strip()

            if not value:
                raise ValueError("Assignment title cannot be empty.")

        return value

    @field_validator("status")
    @classmethod
    def validate_status(cls, value):
        if value is not None:
            value = value.upper()

            if value not in WORK_ASSIGNMENT_STATUSES:
                raise ValueError("Invalid assignment status.")

        return value


class WorkAssignmentAttachmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    assignment_id: UUID

    original_filename: str
    content_type: str | None = None
    file_size: int

    created_at: datetime


class WorkAssignmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    batch_id: UUID
    created_by: UUID

    title: str
    description: str | None = None
    instructions: str | None = None

    due_at: datetime | None = None
    max_marks: Decimal

    allow_late_submissions: bool
    allow_resubmissions: bool

    status: str
    published_at: datetime | None = None

    created_at: datetime
    updated_at: datetime

    attachments: list[WorkAssignmentAttachmentResponse] = Field(
        default_factory=list
    )

    # Student-specific submission status enrichment (populated for STUDENT requests)
    student_status: str | None = None
    latest_submission_id: UUID | None = None
    latest_attempt_number: int | None = None
    submitted_at: datetime | None = None
    latest_marks_obtained: Decimal | None = None
    latest_feedback: str | None = None
    latest_evaluated_at: datetime | None = None


# =========================================================
# STUDENT SUBMISSION SCHEMAS
# =========================================================

class WorkSubmissionCreate(BaseModel):
    submission_text: str | None = None

    @field_validator("submission_text")
    @classmethod
    def validate_submission_text(cls, value):
        if value is not None:
            value = value.strip()

        return value


# =========================================================
# SUBMISSION STUDENT INFORMATION
# =========================================================

class WorkSubmissionStudentUserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    full_name: str
    email: str


class WorkSubmissionStudentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    student_code: str
    roll_number: str | None = None
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None

    user: WorkSubmissionStudentUserResponse

    @model_validator(mode="after")
    def sync_profile_pic(self):
        if self.profile_pic_url is None and self.profile_photo_url is not None:
            self.profile_pic_url = self.profile_photo_url
        return self


# =========================================================
# SUBMISSION ATTACHMENT SCHEMAS
# =========================================================

class WorkSubmissionAttachmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    submission_id: UUID

    original_filename: str
    content_type: str | None = None
    file_size: int

    created_at: datetime


# =========================================================
# FACULTY EVALUATION REQUEST SCHEMA
# =========================================================

class WorkSubmissionEvaluation(BaseModel):
    """
    Request schema used when faculty evaluates a submission
    or creates a new evaluation revision.
    """

    marks_obtained: Decimal = Field(
        ge=0,
        max_digits=8,
        decimal_places=2,
    )

    feedback: str | None = None

    status: str = "EVALUATED"

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str) -> str:
        value = value.upper()

        if value not in {"EVALUATED", "RETURNED"}:
            raise ValueError(
                "Evaluation status must be EVALUATED or RETURNED."
            )

        return value


# =========================================================
# SAVED EVALUATION REVISION RESPONSE
# =========================================================

class WorkSubmissionEvaluationResponse(BaseModel):
    """
    One saved evaluation revision.

    Every revision is retained permanently as a separate record.
    """

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    submission_id: UUID

    revision_number: int

    marks_obtained: Decimal
    feedback: str | None = None

    evaluated_by: UUID
    evaluated_at: datetime


# =========================================================
# SUBMISSION RESPONSE
# =========================================================

class WorkSubmissionAssignmentSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    batch_id: UUID
    title: str
    description: str | None = None
    due_at: datetime | None = None
    max_marks: Decimal


class WorkSubmissionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    assignment_id: UUID
    student_id: UUID

    attempt_number: int

    submission_text: str | None = None

    submitted_at: datetime
    is_late: bool
    status: str

    # Latest evaluation snapshot
    marks_obtained: Decimal | None = None
    feedback: str | None = None

    evaluated_by: UUID | None = None
    evaluated_at: datetime | None = None

    # Related assignment details from DB relationship
    assignment: WorkSubmissionAssignmentSummaryResponse | None = None

    # Complete evaluation revision history
    evaluations: list[WorkSubmissionEvaluationResponse] = Field(
        default_factory=list
    )

    created_at: datetime
    updated_at: datetime

    attachments: list[WorkSubmissionAttachmentResponse] = Field(
        default_factory=list
    )


# =========================================================
# DETAILED SUBMISSION RESPONSE
# =========================================================

class WorkSubmissionDetailResponse(WorkSubmissionResponse):
    student: WorkSubmissionStudentResponse


# =========================================================
# PAGINATION SCHEMAS
# =========================================================

class WorkSubmissionListResponse(BaseModel):
    items: list[WorkSubmissionDetailResponse]
    total: int


class WorkSubmissionPaginationResponse(BaseModel):
    page: int
    page_size: int
    total: int
    total_pages: int


class WorkSubmissionPaginatedResponse(BaseModel):
    """
    Safe paginated response for faculty/admin submission listings.

    Explicit nested schemas prevent internal User fields such as password_hash,
    phone numbers, addresses, and emergency contacts from being serialized.
    """

    items: list[WorkSubmissionDetailResponse]
    pagination: WorkSubmissionPaginationResponse


class WorkAssignmentListResponse(BaseModel):
    items: list[WorkAssignmentResponse]
    total: int


class WorkAssignmentPaginatedResponse(BaseModel):
    items: list[WorkAssignmentResponse]
    pagination: WorkSubmissionPaginationResponse


# =========================================================
# STUDENT SUBMISSION HISTORY
# =========================================================

class WorkSubmissionHistoryResponse(BaseModel):
    assignment_id: UUID
    student_id: UUID

    attempts: list[WorkSubmissionResponse] = Field(
        default_factory=list
    )

    total_attempts: int


# =========================================================
# SUBMISSION RECEIPT & FACULTY STATUS SUMMARY SCHEMAS
# =========================================================

class WorkSubmissionReceiptResponse(BaseModel):
    submission_id: UUID
    assignment_id: UUID
    assignment_title: str
    due_at: datetime | None = None
    max_marks: Decimal

    batch_id: UUID
    batch_name: str
    batch_code: str | None = None

    student_id: UUID
    student_name: str
    student_email: str
    student_code: str
    roll_number: str | None = None
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None

    attempt_number: int
    submitted_at: datetime
    is_late: bool
    status: str
    submission_text: str | None = None

    uploaded_files: list[WorkSubmissionAttachmentResponse] = Field(
        default_factory=list
    )

    marks_obtained: Decimal | None = None
    feedback: str | None = None
    evaluated_at: datetime | None = None


class WorkAssignmentStudentStatusItem(BaseModel):
    student_id: UUID
    student_name: str
    student_code: str
    roll_number: str | None = None
    email: str
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None

    submission_status: str
    evaluation_status: str

    latest_submission_id: UUID | None = None
    attempt_number: int | None = None
    submitted_at: datetime | None = None
    is_late: bool | None = None
    submission_text: str | None = None
    attachments: list[WorkSubmissionAttachmentResponse] = Field(
        default_factory=list
    )
    marks_obtained: Decimal | None = None
    feedback: str | None = None
    evaluated_at: datetime | None = None


class WorkAssignmentStatusSummaryResponse(BaseModel):
    assignment_id: UUID
    assignment_title: str
    batch_id: UUID

    total_students_assigned: int
    submitted_students_count: int
    not_submitted_students_count: int
    pending_evaluation_count: int
    evaluated_submissions_count: int
    returned_submissions_count: int

    students: list[WorkAssignmentStudentStatusItem] = Field(
        default_factory=list
    )
