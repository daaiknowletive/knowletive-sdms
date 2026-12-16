
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


ISSUE_CATEGORIES = {
    "ACADEMIC",
    "ATTENDANCE",
    "ASSIGNMENT",
    "TECHNICAL",
    "FACULTY",
    "OTHER",
}

ISSUE_STATUSES = {
    "OPEN",
    "IN_PROGRESS",
    "RESOLVED",
    "CLOSED",
}

ISSUE_PRIORITIES = {
    "LOW",
    "NORMAL",
    "HIGH",
    "URGENT",
}


class StudentIssueCreate(BaseModel):
    category: str = Field(..., min_length=2, max_length=80)
    subject: str = Field(..., min_length=3, max_length=255)
    description: str = Field(..., min_length=10, max_length=5000)

    @field_validator("category")
    @classmethod
    def validate_category(cls, value):
        value = value.strip().upper()
        if value not in ISSUE_CATEGORIES:
            raise ValueError("Invalid issue category.")
        return value

    @field_validator("subject", "description")
    @classmethod
    def validate_text(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be empty.")
        return value


class StudentIssueMessageCreate(BaseModel):
    message: str = Field(..., min_length=1, max_length=5000)

    @field_validator("message")
    @classmethod
    def validate_message(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("Message cannot be empty.")
        return value


class StudentIssueStatusUpdate(BaseModel):
    status: str

    @field_validator("status")
    @classmethod
    def validate_status(cls, value):
        value = value.strip().upper()
        if value not in ISSUE_STATUSES:
            raise ValueError("Invalid issue status.")
        return value


class StudentIssuePriorityUpdate(BaseModel):
    priority: str

    @field_validator("priority")
    @classmethod
    def validate_priority(cls, value):
        value = value.strip().upper()
        if value not in ISSUE_PRIORITIES:
            raise ValueError("Invalid issue priority.")
        return value


class StudentIssueMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    issue_id: UUID
    sender_id: UUID
    message: str
    created_at: datetime
    sender_name: str
    sender_role: str
    sender_profile_pic_url: str | None = None


class StudentIssueResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    student_id: UUID
    batch_id: UUID
    category: str
    subject: str
    description: str
    status: str
    priority: str
    created_at: datetime
    updated_at: datetime
    student_name: str
    student_profile_pic_url: str | None = None
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None
    batch_name: str
    faculty_name: str


class StudentIssueDetailResponse(StudentIssueResponse):
    messages: list[StudentIssueMessageResponse] = Field(
        default_factory=list
    )


class StudentIssuePaginatedResponse(BaseModel):
    items: list[StudentIssueResponse]
    total: int
    page: int
    page_size: int
