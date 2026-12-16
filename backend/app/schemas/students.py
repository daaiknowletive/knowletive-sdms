
from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StudentCreate(BaseModel):
    user_id: UUID
    student_code: str = Field(min_length=1, max_length=50)

    roll_number: str | None = Field(default=None, max_length=50)
    phone: str | None = Field(default=None, max_length=30)

    date_of_birth: date | None = None
    admission_date: date | None = None

    status: str = Field(default="ACTIVE", max_length=30)

    profile_photo_url: str | None = Field(default=None, max_length=500)
    address: str | None = None

    emergency_contact_name: str | None = Field(
        default=None,
        max_length=150,
    )
    emergency_contact_phone: str | None = Field(
        default=None,
        max_length=30,
    )


class StudentUpdate(BaseModel):
    roll_number: str | None = Field(default=None, max_length=50)
    phone: str | None = Field(default=None, max_length=30)

    date_of_birth: date | None = None
    admission_date: date | None = None

    status: str | None = Field(default=None, max_length=30)

    profile_photo_url: str | None = Field(default=None, max_length=500)
    address: str | None = None

    emergency_contact_name: str | None = Field(
        default=None,
        max_length=150,
    )
    emergency_contact_phone: str | None = Field(
        default=None,
        max_length=30,
    )


class StudentUserRead(BaseModel):
    """Linked user account information."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    email: str
    is_active: bool
    is_verified: bool


class StudentRead(BaseModel):
    """Complete student profile with linked user details."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    student_code: str

    roll_number: str | None
    phone: str | None

    date_of_birth: date | None
    admission_date: date | None

    status: str

    profile_photo_url: str | None
    profile_pic_url: str | None = None
    address: str | None

    emergency_contact_name: str | None
    emergency_contact_phone: str | None

    created_at: datetime
    updated_at: datetime

    user: StudentUserRead

    absentCount: int = 0
    totalLectures: int = 0
    presentDays: int = 0
    attendancePercent: float = 0.0
    attendanceScore: float = 0.0

    @model_validator(mode="after")
    def sync_profile_pic_alias(self):
        if self.profile_pic_url is None and self.profile_photo_url is not None:
            self.profile_pic_url = self.profile_photo_url
        return self


class StudentProfilePicResponse(BaseModel):
    message: str
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None


class StudentListResponse(BaseModel):
    """Paginated student profile response."""

    items: list[StudentRead]
    total: int
    offset: int
    limit: int


class AvailableStudentUserRead(BaseModel):
    """User account eligible for student profile creation."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    email: str
    is_active: bool
    is_verified: bool


class AvailableStudentUsersResponse(BaseModel):
    """Paginated list of available student accounts."""

    items: list[AvailableStudentUserRead]
    total: int
    offset: int
    limit: int
