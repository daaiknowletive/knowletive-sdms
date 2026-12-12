from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, get_user_permission_codes
from app.db.session import get_db
from app.models.identity import User
from app.repositories.attendance_repository import AttendanceRepository
from app.schemas.auth import TokenResponse, UserRead
from app.services.auth_service import AuthService, AuthenticationError


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"],
)


def serialize_user(
    user: User,
    attendance_summary: dict | None = None,
) -> UserRead:
    summary = attendance_summary or {}
    return UserRead(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        is_active=user.is_active,
        is_verified=user.is_verified,
        role=user.role.code,
        permissions=sorted(get_user_permission_codes(user)),
        absentCount=summary.get("absentCount", 0),
        totalLectures=summary.get("totalLectures", 0),
        presentDays=summary.get("presentDays", 0),
        attendancePercent=summary.get("attendancePercent", 0.0),
        attendanceScore=summary.get("attendanceScore", 0.0),
    )


@router.post("/login", response_model=TokenResponse)
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    try:
        user, token, expires_in = AuthService(db).authenticate(
            form_data.username,
            form_data.password,
        )

    except AuthenticationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        )

    return TokenResponse(
        access_token=token,
        expires_in=expires_in,
        user=serialize_user(user),
    )


@router.get("/me", response_model=UserRead)
def read_current_user(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    attendance_summary = None
    if current_user.role and current_user.role.code.upper() == "STUDENT":
        attendance_summary = AttendanceRepository(
            db
        ).get_student_attendance_summary(current_user.id)
    return serialize_user(current_user, attendance_summary=attendance_summary)