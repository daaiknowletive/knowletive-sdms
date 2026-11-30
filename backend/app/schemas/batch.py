
from datetime import date, datetime
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)


class BatchCreate(BaseModel):
    course_id: UUID
    academic_year_id: UUID

    name: str = Field(min_length=3, max_length=150)
    code: str | None = Field(default=None, max_length=50)
    capacity: int | None = Field(default=None, gt=0)

    start_date: date | None = None
    end_date: date | None = None

    @model_validator(mode="after")
    def validate_dates(self):
        if (
            self.start_date
            and self.end_date
            and self.end_date < self.start_date
        ):
            raise ValueError(
                "End date cannot be earlier than start date."
            )

        return self


class BatchUpdate(BaseModel):
    course_id: UUID | None = None
    academic_year_id: UUID | None = None

    name: str | None = Field(
        default=None,
        min_length=3,
        max_length=150,
    )
    code: str | None = Field(default=None, max_length=50)
    capacity: int | None = Field(default=None, gt=0)

    start_date: date | None = None
    end_date: date | None = None
    is_active: bool | None = None

    @model_validator(mode="after")
    def validate_dates(self):
        if (
            self.start_date
            and self.end_date
            and self.end_date < self.start_date
        ):
            raise ValueError(
                "End date cannot be earlier than start date."
            )

        return self


class BatchRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    course_id: UUID
    academic_year_id: UUID

    name: str
    code: str | None
    capacity: int | None

    start_date: date | None
    end_date: date | None

    is_active: bool
    created_at: datetime


class BatchListResponse(BaseModel):
    items: list[BatchRead]
    total: int
    page: int
    page_size: int
    total_pages: int
