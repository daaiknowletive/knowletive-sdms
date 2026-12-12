
from uuid import UUID
import math

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    status,
)
from sqlalchemy.orm import Session

from app.core.dependencies import (
    get_current_user,
    require_permissions,
)
from app.core.permissions import PermissionCode
from app.core.roles import RoleCode
from app.db.session import get_db
from app.models.identity import User
from app.repositories.attendance_repository import AttendanceRepository
from app.schemas.students import (
    AvailableStudentUsersResponse,
    StudentCreate,
    StudentListResponse,
    StudentRead,
    StudentUpdate,
)
from app.schemas.student_enrollment import (
    StudentEnrollmentCreate,
    StudentEnrollmentListResponse,
    StudentEnrollmentRead,
    StudentEnrollmentUpdate,
)
from app.services.student_service import StudentService


router = APIRouter(
    prefix="/students",
    tags=["Student Management"],
)


def check_admin_access(current_user: User) -> None:
    """Restrict student administration endpoints to administrators."""

    role = current_user.role.code.upper()

    if role not in {
        RoleCode.SUPER_ADMIN.value,
        RoleCode.ADMIN.value,
    }:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this resource.",
        )


# ============================================================
# STUDENT PROFILE ENDPOINTS
# ============================================================

@router.post(
    "",
    response_model=StudentRead,
    status_code=status.HTTP_201_CREATED,
)
def create_student(
    payload: StudentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.STUDENTS_CREATE.value)
    ),
):
    return StudentService(db).create_student(
        payload,
        current_user,
    )


@router.get(
    "/me",
    response_model=StudentRead,
)
def get_my_student_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    student = StudentService(db).get_my_profile(current_user)
    summary = AttendanceRepository(db).get_student_attendance_summary(
        current_user.id
    )
    payload = StudentRead.model_validate(student)
    return payload.model_copy(update=summary)


@router.get(
    "/available-users",
    response_model=AvailableStudentUsersResponse,
)
def list_available_student_users(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    search: str | None = Query(default=None, min_length=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.STUDENTS_CREATE.value)
    ),
):
    """
    Return active STUDENT accounts without an existing student profile.

    Only SUPER_ADMIN and ADMIN can access this endpoint.
    """

    check_admin_access(current_user)

    users, total = (
        StudentService(db)
        .repository
        .list_available_student_users(
            offset=offset,
            limit=limit,
            search=search,
        )
    )

    return {
        "items": users,
        "total": total,
        "offset": offset,
        "limit": limit,
    }


@router.get(
    "",
    response_model=StudentListResponse,
)
def list_students(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    search: str | None = Query(default=None, min_length=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.STUDENTS_VIEW.value)
    ),
):
    """
    Return paginated student profiles.

    Only SUPER_ADMIN and ADMIN can access the complete student list.
    """

    check_admin_access(current_user)

    students, total = (
        StudentService(db)
        .repository
        .list_students(
            offset=offset,
            limit=limit,
            search=search,
        )
    )

    return {
        "items": students,
        "total": total,
        "offset": offset,
        "limit": limit,
    }


@router.get(
    "/college-faculty",
    response_model=StudentListResponse,
)
def list_students_for_college_faculty(
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    search: str | None = Query(default=None, min_length=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Return only students explicitly assigned to the logged-in College Faculty
    through active, valid, read-only ExternalFacultyStudentAccess records.

    The service and repository enforce the access scope. This endpoint does
    not grant access to the complete student list.
    """

    students, total = StudentService(db).list_students_for_college_faculty(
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


# ============================================================
# STUDENT ENROLLMENT ENDPOINTS
# ============================================================

@router.get(
    "/enrollments",
    response_model=StudentEnrollmentListResponse,
)
def list_student_enrollments(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    student_id: UUID | None = Query(default=None),
    batch_id: UUID | None = Query(default=None),
    academic_year_id: UUID | None = Query(default=None),
    enrollment_status: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.STUDENTS_VIEW.value)
    ),
):
    """
    Return paginated student enrollments.

    Supports filtering by student, batch, academic year and status.
    Only SUPER_ADMIN and ADMIN can access this endpoint.
    """

    check_admin_access(current_user)

    # Convert page number into database offset.
    offset = (page - 1) * page_size

    # StudentService expects offset and limit.
    enrollments, total = StudentService(db).list_enrollments(
        current_user=current_user,
        offset=offset,
        limit=page_size,
        student_id=student_id,
        batch_id=batch_id,
        academic_year_id=academic_year_id,
        enrollment_status=enrollment_status,
    )

    # Calculate total pages.
    total_pages = (
        math.ceil(total / page_size)
        if total > 0
        else 0
    )

    return {
        "items": enrollments,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


@router.post(
    "/enrollments",
    response_model=StudentEnrollmentRead,
    status_code=status.HTTP_201_CREATED,
)
def create_student_enrollment(
    payload: StudentEnrollmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.STUDENTS_CREATE.value)
    ),
):
    """
    Create a student enrollment.

    Only SUPER_ADMIN and ADMIN can create enrollments.
    """

    check_admin_access(current_user)

    return StudentService(db).create_enrollment(
        payload,
        current_user,
    )


@router.patch(
    "/enrollments/{enrollment_id}",
    response_model=StudentEnrollmentRead,
)
def update_student_enrollment(
    enrollment_id: UUID,
    payload: StudentEnrollmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.STUDENTS_UPDATE.value)
    ),
):
    """
    Update an existing student enrollment.

    Only SUPER_ADMIN and ADMIN can update enrollments.
    """

    check_admin_access(current_user)

    return StudentService(db).update_enrollment(
        enrollment_id,
        payload,
        current_user,
    )


# ============================================================
# DYNAMIC STUDENT ID ENDPOINTS
# Keep these routes after static routes such as /enrollments.
# ============================================================

@router.get(
    "/{student_id}",
    response_model=StudentRead,
)
def get_student(
    student_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return StudentService(db).get_student(
        student_id,
        current_user,
    )


@router.patch(
    "/{student_id}",
    response_model=StudentRead,
)
def update_student(
    student_id: UUID,
    payload: StudentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.STUDENTS_UPDATE.value)
    ),
):
    return StudentService(db).update_student(
        student_id,
        payload,
        current_user,
    )
