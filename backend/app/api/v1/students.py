
from datetime import date
from uuid import UUID
import math

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.config import settings, validate_external_portal_url
from app.core.dependencies import (
    get_current_user,
    require_permissions,
)
from app.core.permissions import PermissionCode
from app.core.roles import RoleCode
from app.db.session import get_db
from app.models.identity import User
from app.models.live_class import LiveClassMeeting
from app.models.organization import AcademicYear, Batch, Course
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)
from app.repositories.attendance_repository import AttendanceRepository
from app.schemas.students import (
    AvailableStudentUsersResponse,
    StudentCreate,
    StudentListResponse,
    StudentProfilePicResponse,
    StudentRead,
    StudentUpdate,
)
from app.services.profile_photo_service import ProfilePhotoService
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


@router.get("/me/batches")
def get_my_assigned_batches(
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return assigned active batch details, faculty, and live class info for the logged-in student."""
    response.headers["Cache-Control"] = "no-store"
    if not current_user.role or current_user.role.code.upper() != RoleCode.STUDENT.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only students can access their assigned batch details.",
        )

    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if student is None:
        return {"items": []}

    today = date.today()
    enrollments = (
        db.query(StudentEnrollment, Batch, Course, AcademicYear)
        .join(Batch, Batch.id == StudentEnrollment.batch_id)
        .outerjoin(Course, Course.id == Batch.course_id)
        .outerjoin(AcademicYear, AcademicYear.id == Batch.academic_year_id)
        .filter(
            StudentEnrollment.student_id == student.id,
            StudentEnrollment.status == "ACTIVE",
            Batch.is_active.is_(True),
            or_(
                StudentEnrollment.start_date.is_(None),
                StudentEnrollment.start_date <= today,
            ),
            or_(
                StudentEnrollment.end_date.is_(None),
                StudentEnrollment.end_date >= today,
            ),
        )
        .order_by(
            StudentEnrollment.enrollment_date.desc(),
            Batch.name.asc(),
        )
        .all()
    )

    items = []
    seen_batch_ids: set[UUID] = set()
    for enr, batch, course, academic_year in enrollments:
        if batch.id in seen_batch_ids:
            continue
        seen_batch_ids.add(batch.id)

        if batch.start_date and batch.start_date > today:
            computed_status = "Upcoming"
        elif batch.end_date and batch.end_date < today:
            computed_status = "Completed"
        else:
            computed_status = "Active"

        duration_days = (
            (batch.end_date - batch.start_date).days + 1
            if batch.start_date and batch.end_date and batch.end_date >= batch.start_date
            else None
        )

        # Aggregate count ONLY — never expose other students' private details.
        total_students = (
            db.query(func.count(func.distinct(StudentEnrollment.student_id)))
            .join(Student, Student.id == StudentEnrollment.student_id)
            .filter(
                StudentEnrollment.batch_id == batch.id,
                StudentEnrollment.status == "ACTIVE",
                Student.status.in_(("ACTIVE", "ON_HOLD")),
            )
            .scalar()
            or 0
        )

        # Assigned active faculty for this batch
        faculty_rows = (
            db.query(Faculty, User)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.faculty_id == Faculty.id,
            )
            .join(User, User.id == Faculty.user_id)
            .filter(
                FacultyBatchAssignment.batch_id == batch.id,
                FacultyBatchAssignment.is_active.is_(True),
            )
            .order_by(User.full_name.asc())
            .all()
        )
        assigned_faculty = [
            {
                "full_name": usr.full_name,
                "email": usr.email,
                "employee_code": fac.employee_code,
                "course_name": course.name if course else None,
            }
            for fac, usr in faculty_rows
        ]

        # Active live class Google Meet link for this specific batch
        meeting = (
            db.query(LiveClassMeeting)
            .filter(
                LiveClassMeeting.batch_id == batch.id,
                LiveClassMeeting.is_active.is_(True),
            )
            .order_by(LiveClassMeeting.updated_at.desc())
            .first()
        )

        items.append(
            {
                "batch_id": str(batch.id),
                "batch_name": batch.name,
                "batch_code": batch.code,
                "course_name": course.name if course else None,
                "course_duration_months": course.duration_months if course else None,
                "academic_year_name": academic_year.name if academic_year else None,
                "start_date": batch.start_date.isoformat() if batch.start_date else None,
                "end_date": batch.end_date.isoformat() if batch.end_date else None,
                "duration_days": duration_days,
                "status": computed_status,
                "total_students": int(total_students),
                "enrollment_date": (
                    enr.enrollment_date.isoformat() if enr.enrollment_date else None
                ),
                "assigned_faculty": assigned_faculty,
                "live_class": (
                    {
                        "title": meeting.title,
                        "meeting_url": meeting.meeting_url,
                        "scheduled_at": (
                            meeting.scheduled_at.isoformat()
                            if meeting.scheduled_at
                            else None
                        ),
                    }
                    if meeting
                    else None
                ),
            }
        )

    return {"items": items}


@router.post(
    "/me/profile-pic",
    response_model=StudentProfilePicResponse,
)
def upload_my_profile_pic(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return ProfilePhotoService(db).upload_my_profile_pic(file, current_user)


@router.delete(
    "/me/profile-pic",
    response_model=StudentProfilePicResponse,
)
def delete_my_profile_pic(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return ProfilePhotoService(db).delete_my_profile_pic(current_user)


@router.get(
    "/profile-pic/file/{student_id}/{filename}",
)
def get_student_profile_pic_file(
    student_id: UUID,
    filename: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    file_path = ProfilePhotoService(db).get_profile_pic_file(
        student_id,
        filename,
        current_user,
    )
    return FileResponse(
        path=file_path,
        media_type="image/webp",
        headers={
            "Cache-Control": "private, max-age=86400, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )


class SelfStudyPortalStatus(BaseModel):
    configured: bool
    url: str | None = None


class SelfStudyPortalsResponse(BaseModel):
    java_mastery: SelfStudyPortalStatus
    data_analysis_mastery: SelfStudyPortalStatus


@router.get(
    "/me/self-study-portals",
    response_model=SelfStudyPortalsResponse,
)
def get_my_self_study_portals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not current_user.is_active or (
        not current_user.role
        or current_user.role.code.upper() != RoleCode.STUDENT.value
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only active students can access Self Study portal links.",
        )

    StudentService(db).get_my_profile(current_user)

    java_url = validate_external_portal_url(settings.JAVA_MASTERY_URL)
    data_url = validate_external_portal_url(settings.DATA_ANALYSIS_MASTERY_URL)

    return SelfStudyPortalsResponse(
        java_mastery=SelfStudyPortalStatus(
            configured=java_url is not None,
            url=java_url,
        ),
        data_analysis_mastery=SelfStudyPortalStatus(
            configured=data_url is not None,
            url=data_url,
        ),
    )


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
