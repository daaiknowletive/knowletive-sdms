from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


STUDY_MATERIAL_CATEGORIES = {
    "NOTES",
    "ASSIGNMENTS",
    "PRESENTATIONS",
    "PRACTICALS",
    "REFERENCE",
    "QUESTION_PAPERS",
    "OTHER",
}

STUDY_MATERIAL_STATUSES = {
    "DRAFT",
    "PUBLISHED",
    "ARCHIVED",
}

ALLOWED_SUBMISSION_EXTENSIONS = {
    ".pdf",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".ppt",
    ".pptx",
    ".zip",
    ".jpg",
    ".jpeg",
    ".png",
    ".txt",
    ".csv",
    ".webp",
}

DEFAULT_ASSIGNMENT_ALLOWED_FILE_TYPES = [
    ".pdf",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".ppt",
    ".pptx",
    ".zip",
    ".jpg",
    ".jpeg",
    ".png",
]

ASSIGNMENT_SUBMISSION_STATUSES = {
    "SUBMITTED",
    "UNDER_REVIEW",
    "EVALUATED",
    "RESUBMISSION_REQUIRED",
}

EVALUATION_ACTIONS = {
    "SAVE_DRAFT",
    "PUBLISH_EVALUATION",
    "REQUEST_RESUBMISSION",
    "UNDER_REVIEW",
}


class StudyMaterialCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None
    subject: str | None = Field(default=None, max_length=150)
    topic: str | None = Field(default=None, max_length=200)
    category: str = "NOTES"
    batch_ids: list[UUID] = Field(min_length=1)

    # Assignment-specific configuration
    issue_date: datetime | None = None
    submission_deadline: datetime | None = None
    max_marks: float | None = Field(default=None, gt=0, le=10000)
    allowed_file_types: list[str] | None = None
    max_submission_file_size_mb: int | None = Field(default=None, ge=1, le=25)
    allow_late_submission: bool = False
    allow_resubmission: bool = False


class StudyMaterialUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    subject: str | None = Field(default=None, max_length=150)
    topic: str | None = Field(default=None, max_length=200)
    category: str | None = None
    batch_ids: list[UUID] | None = None

    # Assignment-specific configuration
    issue_date: datetime | None = None
    submission_deadline: datetime | None = None
    max_marks: float | None = Field(default=None, gt=0, le=10000)
    allowed_file_types: list[str] | None = None
    max_submission_file_size_mb: int | None = Field(default=None, ge=1, le=25)
    allow_late_submission: bool | None = None
    allow_resubmission: bool | None = None


class StudyMaterialStatusUpdate(BaseModel):
    status: str


class AssignmentSubmissionFileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    original_filename: str
    file_extension: str
    file_size: int
    mime_type: str | None = None
    uploaded_at: datetime


class StudentSubmissionSummaryResponse(BaseModel):
    submission_id: UUID
    attempt_number: int
    submission_status: str
    display_status: str
    submitted_at: datetime
    is_late: bool = False
    marks_obtained: float | None = None
    faculty_feedback: str | None = None
    evaluated_at: datetime | None = None
    resubmission_requested: bool = False
    can_submit: bool = False
    total_attempts: int = 1
    files: list[AssignmentSubmissionFileResponse] = Field(default_factory=list)


class StudyMaterialResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    description: str | None = None
    subject: str | None = None
    topic: str | None = None
    category: str
    status: str

    original_filename: str
    content_type: str | None = None
    file_extension: str
    file_size: int

    download_count: int
    uploaded_by: UUID
    created_at: datetime
    updated_at: datetime
    published_at: datetime | None = None

    batch_ids: list[UUID] = Field(default_factory=list)
    batch_names: list[str] = Field(default_factory=list)
    uploader_name: str | None = None

    # Assignment-specific fields
    issue_date: datetime | None = None
    submission_deadline: datetime | None = None
    max_marks: float | None = None
    allowed_file_types: list[str] = Field(default_factory=list)
    max_submission_file_size_mb: int | None = None
    allow_late_submission: bool = False
    allow_resubmission: bool = False

    # Student / Faculty enrichment
    student_submission: StudentSubmissionSummaryResponse | None = None
    can_submit: bool | None = None
    submission_block_reason: str | None = None
    submission_count: int = 0


