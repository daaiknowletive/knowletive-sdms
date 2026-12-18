from datetime import datetime
from uuid import UUID
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


AnnouncementAudience = Literal[
    "ALL",
    "FACULTY",
    "STUDENTS",
    "BATCH",
    "COURSE",
    "SELECTED_STUDENTS",
]
AnnouncementStatus = Literal["DRAFT", "PUBLISHED", "ARCHIVED"]
AnnouncementPriority = Literal["LOW", "NORMAL", "HIGH", "URGENT"]


def _validate_target_fields(
    *,
    audience: str,
    target_batch_id: UUID | None,
    target_course_id: UUID | None,
    target_student_ids: list[UUID],
) -> None:
    if audience == "BATCH":
        if target_batch_id is None:
            raise ValueError("target_batch_id is required for BATCH audience")
        if target_course_id is not None or target_student_ids:
            raise ValueError("Only target_batch_id is allowed for BATCH audience")
        return

    if audience == "COURSE":
        if target_course_id is None:
            raise ValueError("target_course_id is required for COURSE audience")
        if target_batch_id is not None or target_student_ids:
            raise ValueError("Only target_course_id is allowed for COURSE audience")
        return

    if audience == "SELECTED_STUDENTS":
        if not target_student_ids:
            raise ValueError("At least one student must be selected for SELECTED_STUDENTS audience")
        if target_batch_id is not None or target_course_id is not None:
            raise ValueError("Batch and course targets are not allowed for SELECTED_STUDENTS audience")
        return

    if target_batch_id is not None or target_course_id is not None or target_student_ids:
        raise ValueError(
            "Batch, course, and student targets are only allowed for targeted audiences"
        )


# -------------------------
# Announcement Schemas
# -------------------------

class AnnouncementCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    message: str = Field(..., min_length=1)
    audience: AnnouncementAudience = "ALL"
    category: str | None = Field(default="GENERAL", max_length=60)
    priority: AnnouncementPriority = "NORMAL"
    target_batch_id: UUID | None = None
    target_course_id: UUID | None = None
    target_student_ids: list[UUID] = Field(default_factory=list)
    status: AnnouncementStatus = "DRAFT"

    @model_validator(mode="after")
    def validate_targets(self):
        _validate_target_fields(
            audience=self.audience,
            target_batch_id=self.target_batch_id,
            target_course_id=self.target_course_id,
            target_student_ids=self.target_student_ids,
        )
        return self


class AnnouncementUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    message: str | None = Field(default=None, min_length=1)
    audience: AnnouncementAudience | None = None
    category: str | None = Field(default=None, max_length=60)
    priority: AnnouncementPriority | None = None
    target_batch_id: UUID | None = None
    target_course_id: UUID | None = None
    target_student_ids: list[UUID] | None = None


class AnnouncementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    message: str
    audience: str
    category: str | None = "GENERAL"
    priority: str = "NORMAL"
    target_batch_id: UUID | None = None
    target_course_id: UUID | None = None
    target_student_ids: list[UUID] = []
    status: str
    created_by: UUID
    created_at: datetime
    updated_at: datetime
    published_at: datetime | None = None


# -------------------------
# Notification Schemas
# -------------------------

class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID

    # Existing announcement notifications
    announcement_id: UUID | None = None

    # New Community Feed notifications
    community_post_id: UUID | None = None

    title: str
    message: str
    is_read: bool
    created_at: datetime
    read_at: datetime | None = None


class NotificationListResponse(BaseModel):
    items: list[NotificationResponse]
    total: int
    unread_count: int


class AnnouncementListResponse(BaseModel):
    items: list[AnnouncementResponse]
    total: int
