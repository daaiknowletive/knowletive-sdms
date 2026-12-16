from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    full_name: str
    is_active: bool
    is_verified: bool
    role: str
    permissions: list[str]
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None
    absentCount: int = 0
    totalLectures: int = 0
    presentDays: int = 0
    attendancePercent: float = 0.0
    attendanceScore: float = 0.0
    submittedAssignments: int = 0
    totalAssignments: int = 0
    pendingAssignments: int = 0
    assignmentProgressPercent: float = 0.0


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserRead
