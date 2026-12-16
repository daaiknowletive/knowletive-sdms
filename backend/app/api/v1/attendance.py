
from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.permissions import PermissionCode
from app.core.dependencies import require_permissions

from app.schemas.attendance import (
    AttendanceCreate,
    AttendanceUpdate,
    AttendanceSessionRead,
)

from app.services.attendance_service import AttendanceService


router = APIRouter(
    prefix="/attendance",
    tags=["Attendance Management"],
)


# --------------------------------------------------
# GET: Accessible Batches
# --------------------------------------------------

@router.get("/batches")
def get_attendance_batches(
    attendance_date: date = Query(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ATTENDANCE_VIEW)
    ),
):
    batches = AttendanceService(db).get_accessible_batches(
        attendance_date,
        current_user,
    )

    return [
        {
            "id": batch.id,
            "name": batch.name,
            "code": batch.code,
            "course_id": batch.course_id,
            "academic_year_id": batch.academic_year_id,
            "start_date": batch.start_date,
            "end_date": batch.end_date,
        }
        for batch in batches
    ]


# --------------------------------------------------
# GET: Students Enrolled in a Batch
# --------------------------------------------------

@router.get("/batches/{batch_id}/students")
def get_batch_students(
    batch_id: UUID,
    attendance_date: date = Query(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ATTENDANCE_VIEW)
    ),
):
    students = AttendanceService(db).get_students_by_batch(
        batch_id,
        attendance_date,
        current_user,
    )

    return [
        {
            "id": student.id,
            "student_code": student.student_code,
            "roll_number": student.roll_number,
            "full_name": getattr(
                student.user,
                "full_name",
                None,
            ),
            "profile_photo_url": student.profile_photo_url,
            "profile_pic_url": student.profile_photo_url,
        }
        for student in students
    ]


# --------------------------------------------------
# GET: Attendance by Batch and Date
# --------------------------------------------------

@router.get(
    "/by-batch-date",
    response_model=AttendanceSessionRead | None,
)
def get_attendance_by_batch_and_date(
    batch_id: UUID,
    attendance_date: date,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ATTENDANCE_VIEW)
    ),
):
    return AttendanceService(db).get_attendance_by_batch_and_date(
        batch_id,
        attendance_date,
        current_user,
    )


# --------------------------------------------------
# GET: Attendance History
# --------------------------------------------------

@router.get("/history")
def get_attendance_history(
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    batch_id: UUID | None = Query(None),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ATTENDANCE_VIEW)
    ),
):
    return AttendanceService(db).get_attendance_history(
        current_user=current_user,
        start_date=start_date,
        end_date=end_date,
        batch_id=batch_id,
        offset=offset,
        limit=limit,
    )


# --------------------------------------------------
# POST: Mark Attendance for a Batch
# --------------------------------------------------

@router.post(
    "",
    response_model=AttendanceSessionRead,
    status_code=status.HTTP_201_CREATED,
)
def create_attendance(
    payload: AttendanceCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ATTENDANCE_MANAGE)
    ),
):
    return AttendanceService(db).create_attendance(
        payload,
        current_user,
    )


# --------------------------------------------------
# GET: Retrieve Attendance Session
# --------------------------------------------------

@router.get(
    "/{session_id}",
    response_model=AttendanceSessionRead,
)
def get_attendance(
    session_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ATTENDANCE_VIEW)
    ),
):
    return AttendanceService(db).get_attendance_by_id(
        session_id,
        current_user,
    )


# --------------------------------------------------
# PATCH: Update Attendance Session
# --------------------------------------------------

@router.patch(
    "/{session_id}",
    response_model=AttendanceSessionRead,
)
def update_attendance(
    session_id: UUID,
    payload: AttendanceUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ATTENDANCE_MANAGE)
    ),
):
    return AttendanceService(db).update_attendance(
        session_id,
        payload,
        current_user,
    )
