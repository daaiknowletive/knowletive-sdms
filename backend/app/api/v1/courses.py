from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import require_permissions
from app.core.permissions import PermissionCode
from app.db.session import get_db
from app.models.identity import User
from app.schemas.course import (
    CourseCreate,
    CourseListResponse,
    CourseRead,
    CourseUpdate,
)
from app.services.course_service import CourseService


router = APIRouter(
    prefix="/courses",
    tags=["Course Management"],
)


@router.get(
    "",
    response_model=CourseListResponse,
)
def list_courses(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    search: str | None = Query(default=None, max_length=150),
    is_active: bool | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.COURSES_VIEW.value)
    ),
):
    courses, total = CourseService(db).list_courses(
        offset=offset,
        limit=limit,
        search=search,
        is_active=is_active,
    )

    return {
        "items": courses,
        "total": total,
        "offset": offset,
        "limit": limit,
    }


@router.get(
    "/{course_id}",
    response_model=CourseRead,
)
def get_course(
    course_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.COURSES_VIEW.value)
    ),
):
    return CourseService(db).get_course(course_id)


@router.post(
    "",
    response_model=CourseRead,
    status_code=status.HTTP_201_CREATED,
)
def create_course(
    payload: CourseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.COURSES_MANAGE.value)
    ),
):
    return CourseService(db).create_course(
        payload,
        current_user,
    )


@router.patch(
    "/{course_id}",
    response_model=CourseRead,
)
def update_course(
    course_id: UUID,
    payload: CourseUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.COURSES_MANAGE.value)
    ),
):
    return CourseService(db).update_course(
        course_id,
        payload,
    )