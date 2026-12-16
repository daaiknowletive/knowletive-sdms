from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.db.session import get_db
from app.models.identity import User
from app.schemas.leaderboard import (
    LeaderboardRecalculateResponse,
    LeaderboardResponse,
    PersonalRankResponse,
    StudentLeaderboardBreakdownResponse,
)
from app.services.leaderboard_service import LeaderboardService


router = APIRouter(
    prefix="/leaderboard",
    tags=["Student Leaderboard"],
)


@router.get("", response_model=LeaderboardResponse)
def get_student_leaderboard(
    scope_type: str | None = Query(default=None),
    scope_id: UUID | None = Query(default=None),
    institution_id: UUID | None = Query(default=None),
    department: str | None = Query(default=None, max_length=150),
    course_id: UUID | None = Query(default=None),
    batch_id: UUID | None = Query(default=None),
    academic_year_id: UUID | None = Query(default=None),
    period_type: str | None = Query(default="OVERALL"),
    month: str | None = Query(default=None, max_length=7),
    semester: str | None = Query(default=None, max_length=20),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return LeaderboardService(db).get_leaderboard(
        current_user,
        scope_type=scope_type,
        scope_id=scope_id,
        institution_id=institution_id,
        department=department,
        course_id=course_id,
        batch_id=batch_id,
        academic_year_id=academic_year_id,
        period_type=period_type,
        month=month,
        semester=semester,
        date_from=date_from,
        date_to=date_to,
    )


@router.post("/recalculate", response_model=LeaderboardRecalculateResponse)
def recalculate_all_leaderboards(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return LeaderboardService(db).recalculate_all_snapshots(current_user)


@router.get("/my-rank", response_model=PersonalRankResponse)
def get_my_leaderboard_rank(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return LeaderboardService(db).get_my_rank(current_user)


@router.get(
    "/students/{student_id}",
    response_model=StudentLeaderboardBreakdownResponse,
)
def get_student_leaderboard_breakdown(
    student_id: UUID,
    scope_type: str | None = Query(default=None),
    scope_id: UUID | None = Query(default=None),
    institution_id: UUID | None = Query(default=None),
    department: str | None = Query(default=None, max_length=150),
    course_id: UUID | None = Query(default=None),
    batch_id: UUID | None = Query(default=None),
    academic_year_id: UUID | None = Query(default=None),
    period_type: str | None = Query(default="OVERALL"),
    month: str | None = Query(default=None, max_length=7),
    semester: str | None = Query(default=None, max_length=20),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return LeaderboardService(db).get_student_breakdown(
        current_user,
        student_id,
        scope_type=scope_type,
        scope_id=scope_id,
        institution_id=institution_id,
        department=department,
        course_id=course_id,
        batch_id=batch_id,
        academic_year_id=academic_year_id,
        period_type=period_type,
        month=month,
        semester=semester,
        date_from=date_from,
        date_to=date_to,
    )


@router.post("/recalculate", response_model=LeaderboardRecalculateResponse)
def recalculate_all_leaderboards(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return LeaderboardService(db).recalculate_all_snapshots(current_user)
