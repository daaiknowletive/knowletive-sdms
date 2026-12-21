from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_roles
from app.core.roles import RoleCode
from app.db.session import get_db
from app.models.identity import User
from app.models.live_class import LiveClassMeeting
from app.schemas.live_class import (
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

_MANAGER_ROLES = (
    RoleCode.FACULTY.value,
    RoleCode.ADMIN.value,
    RoleCode.SUPER_ADMIN.value,
)


def _serialize_meeting(meeting: LiveClassMeeting) -> LiveClassRead:
    creator_name = None
    if getattr(meeting, "creator", None) is not None:
        creator_name = meeting.creator.full_name
    return LiveClassRead(
        id=meeting.id,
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


@router.get("/current", response_model=LiveClassRead | None)
def get_current_live_class(
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the latest active Google Meet session for students and staff (read-only)."""
    _ = current_user
    response.headers["Cache-Control"] = "no-store"
    meeting = (
        db.query(LiveClassMeeting)
        .filter(LiveClassMeeting.is_active.is_(True))
        .order_by(desc(LiveClassMeeting.updated_at), desc(LiveClassMeeting.created_at))
        .first()
    )
    return _serialize_meeting(meeting) if meeting else None


@router.get("/manage", response_model=LiveClassManageResponse)
def list_live_classes_for_management(
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_MANAGER_ROLES)),
):
    """Return the latest configured meeting (active or disabled) plus history for faculty/admin."""
    _ = current_user
    response.headers["Cache-Control"] = "no-store"
    items = (
        db.query(LiveClassMeeting)
        .order_by(desc(LiveClassMeeting.updated_at), desc(LiveClassMeeting.created_at))
        .limit(20)
        .all()
    )
    serialized = [_serialize_meeting(item) for item in items]
    return LiveClassManageResponse(
        current=serialized[0] if serialized else None,
        items=serialized,
    )


@router.post("", response_model=LiveClassRead, status_code=status.HTTP_201_CREATED)
def create_live_class(
    payload: LiveClassCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*_MANAGER_ROLES)),
):
    """Publish a new Google Meet live class link."""
    now_utc = datetime.now(timezone.utc)
    if payload.is_active:
        # Deactivate previous active meetings so students always see one unambiguous current class.
        db.query(LiveClassMeeting).filter(
            LiveClassMeeting.is_active.is_(True)
        ).update(
            {
                LiveClassMeeting.is_active: False,
                LiveClassMeeting.updated_at: now_utc,
            },
            synchronize_session=False,
        )

    meeting = LiveClassMeeting(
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
    current_user: User = Depends(require_roles(*_MANAGER_ROLES)),
):
    """Update an existing Google Meet live class link, details, or status."""
    _ = current_user
    meeting = (
        db.query(LiveClassMeeting)
        .filter(LiveClassMeeting.id == meeting_id)
        .first()
    )
    if meeting is None:
        raise HTTPException(404, "Live class meeting not found.")

    changes = payload.model_dump(exclude_unset=True)
    now_utc = datetime.now(timezone.utc)

    if changes.get("is_active") is True:
        db.query(LiveClassMeeting).filter(
            LiveClassMeeting.id != meeting.id,
            LiveClassMeeting.is_active.is_(True),
        ).update(
            {
                LiveClassMeeting.is_active: False,
                LiveClassMeeting.updated_at: now_utc,
            },
            synchronize_session=False,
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
    current_user: User = Depends(require_roles(*_MANAGER_ROLES)),
):
    """Enable or disable a live class meeting without deleting its URL or metadata."""
    _ = current_user
    meeting = (
        db.query(LiveClassMeeting)
        .filter(LiveClassMeeting.id == meeting_id)
        .first()
    )
    if meeting is None:
        raise HTTPException(404, "Live class meeting not found.")

    now_utc = datetime.now(timezone.utc)
    if payload.is_active:
        db.query(LiveClassMeeting).filter(
            LiveClassMeeting.id != meeting.id,
            LiveClassMeeting.is_active.is_(True),
        ).update(
            {
                LiveClassMeeting.is_active: False,
                LiveClassMeeting.updated_at: now_utc,
            },
            synchronize_session=False,
        )

    meeting.is_active = bool(payload.is_active)
    meeting.updated_at = now_utc
    db.commit()
    db.refresh(meeting)
    return _serialize_meeting(meeting)
