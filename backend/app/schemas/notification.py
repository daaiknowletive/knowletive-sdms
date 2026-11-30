
from datetime import datetime
from uuid import UUID
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


AnnouncementAudience = Literal["ALL", "FACULTY", "STUDENTS", "BATCH"]
AnnouncementStatus = Literal["DRAFT", "PUBLISHED", "ARCHIVED"]


# -------------------------
# Announcement Schemas
# -------------------------

class AnnouncementCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    message: str = Field(..., min_length=1)
    audience: AnnouncementAudience = "ALL"
    target_batch_id: UUID | None = None
    status: AnnouncementStatus = "DRAFT"

    @model_validator(mode="after")
    def validate_batch_target(self):
        if self.audience == "BATCH" and self.target_batch_id is None:
            raise ValueError("target_batch_id is required for BATCH audience")

        if self.audience != "BATCH" and self.target_batch_id is not None:
            raise ValueError("target_batch_id is only allowed for BATCH audience")

        return self


class AnnouncementUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    message: str | None = Field(default=None, min_length=1)
    audience: AnnouncementAudience | None = None
    target_batch_id: UUID | None = None


class AnnouncementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    message: str
    audience: str
    target_batch_id: UUID | None = None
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
