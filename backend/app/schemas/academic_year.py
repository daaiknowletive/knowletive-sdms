
from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AcademicYearBase(BaseModel):
    name: str = Field(
        ...,
        min_length=3,
        max_length=30,
        description="Academic year name, e.g. 2026-2027",
    )
    start_date: date
    end_date: date

    @model_validator(mode="after")
    def validate_date_range(self):
        if self.end_date < self.start_date:
            raise ValueError("End date cannot be earlier than start date.")
        return self


class AcademicYearCreate(AcademicYearBase):
    is_current: bool = False


class AcademicYearUpdate(BaseModel):
    name: str | None = Field(
        default=None,
        min_length=3,
        max_length=30,
    )
    start_date: date | None = None
    end_date: date | None = None
    is_current: bool | None = None

    @model_validator(mode="after")
    def validate_date_range(self):
        if (
            self.start_date is not None
            and self.end_date is not None
            and self.end_date < self.start_date
        ):
            raise ValueError("End date cannot be earlier than start date.")
        return self


class AcademicYearRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    start_date: date
    end_date: date
    is_current: bool
    created_at: datetime


class AcademicYearListResponse(BaseModel):
    items: list[AcademicYearRead]
    total: int
    page: int
    page_size: int
    total_pages: int
