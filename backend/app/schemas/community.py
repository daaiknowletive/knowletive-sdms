
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


CommunityCategory = Literal[
    "JOB_OPPORTUNITIES",
    "INTERNSHIPS",
    "CAREER_GUIDANCE",
    "STUDY_MATERIALS",
    "CERTIFICATIONS",
    "WORKSHOPS_EVENTS",
    "TECHNICAL_UPDATES",
    "COLLEGE_ANNOUNCEMENTS",
    "OTHER",
]

CommunityVisibility = Literal["ALL", "BATCHES"]
CommunityPostStatus = Literal["DRAFT", "PUBLISHED", "ARCHIVED"]


class CommunityPostCreate(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    description: str = Field(min_length=1)
    category: CommunityCategory
    visibility: CommunityVisibility = "ALL"
    batch_ids: list[UUID] = Field(default_factory=list)
    status: CommunityPostStatus = "DRAFT"

    @model_validator(mode="after")
    def validate_visibility(self):
        if self.visibility == "BATCHES" and not self.batch_ids:
            raise ValueError(
                "Select at least one batch for batch-specific visibility."
            )

        if self.visibility == "ALL" and self.batch_ids:
            raise ValueError(
                "Batch IDs are not allowed when visibility is ALL."
            )

        if len(self.batch_ids) != len(set(self.batch_ids)):
            raise ValueError("Duplicate batch IDs are not allowed.")

        return self


class CommunityPostUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=255)
    description: str | None = Field(default=None, min_length=1)
    category: CommunityCategory | None = None
    visibility: CommunityVisibility | None = None
    batch_ids: list[UUID] | None = None


class CommunityPostStatusUpdate(BaseModel):
    status: CommunityPostStatus


class CommunityAttachmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    attachment_type: str
    original_filename: str
    content_type: str
    file_size: int
    created_at: datetime


class CommunityCommentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)
    parent_comment_id: UUID | None = None


class CommunityCommentUpdate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)



class CommunityCommentResponse(BaseModel):
    id: UUID
    post_id: UUID
    user_id: UUID
    user_name: str
    user_profile_pic_url: str | None = None
    parent_comment_id: UUID | None = None
    content: str
    is_deleted: bool
    created_at: datetime
    updated_at: datetime
    replies: list["CommunityCommentResponse"] = Field(
        default_factory=list
    )

class CommunityPostResponse(BaseModel):
    id: UUID
    author_id: UUID
    author_name: str
    author_profile_pic_url: str | None = None
    title: str
    description: str
    category: str
    visibility: str
    status: str
    published_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    batch_ids: list[UUID] = Field(default_factory=list)
    attachments: list[CommunityAttachmentResponse] = Field(
        default_factory=list
    )

    like_count: int = 0
    comment_count: int = 0
    is_liked: bool = False


class CommunityPostListResponse(BaseModel):
    items: list[CommunityPostResponse]
    total: int
    page: int
    page_size: int


class CommunityCommentListResponse(BaseModel):
    items: list[CommunityCommentResponse]
    total: int
