from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CourseCreate(BaseModel):
    code: str = Field(
        min_length=1,
        max_length=50,
    )

    name: str = Field(
        min_length=1,
        max_length=255,
    )

    description: str | None = None

    duration_months: int | None = Field(
        default=None,
        gt=0,
    )


class CourseUpdate(BaseModel):
    code: str | None = Field(
        default=None,
        min_length=1,
        max_length=50,
    )

    name: str | None = Field(
        default=None,
        min_length=1,
        max_length=255,
    )

    description: str | None = None

    duration_months: int | None = Field(
        default=None,
        gt=0,
    )

    is_active: bool | None = None


class CourseRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    description: str | None
    duration_months: int | None
    is_active: bool
    created_at: datetime


class CourseListResponse(BaseModel):
    items: list[CourseRead]
    total: int
    offset: int
    limit: int