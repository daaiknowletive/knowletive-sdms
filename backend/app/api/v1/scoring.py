
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.permissions import PermissionCode
from app.core.dependencies import (
    get_current_user,
    require_permissions,
)

from app.schemas.scoring import (
    ScoringCategoryCreate,
    ScoringCategoryUpdate,
    ScoringCategoryResponse,
    ScoringPeriodCreate,
    ScoringPeriodUpdate,
    ScoringPeriodStatusUpdate,
    ScoringPeriodResponse,
    ScoringPeriodListResponse,
    EligibleStudentResponse,
    StudentScoreCreate,
    StudentScoreUpdate,
    StudentScoreResponse,
    StudentScoreListResponse,
    ScoringSummaryResponse,
)

from app.services.scoring_service import ScoringService


router = APIRouter(
    prefix="/scoring",
    tags=["Scoring Management"],
)


# =========================================================
# SCORING CATEGORIES
# =========================================================

@router.get(
    "/categories",
    response_model=list[ScoringCategoryResponse],
)
def get_scoring_categories(
    active_only: bool = Query(False),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_VIEW)
    ),
):
    return ScoringService(db).list_categories(
        current_user=current_user,
        active_only=active_only,
    )


@router.post(
    "/categories",
    response_model=ScoringCategoryResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_scoring_category(
    payload: ScoringCategoryCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_MANAGE)
    ),
):
    return ScoringService(db).create_category(
        payload.model_dump(),
        current_user,
    )


@router.patch(
    "/categories/{category_id}",
    response_model=ScoringCategoryResponse,
)
def update_scoring_category(
    category_id: UUID,
    payload: ScoringCategoryUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_MANAGE)
    ),
):
    return ScoringService(db).update_category(
        category_id,
        payload.model_dump(exclude_unset=True),
        current_user,
    )


# =========================================================
# COLLEGE FACULTY AUTHORIZED BATCHES (READ ONLY)
# =========================================================

@router.get("/college-faculty/batches")
def get_college_faculty_batches(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return ScoringService(db).list_college_faculty_batches(current_user)


# =========================================================
# SCORING PERIODS
# =========================================================

@router.get(
    "/periods",
    response_model=ScoringPeriodListResponse,
)
def get_scoring_periods(
    batch_id: UUID | None = Query(None),
    period_status: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return ScoringService(db).list_periods(
        current_user=current_user,
        batch_id=batch_id,
        status=period_status,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/periods",
    response_model=ScoringPeriodResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_scoring_period(
    payload: ScoringPeriodCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_MANAGE)
    ),
):
    return ScoringService(db).create_period(
        payload.model_dump(),
        current_user,
    )


@router.patch(
    "/periods/{period_id}",
    response_model=ScoringPeriodResponse,
)
def update_scoring_period(
    period_id: UUID,
    payload: ScoringPeriodUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_MANAGE)
    ),
):
    return ScoringService(db).update_period(
        period_id,
        payload.model_dump(exclude_unset=True),
        current_user,
    )


@router.patch(
    "/periods/{period_id}/status",
    response_model=ScoringPeriodResponse,
)
def change_scoring_period_status(
    period_id: UUID,
    payload: ScoringPeriodStatusUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_MANAGE)
    ),
):
    return ScoringService(db).change_period_status(
        period_id,
        payload.status,
        current_user,
    )


# =========================================================
# ELIGIBLE STUDENTS FOR A SCORING PERIOD
# =========================================================

@router.get(
    "/periods/{period_id}/eligible-students",
    response_model=list[EligibleStudentResponse],
)
def get_eligible_students(
    period_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_VIEW)
    ),
):
    return ScoringService(db).get_eligible_students(
        period_id,
        current_user,
    )


@router.get(
    "/periods/{period_id}/summary",
    response_model=ScoringSummaryResponse,
)
def get_scoring_period_summary(
    period_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_VIEW)
    ),
):
    return ScoringService(db).get_period_summary(
        period_id,
        current_user,
    )


# =========================================================
# STUDENT SCORES
# =========================================================

@router.get(
    "/scores",
    response_model=StudentScoreListResponse,
)
def get_student_scores(
    period_id: UUID | None = Query(None),
    batch_id: UUID | None = Query(None),
    student_id: UUID | None = Query(None),
    score_status: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return ScoringService(db).list_scores(
        current_user=current_user,
        period_id=period_id,
        batch_id=batch_id,
        student_id=student_id,
        status=score_status,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/scores",
    response_model=StudentScoreResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_student_score(
    payload: StudentScoreCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_MANAGE)
    ),
):
    return ScoringService(db).create_score(
        payload.model_dump(),
        current_user,
    )
@router.get(
    "/scores/my-results",
    response_model=StudentScoreListResponse,
)
def get_my_scoring_results(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return ScoringService(db).get_my_results(
        current_user=current_user,
        page=page,
        page_size=page_size,
    )

@router.get(
    "/scores/{score_id}",
    response_model=StudentScoreResponse,
)
def get_student_score(
    score_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_VIEW)
    ),
):
    return ScoringService(db).get_score(
        score_id,
        current_user,
    )


@router.patch(
    "/scores/{score_id}",
    response_model=StudentScoreResponse,
)
def update_student_score(
    score_id: UUID,
    payload: StudentScoreUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_MANAGE)
    ),
):
    return ScoringService(db).update_score(
        score_id,
        payload.model_dump(exclude_unset=True),
        current_user,
    )


@router.patch(
    "/scores/{score_id}/publish",
    response_model=StudentScoreResponse,
)
def publish_student_score(
    score_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SCORING_MANAGE)
    ),
):
    return ScoringService(db).publish_score(
        score_id,
        current_user,
    )
