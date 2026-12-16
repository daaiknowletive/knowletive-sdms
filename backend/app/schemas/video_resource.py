from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


DEFAULT_VIDEO_CATEGORIES: list[str] = [
    "Python",
    "Django",
    "React",
    "Data Analytics",
    "Web Development",
    "Spoken English",
    "SQL",
    "Career & Placement",
    "General",
]

TargetScopeType = Literal["ALL", "BATCH", "STUDENT"]
VideoStatusType = Literal["DRAFT", "PUBLISHED"]
VideoPlatformType = Literal[
    "YOUTUBE",
    "YOUTUBE_SHORTS",
    "GOOGLE_DRIVE",
    "VIMEO",
    "OTHER",
]


class VideoBatchTag(BaseModel):
    id: UUID
    name: str
    code: str | None = None


class VideoStudentTag(BaseModel):
    id: UUID
    full_name: str
    student_code: str | None = None


class VideoStudentTargetOption(BaseModel):
    id: UUID
    full_name: str
    student_code: str | None = None
    batch_id: UUID | None = None
    batch_name: str | None = None


class VideoTargetOptionsResponse(BaseModel):
    batches: list[VideoBatchTag]
    students: list[VideoStudentTargetOption]
    categories: list[str]


class VideoPreviewParseRequest(BaseModel):
    video_url: str = Field(..., min_length=8, max_length=2000)


class VideoPreviewParseResponse(BaseModel):
    video_url: str
    platform: VideoPlatformType
    embed_url: str | None = None
    thumbnail_url: str | None = None


class VideoThumbnailUploadResponse(BaseModel):
    message: str
    thumbnail_url: str


class VideoResourceCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    video_url: str = Field(..., min_length=8, max_length=2000)
    thumbnail_url: str | None = Field(default=None, max_length=2000)
    category: str = Field(default="General", min_length=1, max_length=80)
    target_scope: TargetScopeType = "ALL"
    batch_ids: list[UUID] = Field(default_factory=list)
    student_ids: list[UUID] = Field(default_factory=list)
    status: VideoStatusType = "PUBLISHED"

    @field_validator("title", "category")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty.")
        return cleaned

    @field_validator("description", "thumbnail_url")
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class VideoResourceUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    video_url: str | None = Field(default=None, min_length=8, max_length=2000)
    thumbnail_url: str | None = Field(default=None, max_length=2000)
    category: str | None = Field(default=None, min_length=1, max_length=80)
    target_scope: TargetScopeType | None = None
    batch_ids: list[UUID] | None = None
    student_ids: list[UUID] | None = None
    status: VideoStatusType | None = None

    @field_validator("title", "category")
    @classmethod
    def _strip_optional_non_empty(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty.")
        return cleaned

    @field_validator("description", "thumbnail_url")
    @classmethod
    def _strip_nullable(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class VideoResourceResponse(BaseModel):
    id: UUID
    title: str
    description: str | None = None
    video_url: str
    embed_url: str | None = None
    thumbnail_url: str | None = None
    platform: VideoPlatformType
    category: str
    target_scope: TargetScopeType
    status: VideoStatusType
    posted_by: UUID
    faculty_name: str
    posted_by_role: str | None = None
    published_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    is_new: bool = False
    batch_ids: list[UUID] = Field(default_factory=list)
    student_ids: list[UUID] = Field(default_factory=list)
    batches: list[VideoBatchTag] = Field(default_factory=list)
    students: list[VideoStudentTag] = Field(default_factory=list)


class VideoResourceListResponse(BaseModel):
    items: list[VideoResourceResponse]
    total: int
    categories: list[str]
