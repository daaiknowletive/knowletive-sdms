from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


StudentSidebarModule = Literal[
    "study-materials",
    "spoken-english",
    "academic-scoring",
    "project-development",
    "report-issue",
    "faculty-communication",
    "submissions",
    "daily-work-submissions",
    "announcements",
    "community-feed",
]


class SidebarBadgesResponse(BaseModel):
    success: bool = True
    counts: dict[str, int]
    total_unread: int


class MarkModuleReadRequest(BaseModel):
    module: StudentSidebarModule


class MarkModuleReadResponse(BaseModel):
    success: bool = True
    module: str
    unread_count: int = 0
    total_unread: int


class StudentNotificationItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    student_id: UUID | None = None
    module_slug: str | None = None
    notification_type: str | None = None
    title: str
    message: str
    reference_id: UUID | None = None
    reference_type: str | None = None
    is_read: bool
    created_at: datetime
    read_at: datetime | None = None


class StudentNotificationListResponse(BaseModel):
    success: bool = True
    items: list[StudentNotificationItem]
    total: int
    unread_count: int
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class MarkAllReadResponse(BaseModel):
    success: bool = True
    message: str
    updated_count: int
    total_unread: int = 0
