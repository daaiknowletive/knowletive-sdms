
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


class StudyMaterialCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = None
    subject: str | None = Field(default=None, max_length=150)
    topic: str | None = Field(default=None, max_length=200)
    category: str = "NOTES"
    batch_ids: list[UUID] = Field(min_length=1)


class StudyMaterialUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    subject: str | None = Field(default=None, max_length=150)
    topic: str | None = Field(default=None, max_length=200)
    category: str | None = None
    batch_ids: list[UUID] | None = None


class StudyMaterialStatusUpdate(BaseModel):
    status: str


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


class StudyMaterialListResponse(BaseModel):
    items: list[StudyMaterialResponse]
    total: int
    page: int
    page_size: int
