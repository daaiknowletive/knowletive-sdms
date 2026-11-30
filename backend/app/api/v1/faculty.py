from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_permissions
from app.core.permissions import PermissionCode
from app.db.session import get_db
from app.models.identity import User
from app.schemas.faculty import (
    AvailableFacultyUsersResponse,
    FacultyCreate,
    FacultyListResponse,
    FacultyRead,
    FacultyBatchAssignmentCreate,
    FacultyBatchAssignmentUpdate,
    FacultyBatchAssignmentRead,
    FacultyBatchAssignmentListResponse,
    CollegeFacultyBatchOverviewResponse,
)
from app.schemas.students import StudentListResponse
from app.services.faculty_service import FacultyService


router = APIRouter(
    prefix="/faculty",
    tags=["Faculty Management"],
)


@router.get("", response_model=FacultyListResponse)
def list_faculty(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    search: str | None = Query(default=None, max_length=150),
    is_active: bool | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.FACULTY_VIEW.value)
    ),
):
    faculty_members, total = FacultyService(db).list_faculty(
        offset=offset,
        limit=limit,
        search=search,
        is_active=is_active,
    )
    return {
        "items": faculty_members,
        "total": total,
        "offset": offset,
        "limit": limit,
    }


@router.get(
    "/available-users",
    response_model=AvailableFacultyUsersResponse,
)
def list_available_faculty_users(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    search: str | None = Query(default=None, max_length=150),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.FACULTY_CREATE.value)
    ),
):
    users, total = FacultyService(db).list_available_faculty_users(
        offset=offset,
        limit=limit,
        search=search,
    )
    return {
        "items": users,
        "total": total,
        "offset": offset,
        "limit": limit,
    }


@router.get(
    "/me/students",
    response_model=StudentListResponse,
)
def list_my_assigned_students(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    search: str | None = Query(default=None, min_length=1, max_length=150),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.STUDENTS_VIEW.value)
    ),
):
    students, total = FacultyService(db).list_my_assigned_students(
        current_user=current_user,
        offset=offset,
        limit=limit,
        search=search,
    )
    return {
        "items": students,
        "total": total,
        "offset": offset,
        "limit": limit,
    }

@router.get("/me/assignments")
def list_my_active_batch_assignments(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_VIEW.value
        )
    ),
):
    return FacultyService(db).list_my_active_batch_assignments(
        current_user=current_user,
    )

# ============================================================
# COLLEGE FACULTY - READ-ONLY FACULTY DIRECTORY
# GET /api/v1/faculty/college-faculty
# Keep this static route before /{faculty_id}.
# ============================================================

@router.get(
    "/college-faculty",
    response_model=FacultyListResponse,
)
def list_faculty_for_college_faculty(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    search: str | None = Query(default=None, min_length=1, max_length=150),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    faculty_members, total = (
        FacultyService(db).list_faculty_for_college_faculty(
            current_user=current_user,
            offset=offset,
            limit=limit,
            search=search,
        )
    )

    return {
        "items": faculty_members,
        "total": total,
        "offset": offset,
        "limit": limit,
    }


# ============================================================
# COLLEGE FACULTY - BATCH-WISE READ-ONLY OVERVIEW
# GET /api/v1/faculty/college-faculty/batch-overview
# Keep this static route before /{user_id}/batch-access and /{faculty_id}.
# ============================================================

@router.get(
    "/college-faculty/batch-overview",
    response_model=CollegeFacultyBatchOverviewResponse,
)
def get_college_faculty_batch_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return FacultyService(db).get_college_faculty_batch_overview(
        current_user=current_user,
    )


# ============================================================
# SUPER ADMIN - COLLEGE FACULTY BATCH ACCESS MANAGEMENT
# Keep these static/nested routes before /{faculty_id}.
# ============================================================

@router.get("/{user_id}/batch-access")
def list_college_faculty_batch_access(
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return FacultyService(db).list_college_faculty_batch_access(
        user_id=user_id,
        current_user=current_user,
    )


@router.post(
    "/{user_id}/batch-access/{batch_id}",
    status_code=status.HTTP_201_CREATED,
)
def grant_college_faculty_batch_access(
    user_id: UUID,
    batch_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return FacultyService(db).grant_college_faculty_batch_access(
        user_id=user_id,
        batch_id=batch_id,
        current_user=current_user,
    )


@router.delete("/{user_id}/batch-access/{batch_id}")
def revoke_college_faculty_batch_access(
    user_id: UUID,
    batch_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return FacultyService(db).revoke_college_faculty_batch_access(
        user_id=user_id,
        batch_id=batch_id,
        current_user=current_user,
    )


@router.get("/{faculty_id}", response_model=FacultyRead)
def get_faculty(
    faculty_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.FACULTY_VIEW.value)
    ),
):
    return FacultyService(db).get_faculty(faculty_id)


@router.post(
    "",
    response_model=FacultyRead,
    status_code=status.HTTP_201_CREATED,
)
def create_faculty(
    payload: FacultyCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.FACULTY_CREATE.value)
    ),
):
    return FacultyService(db).create_faculty(payload, current_user)


@router.get(
    "/{faculty_id}/assignments",
    response_model=FacultyBatchAssignmentListResponse,
)
def list_faculty_assignments(
    faculty_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.FACULTY_VIEW.value)
    ),
):
    return FacultyService(db).list_faculty_assignments(
        faculty_id=faculty_id,
        current_user=current_user,
    )


@router.post(
    "/{faculty_id}/assignments",
    response_model=FacultyBatchAssignmentRead,
    status_code=status.HTTP_201_CREATED,
)
def create_faculty_assignment(
    faculty_id: UUID,
    payload: FacultyBatchAssignmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.FACULTY_ASSIGNMENTS_MANAGE.value
        )
    ),
):
    return FacultyService(db).create_faculty_assignment(
        faculty_id=faculty_id,
        payload=payload,
        current_user=current_user,
    )


@router.patch(
    "/assignments/{assignment_id}",
    response_model=FacultyBatchAssignmentRead,
)
def update_faculty_assignment(
    assignment_id: UUID,
    payload: FacultyBatchAssignmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.FACULTY_ASSIGNMENTS_MANAGE.value
        )
    ),
):
    return FacultyService(db).update_faculty_assignment(
        assignment_id=assignment_id,
        payload=payload,
        current_user=current_user,
    )