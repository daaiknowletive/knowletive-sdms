from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


HoldType = Literal["TEMPORARY_BREAK", "BATCH_TRANSFER"]
HoldStatus = Literal["ON_HOLD", "REJOINED", "TRANSFERRED"]


class BatchOptionRead(BaseModel):
    id: UUID
    name: str
    code: str | None = None
    course_id: UUID
    academic_year_id: UUID
    start_date: date | None = None
    end_date: date | None = None
    capacity: int | None = None
    enrolled_count: int = 0
    available_capacity: int | None = None
    is_active: bool = True


class StudentHoldHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    hold_id: UUID
    action: str
    details: str | None = None
    previous_batch_id: UUID | None = None
    previous_batch_name: str | None = None
    new_batch_id: UUID | None = None
    new_batch_name: str | None = None
    performed_by: UUID | None = None
    performed_by_name: str | None = None
    performed_at: datetime


class StudentHoldRead(BaseModel):
    id: UUID
    student_id: UUID
    user_id: UUID
    student_name: str
    student_email: str
    student_code: str
    previous_batch_id: UUID | None = None
    previous_batch_name: str | None = None
    target_batch_id: UUID | None = None
    target_batch_name: str | None = None
    target_batch_start_date: date | None = None
    hold_type: str
    reason: str
    remarks: str | None = None
    hold_start_date: date
    expected_return_date: date | None = None
    actual_return_date: date | None = None
    status: str
    created_by: UUID | None = None
    created_by_name: str | None = None
    resolved_by: UUID | None = None
    resolved_by_name: str | None = None
    resolved_at: datetime | None = None
    resolution_remarks: str | None = None
    created_at: datetime
    updated_at: datetime
    history: list[StudentHoldHistoryRead] = []


class PlaceStudentOnHoldRequest(BaseModel):
    user_id: UUID
    reason: str = Field(..., min_length=3, max_length=1000)
    hold_start_date: date
    expected_return_date: date | None = None
    hold_type: HoldType
    target_batch_id: UUID | None = None
    remarks: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def validate_dates_and_type(self):
        if (
            self.expected_return_date is not None
            and self.expected_return_date < self.hold_start_date
        ):
            raise ValueError(
                "Expected return date cannot be earlier than hold start date."
            )
        return self


class UpdateStudentHoldRequest(BaseModel):
    expected_return_date: date | None = None
    target_batch_id: UUID | None = None
    hold_type: HoldType | None = None
    remarks: str | None = Field(default=None, max_length=2000)


class RejoinStudentRequest(BaseModel):
    actual_return_date: date
    remarks: str | None = Field(default=None, max_length=2000)


class TransferStudentRequest(BaseModel):
    target_batch_id: UUID
    joining_date: date
    remarks: str | None = Field(default=None, max_length=2000)


class StudentHoldContextResponse(BaseModel):
    user_id: UUID
    student_id: UUID
    student_name: str
    student_email: str
    student_code: str
    student_status: str
    current_batch_id: UUID | None = None
    current_batch_name: str | None = None
    active_hold: StudentHoldRead | None = None
    available_batches: list[BatchOptionRead] = []
    history: list[StudentHoldRead] = []


class FacultyOnHoldStudentItem(BaseModel):
    hold_id: UUID
    student_id: UUID
    user_id: UUID
    student_name: str
    student_code: str
    batch_id: UUID | None = None
    batch_name: str | None = None
    hold_type: str
    reason: str
    hold_start_date: date
    expected_return_date: date | None = None
    target_batch_name: str | None = None


class PreviousBatchAttendanceSummary(BaseModel):
    total_lectures: int = 0
    present_days: int = 0
    absent_count: int = 0
    on_hold_count: int = 0
    attendance_percent: float = 0.0


class PreviousBatchAssignmentItem(BaseModel):
    assignment_id: UUID
    title: str
    due_at: datetime | None = None
    max_marks: float | None = None
    submission_status: str = "NOT_SUBMITTED"
    attempt_number: int | None = None
    submitted_at: datetime | None = None
    marks_obtained: float | None = None
    feedback: str | None = None


class PreviousBatchAssessmentItem(BaseModel):
    period_name: str
    total_score: float
    status: str
    remarks: str | None = None
    evaluated_at: datetime | None = None


class PreviousBatchProjectItem(BaseModel):
    project_id: UUID
    project_title: str
    marks_obtained: float | None = None
    max_marks: float | None = None
    feedback: str | None = None
    reviewed_at: datetime | None = None


class PreviousBatchHistoryItem(BaseModel):
    enrollment_id: UUID
    batch_id: UUID
    batch_name: str
    batch_code: str | None = None
    course_name: str | None = None
    enrollment_status: str
    enrollment_date: date | None = None
    start_date: date | None = None
    end_date: date | None = None
    attendance: PreviousBatchAttendanceSummary
    assignments: list[PreviousBatchAssignmentItem] = []
    assessments: list[PreviousBatchAssessmentItem] = []
    projects: list[PreviousBatchProjectItem] = []
