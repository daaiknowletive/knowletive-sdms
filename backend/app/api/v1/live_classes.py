from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_roles
from app.core.roles import RoleCode
from app.db.session import get_db
from app.models.identity import User
from app.models.live_class import LiveClassMeeting
from app.models.organization import Batch
from app.models.people import Student, StudentEnrollment
from app.schemas.live_class import (
    LiveClassBatchOption,
    LiveClassCreate,
    LiveClassManageResponse,
    LiveClassRead,
    LiveClassStatusToggle,
    LiveClassUpdate,
)


router = APIRouter(
    prefix="/live-classes",
    tags=["Live Classes (Google Meet)"],
)

# Exclusively Admin / Super Admin — Faculty and Students cannot manage Google Meet links.
_ADMIN_ONLY_ROLES = (
    RoleCode.ADMIN.value,
    RoleCode.SUPER_ADMIN.value,
)


def _serialize_meeting(meeting: LiveClassMeeting) -> LiveClassRead:
    creator_name = (
        meeting.creator.full_name
        if getattr(meeting, "creator", None) is not None
        else None
    )
    batch_name = (
        meeting.batch.name
        if getattr(meeting, "batch", None) is not None
        else None
    )
    batch_code = (
        meeting.batch.code
        if getattr(meeting, "batch", None) is not None
        else None
    )
    return LiveClassRead(
        id=meeting.id,
        batch_id=meeting.batch_id,
        batch_name=batch_name,
        batch_code=batch_code,
        title=meeting.title,
        description=meeting.description,
        meeting_url=meeting.meeting_url,
        scheduled_at=meeting.scheduled_at,
        is_active=bool(meeting.is_active),
        created_by=meeting.created_by,
        created_by_name=creator_name,
        created_at=meeting.created_at,
        updated_at=meeting.updated_at,
    )


def _resolve_student_active_batch_id(db: Session, user_id: UUID) -> UUID | None:
    """Resolve the logged-in student's current active batch from the database."""
    today = date.today()
    student_id = (
        db.query(Student.id)
        .filter(
            Student.user_id == user_id,
            Student.status.in_(("ACTIVE", "ON_HOLD")),
        )
        .scalar()
    )
    if student_id is None:
        return None

    return (
        db.query(StudentEnrollment.batch_id)
        .join(Batch, Batch.id == StudentEnrollment.batch_id)
        .filter(
            StudentEnrollment.student_id == student_id,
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
            StudentEnrollment.created_at.desc(),
        )
        .limit(1)
        .scalar()
    )


def _validate_batch_exists(db: Session, batch_id: UUID) -> Batch:
    batch = (
        db.query(Batch)
        .filter(Batch.id == batch_id, Batch.is_active.is_(True))
        .first()
    )
    if batch is None:
        raise HTTPException(404, "Selected active batch not found.")
    return batch


def _deactivate_other_active_in_batch(
    db: Session,
    *,
    batch_id: UUID,
    exclude_meeting_id: UUID | None = None,
    now_utc: datetime,
) -> None:
    query = db.query(LiveClassMeeting).filter(
        LiveClassMeeting.batch_id == batch_id,
        LiveClassMeeting.is_active.is_(True),
    )
    if exclude_meeting_id is not None:
        query = query.filter(LiveClassMeeting.id != exclude_meeting_id)
    query.update(
        {
            LiveClassMeeting.is_active: False,
            LiveClassMeeting.updated_at: now_utc,
        },
        synchronize_session=False,
    )


# ---------------------------------------------------------
# Student Read-Only Endpoint (Strictly Own Batch Only)
# ---------------------------------------------------------

