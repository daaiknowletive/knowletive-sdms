
from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.students import StudentRead


# ============================================================
# FACULTY SCHEMAS
# ============================================================

class FacultyCreate(BaseModel):
    user_id: UUID
    employee_code: str = Field(min_length=1, max_length=50)
    designation: str | None = Field(default=None, max_length=150)
    department: str | None = Field(default=None, max_length=150)
    phone: str | None = Field(default=None, max_length=30)
    date_of_joining: date | None = None


class FacultyUpdate(BaseModel):
    employee_code: str | None = Field(
        default=None, min_length=1, max_length=50
    )
    designation: str | None = Field(default=None, max_length=150)
    department: str | None = Field(default=None, max_length=150)
    phone: str | None = Field(default=None, max_length=30)
    date_of_joining: date | None = None
    is_active: bool | None = None


class FacultyUserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    email: str
    is_active: bool
    is_verified: bool


class FacultyRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    employee_code: str
    designation: str | None
    department: str | None
    phone: str | None
    date_of_joining: date | None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    user: FacultyUserRead


class FacultyListResponse(BaseModel):
    items: list[FacultyRead]
    total: int
    offset: int
    limit: int


class AvailableFacultyUserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    email: str
    is_active: bool
    is_verified: bool


class AvailableFacultyUsersResponse(BaseModel):
    items: list[AvailableFacultyUserRead]
    total: int
    offset: int
    limit: int


# ============================================================
# FACULTY BATCH ASSIGNMENT SCHEMAS
# ============================================================

class FacultyBatchAssignmentCreate(BaseModel):
    batch_id: UUID
    assigned_from: date | None = None
    assigned_until: date | None = None

    @model_validator(mode="after")
    def validate_assignment_dates(self):
        if (
            self.assigned_from
            and self.assigned_until
            and self.assigned_until < self.assigned_from
        ):
            raise ValueError(
                "Assignment end date cannot be earlier than start date."
            )
        return self


class FacultyBatchAssignmentUpdate(BaseModel):
    assigned_from: date | None = None
    assigned_until: date | None = None
    is_active: bool | None = None

    @model_validator(mode="after")
    def validate_assignment_dates(self):
        if (
            self.assigned_from
            and self.assigned_until
            and self.assigned_until < self.assigned_from
        ):
            raise ValueError(
                "Assignment end date cannot be earlier than start date."
            )
        return self


class FacultyBatchAssignmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    faculty_id: UUID
    batch_id: UUID
    assigned_from: date | None
    assigned_until: date | None
    is_active: bool
    created_at: datetime


class FacultyBatchAssignmentListResponse(BaseModel):
    items: list[FacultyBatchAssignmentRead]
    total: int


# ============================================================
# COLLEGE FACULTY - BATCH-WISE READ-ONLY OVERVIEW
# ============================================================

class CollegeFacultyBatchOverviewItem(BaseModel):
    """One authorized batch with its active faculty and enrolled students."""

    model_config = ConfigDict(from_attributes=True)

    batch_id: UUID
    batch_name: str
    batch_code: str | None = None
    is_active: bool
    faculty_count: int
    student_count: int
    faculty: list[FacultyRead]
    students: list[StudentRead]


class CollegeFacultyBatchOverviewResponse(BaseModel):
    """Batch-wise overview limited to batches authorized for the user."""

    items: list[CollegeFacultyBatchOverviewItem]
    total: int
