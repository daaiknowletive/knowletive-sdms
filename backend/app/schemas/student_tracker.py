
from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.student_tracker import TrackerStatus, TrackerTaskStatus


class StudentTrackerTaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    status: TrackerTaskStatus = TrackerTaskStatus.PENDING


class StudentTrackerTaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    status: TrackerTaskStatus | None = None


class StudentTrackerTaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tracker_id: UUID
    title: str
    description: str | None
    status: TrackerTaskStatus
    created_at: datetime


class StudentTrackerCreate(BaseModel):
    tracking_date: date
    learning_hours: Decimal = Field(default=Decimal("0"), ge=0, le=24)
    daily_summary: str | None = None
    achievements: str | None = None
    challenges: str | None = None
    tomorrow_plan: str | None = None
    tasks: list[StudentTrackerTaskCreate] = Field(default_factory=list)


class StudentTrackerUpdate(BaseModel):
    learning_hours: Decimal | None = Field(default=None, ge=0, le=24)
    daily_summary: str | None = None
    achievements: str | None = None
    challenges: str | None = None
    tomorrow_plan: str | None = None


class StudentTrackerReview(BaseModel):
    faculty_feedback: str = Field(min_length=1)


class StudentTrackerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    student_id: UUID
    tracking_date: date
    learning_hours: Decimal
    daily_summary: str | None
    achievements: str | None
    challenges: str | None
    tomorrow_plan: str | None
    status: TrackerStatus
    submitted_at: datetime | None
    reviewed_by: UUID | None
    faculty_feedback: str | None
    reviewed_at: datetime | None
    created_at: datetime
    updated_at: datetime
    tasks: list[StudentTrackerTaskResponse] = Field(default_factory=list)


class StudentTrackerListResponse(BaseModel):
    items: list[StudentTrackerResponse]
    total: int
    page: int
    page_size: int
    total_pages: int



    
class FacultyTrackerStudentResponse(BaseModel):
    id: UUID
    student_code: str
    roll_number: str | None = None
    full_name: str
    email: str
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None


class FacultyTrackerSubmissionItem(BaseModel):
    tracker: StudentTrackerResponse
    student: FacultyTrackerStudentResponse


class FacultyTrackerSubmissionListResponse(BaseModel):
    items: list[FacultyTrackerSubmissionItem]
    total: int
    page: int
    page_size: int
    total_pages: int