class StudyMaterialListResponse(BaseModel):
    items: list[StudyMaterialResponse]
    total: int
    page: int
    page_size: int


class AssignmentSubmissionResponse(BaseModel):
    id: UUID
    assignment_id: UUID
    student_id: UUID
    student_profile_pic_url: str | None = None
    profile_pic_url: str | None = None
    attempt_number: int
    submission_comments: str | None = None
    submission_status: str
    display_status: str
    submitted_at: datetime
    is_late: bool = False
    marks_obtained: float | None = None
    faculty_feedback: str | None = None
    evaluated_by: UUID | None = None
    evaluator_name: str | None = None
    evaluated_at: datetime | None = None
    resubmission_requested: bool = False
    files: list[AssignmentSubmissionFileResponse] = Field(default_factory=list)


class FacultyAssignmentSubmissionResponse(AssignmentSubmissionResponse):
    is_evaluation_draft: bool = False
    draft_marks_obtained: float | None = None
    draft_faculty_feedback: str | None = None


class StudentAssignmentHistoryResponse(BaseModel):
    assignment: StudyMaterialResponse
    can_submit: bool
    submission_block_reason: str | None = None
    attempts: list[AssignmentSubmissionResponse] = Field(default_factory=list)


class AssignmentEvaluationRequest(BaseModel):
    action: str = Field(min_length=1, max_length=40)
    marks_obtained: float | None = Field(default=None, ge=0, le=10000)
    faculty_feedback: str | None = Field(default=None, max_length=5000)


class AssignmentSubmissionBatchOption(BaseModel):
    id: UUID
    name: str


class AssignmentSubmissionSummaryStats(BaseModel):
    total_assigned: int = 0
    total_submitted: int = 0
    not_submitted: int = 0
    under_review: int = 0
    evaluated: int = 0
    late_submissions: int = 0
    resubmission_required: int = 0


class AssignmentSubmissionRosterItemResponse(BaseModel):
    student_id: UUID
    student_code: str | None = None
    student_name: str
    student_email: str | None = None
    student_profile_pic_url: str | None = None
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None
    batch_id: UUID
    batch_name: str
    latest_submission_id: UUID | None = None
    attempt_number: int | None = None
    total_attempts: int = 0
    status: str
    display_status: str
    submitted_at: datetime | None = None
    is_late: bool = False
    marks_obtained: float | None = None
    faculty_feedback: str | None = None
    is_evaluation_draft: bool = False
    draft_marks_obtained: float | None = None
    draft_faculty_feedback: str | None = None
    evaluated_at: datetime | None = None
    submission_comments: str | None = None
    files: list[AssignmentSubmissionFileResponse] = Field(default_factory=list)
    attempts: list[FacultyAssignmentSubmissionResponse] = Field(default_factory=list)


class AssignmentSubmissionOverviewResponse(BaseModel):
    assignment: StudyMaterialResponse
    summary: AssignmentSubmissionSummaryStats
    batches: list[AssignmentSubmissionBatchOption] = Field(default_factory=list)
    items: list[AssignmentSubmissionRosterItemResponse] = Field(default_factory=list)


class StudentSubmissionCommentRequest(BaseModel):
    comment: str = Field(min_length=1, max_length=2000)


class StudyMaterialNotificationItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    material_id: UUID
    submission_id: UUID | None = None
    category: str
    event_type: str
    title: str
    message: str
    material_title: str
    subject: str | None = None
    topic: str | None = None
    batch_id: UUID | None = None
    is_read: bool
    created_at: datetime
    read_at: datetime | None = None


class StudyMaterialNotificationSummaryResponse(BaseModel):
    counts: dict[str, int]
    total_unread: int


class StudyMaterialNotificationListResponse(BaseModel):
    items: list[StudyMaterialNotificationItem] = Field(default_factory=list)
    counts: dict[str, int]
    total_unread: int


class StudyMaterialNotificationMarkReadRequest(BaseModel):
    notification_id: UUID | None = None
    material_id: UUID | None = None
    category: str | None = None
    mark_all: bool = False


class StudentAssignmentProgressResponse(BaseModel):
    submittedAssignments: int = 0
    totalAssignments: int = 0
    pendingAssignments: int = 0
    progressPercent: float = 0.0
