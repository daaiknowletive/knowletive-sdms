from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.dependencies import get_current_user
from app.services.student_activity_service import StudentActivityService


router = APIRouter(
    prefix="/student-activity",
    tags=["Student Activity Monitoring"],
)


# --------------------------------------------------
# GET: Student Activity Filter Options
# --------------------------------------------------

@router.get("/filters")
def get_student_activity_filters(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return StudentActivityService(db).get_filter_options(
        current_user=current_user
    )


# --------------------------------------------------
# GET: Student List with Activity Monitoring Access
# --------------------------------------------------

@router.get("/students")
def get_activity_students(
    search: str | None = Query(default=None),
    batch_id: UUID | None = Query(default=None),
    course_id: UUID | None = Query(default=None),
    academic_year_id: UUID | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return StudentActivityService(db).get_students(
        current_user=current_user,
        search=search,
        batch_id=batch_id,
        course_id=course_id,
        academic_year_id=academic_year_id,
        page=page,
        page_size=page_size,
    )


# --------------------------------------------------
# GET: Individual Student Activity Timeline
# --------------------------------------------------

@router.get("/students/{student_id}/timeline")
def get_student_activity_timeline(
    student_id: UUID,
    from_date: date | None = Query(default=None),
    to_date: date | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return StudentActivityService(db).get_student_timeline(
        current_user=current_user,
        student_id=student_id,
        from_date=from_date,
        to_date=to_date,
    )