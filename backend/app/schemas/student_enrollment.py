
from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StudentEnrollmentCreate(BaseModel):
    student_id: UUID
    academic_year_id: UUID
    batch_id: UUID

    enrollment_date: date
    start_date: date | None = None
    end_date: date | None = None

    status: str = Field(default="ACTIVE", min_length=1, max_length=30)
    remarks: str | None = None

    @model_validator(mode="after")
    def validate_dates(self):
        if (
            self.start_date is not None
            and self.end_date is not None
            and self.end_date < self.start_date
        ):
            raise ValueError("End date cannot be earlier than start date.")

        return self


class StudentEnrollmentUpdate(BaseModel):
    enrollment_date: date | None = None
    start_date: date | None = None
    end_date: date | None = None
    status: str | None = Field(default=None, min_length=1, max_length=30)
    remarks: str | None = None

    @model_validator(mode="after")
    def validate_dates(self):
        if (
            self.start_date is not None
            and self.end_date is not None
            and self.end_date < self.start_date
        ):
            raise ValueError("End date cannot be earlier than start date.")

        return self


class StudentEnrollmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    student_id: UUID
    academic_year_id: UUID
    batch_id: UUID

    enrollment_date: date
    start_date: date | None
    end_date: date | None

    status: str
    remarks: str | None
    created_at: datetime


class StudentEnrollmentListResponse(BaseModel):
    items: list[StudentEnrollmentRead]
    total: int
    page: int
    page_size: int
    total_pages: int
