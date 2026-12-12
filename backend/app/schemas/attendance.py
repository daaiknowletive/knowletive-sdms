from datetime import date, datetime
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)

from app.models.attendance import AttendanceStatus


# --------------------------------------------------
# Mark Attendance for Individual Student
# --------------------------------------------------

class AttendanceRecordCreate(BaseModel):
    student_id: UUID

    status: AttendanceStatus

    late_minutes: int | None = Field(
        default=None,
        ge=0,
    )

    remarks: str | None = Field(
        default=None,
        max_length=1000,
    )

    @model_validator(mode="after")
    def validate_late_minutes(self):
        if (
            self.status == AttendanceStatus.LATE
            and self.late_minutes is None
        ):
            raise ValueError(
                "Late minutes are required when status is LATE."
            )

        if (
            self.status != AttendanceStatus.LATE
            and self.late_minutes is not None
        ):
            raise ValueError(
                "Late minutes are only allowed for LATE status."
            )

        return self


# --------------------------------------------------
# Submit Attendance for Entire Batch
# --------------------------------------------------

class AttendanceCreate(BaseModel):
    batch_id: UUID

    attendance_date: date

    remarks: str | None = Field(
        default=None,
        max_length=2000,
    )

    is_submitted: bool = True

    records: list[AttendanceRecordCreate] = Field(
        min_length=1,
    )

    @model_validator(mode="after")
    def validate_unique_students(self):
        student_ids = [
            record.student_id
            for record in self.records
        ]

        if len(student_ids) != len(set(student_ids)):
            raise ValueError(
                "Duplicate student IDs are not allowed."
            )

        return self


# --------------------------------------------------
# Update Attendance
# --------------------------------------------------

class AttendanceUpdate(BaseModel):
    remarks: str | None = Field(
        default=None,
        max_length=2000,
    )

    is_submitted: bool = True

    records: list[AttendanceRecordCreate] = Field(
        min_length=1,
    )

    @model_validator(mode="after")
    def validate_unique_students(self):
        student_ids = [
            record.student_id
            for record in self.records
        ]

        if len(student_ids) != len(set(student_ids)):
            raise ValueError(
                "Duplicate student IDs are not allowed."
            )

        return self


# --------------------------------------------------
# Attendance Record Response
# --------------------------------------------------

class AttendanceRecordRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    session_id: UUID
    student_id: UUID
    status: AttendanceStatus
    late_minutes: int | None
    remarks: str | None
    marked_at: datetime
    updated_at: datetime


# --------------------------------------------------
# Attendance Session Response
# --------------------------------------------------

class AttendanceSessionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    batch_id: UUID
    attendance_date: date
    marked_by: UUID
    remarks: str | None
    is_locked: bool
    is_submitted: bool = True
    submitted_by: UUID | None = None
    submitted_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    records: list[AttendanceRecordRead] = Field(
        default_factory=list
    )


# --------------------------------------------------
# Attendance Session List Response
# --------------------------------------------------

class AttendanceSessionListResponse(BaseModel):
    items: list[AttendanceSessionRead]

    total: int
    page: int
    page_size: int
    total_pages: int