@router.get("/current", response_model=LiveClassRead | None)
def get_current_live_class(
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Return the active Google Meet link strictly for the logged-in student's batch.
    Never trusts a batch_id parameter from the frontend.
    """
    response.headers["Cache-Control"] = "no-store"
    role_code = current_user.role.code.upper() if current_user.role else ""

    if role_code != RoleCode.STUDENT.value:
        return None

    student_batch_id = _resolve_student_active_batch_id(db, current_user.id)
    if student_batch_id is None:
        return None

    meeting = (
        db.query(LiveClassMeeting)
        .filter(
            LiveClassMeeting.batch_id == student_batch_id,
            LiveClassMeeting.is_active.is_(True),
        )
        .order_by(
            LiveClassMeeting.scheduled_at.asc().nullslast(),
            desc(LiveClassMeeting.updated_at),
            desc(LiveClassMeeting.created_at),
        )
        .first()
    )
    return _serialize_meeting(meeting) if meeting else None


# ---------------------------------------------------------
# Admin / Super Admin Batch-Wise Management Endpoints
# ---------------------------------------------------------

@router.get("/batches", response_model=list[LiveClassBatchOption])
def list_batches_for_live_class(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ONLY_ROLES)),
):
    """Return existing active batches for Admin Google Meet assignment."""
    _ = current_user
    batches = (
        db.query(Batch)
        .filter(Batch.is_active.is_(True))
        .order_by(asc(Batch.name))
        .all()
    )
    return [
        LiveClassBatchOption(id=b.id, name=b.name, code=b.code)
        for b in batches
    ]


@router.get("/manage", response_model=LiveClassManageResponse)
def list_live_classes_for_admin(
    response: Response,
    batch_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ONLY_ROLES)),
):
    """List all batch-wise Google Meet configurations for Admin/Super Admin."""
    _ = current_user
    response.headers["Cache-Control"] = "no-store"

    query = db.query(LiveClassMeeting).outerjoin(
        Batch, Batch.id == LiveClassMeeting.batch_id
    )

    if batch_id is not None:
        query = query.filter(LiveClassMeeting.batch_id == batch_id)

    if status_filter:
        upper = status_filter.upper()
        if upper == "ACTIVE":
            query = query.filter(LiveClassMeeting.is_active.is_(True))
        elif upper == "INACTIVE":
            query = query.filter(LiveClassMeeting.is_active.is_(False))

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                LiveClassMeeting.title.ilike(term),
                LiveClassMeeting.meeting_url.ilike(term),
                Batch.name.ilike(term),
            )
        )

    items = (
        query.order_by(
            desc(LiveClassMeeting.is_active),
            desc(LiveClassMeeting.updated_at),
            desc(LiveClassMeeting.created_at),
        )
        .all()
    )

    batches = (
        db.query(Batch)
        .filter(Batch.is_active.is_(True))
        .order_by(asc(Batch.name))
        .all()
    )

    return LiveClassManageResponse(
        items=[_serialize_meeting(item) for item in items],
        batches=[
            LiveClassBatchOption(id=b.id, name=b.name, code=b.code)
            for b in batches
        ],
    )


@router.post("", response_model=LiveClassRead, status_code=status.HTTP_201_CREATED)
def create_live_class(
    payload: LiveClassCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ONLY_ROLES)),
):
    """Create a batch-specific Google Meet link (Admin/Super Admin only)."""
    _validate_batch_exists(db, payload.batch_id)
    now_utc = datetime.now(timezone.utc)

    if payload.is_active:
        _deactivate_other_active_in_batch(
            db,
            batch_id=payload.batch_id,
            now_utc=now_utc,
        )

    meeting = LiveClassMeeting(
        batch_id=payload.batch_id,
        title=payload.title,
        description=payload.description,
        meeting_url=payload.meeting_url,
        scheduled_at=payload.scheduled_at,
        is_active=payload.is_active,
        created_by=current_user.id,
        created_at=now_utc,
        updated_at=now_utc,
    )
    db.add(meeting)
    db.commit()
    db.refresh(meeting)
    return _serialize_meeting(meeting)


@router.put("/{meeting_id}", response_model=LiveClassRead)
def update_live_class(
    meeting_id: UUID,
    payload: LiveClassUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ONLY_ROLES)),
):
    """Update a batch-wise Google Meet configuration (Admin/Super Admin only)."""
    _ = current_user
    meeting = (
        db.query(LiveClassMeeting)
        .filter(LiveClassMeeting.id == meeting_id)
        .first()
    )
    if meeting is None:
        raise HTTPException(404, "Live class meeting not found.")

    changes = payload.model_dump(exclude_unset=True)
    target_batch_id = changes.get("batch_id", meeting.batch_id)
    if target_batch_id is None:
        raise HTTPException(422, "A valid batch must be selected for the meeting.")
    _validate_batch_exists(db, target_batch_id)

    now_utc = datetime.now(timezone.utc)
    final_active = bool(changes.get("is_active", meeting.is_active))
    if final_active:
        _deactivate_other_active_in_batch(
            db,
            batch_id=target_batch_id,
            exclude_meeting_id=meeting.id,
            now_utc=now_utc,
        )

    for field, value in changes.items():
        setattr(meeting, field, value)

    meeting.updated_at = now_utc
    db.commit()
    db.refresh(meeting)
    return _serialize_meeting(meeting)


@router.patch("/{meeting_id}/status", response_model=LiveClassRead)
def toggle_live_class_status(
    meeting_id: UUID,
    payload: LiveClassStatusToggle,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ONLY_ROLES)),
):
    """Activate or deactivate a batch-wise meeting (Admin/Super Admin only)."""
    _ = current_user
    meeting = (
        db.query(LiveClassMeeting)
        .filter(LiveClassMeeting.id == meeting_id)
        .first()
    )
    if meeting is None:
        raise HTTPException(404, "Live class meeting not found.")

    now_utc = datetime.now(timezone.utc)
    if payload.is_active and meeting.batch_id is not None:
        _deactivate_other_active_in_batch(
            db,
            batch_id=meeting.batch_id,
            exclude_meeting_id=meeting.id,
            now_utc=now_utc,
        )

    meeting.is_active = bool(payload.is_active)
    meeting.updated_at = now_utc
    db.commit()
    db.refresh(meeting)
    return _serialize_meeting(meeting)


@router.delete("/{meeting_id}", status_code=status.HTTP_200_OK)
def delete_live_class(
    meeting_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_ADMIN_ONLY_ROLES)),
):
    """Delete a batch-wise Google Meet configuration (Admin/Super Admin only)."""
    _ = current_user
    meeting = (
        db.query(LiveClassMeeting)
        .filter(LiveClassMeeting.id == meeting_id)
        .first()
    )
    if meeting is None:
        raise HTTPException(404, "Live class meeting not found.")

    db.delete(meeting)
    db.commit()
    return {"message": "Meeting deleted successfully."}
