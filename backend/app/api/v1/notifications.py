
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.permissions import PermissionCode
from app.core.dependencies import require_permissions

from app.schemas.notification import (
    AnnouncementCreate,
    AnnouncementUpdate,
    AnnouncementResponse,
    NotificationResponse,
)

from app.services.notification_service import NotificationService


router = APIRouter(
    prefix="/notifications",
    tags=["Notifications and Announcements"],
)


# -------------------------
# Announcement Management
# -------------------------

@router.get("/announcements")
def list_announcements(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_MANAGE.value)
    ),
):
    return NotificationService(db).list_announcements(current_user)


@router.post(
    "/announcements",
    response_model=AnnouncementResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_announcement(
    payload: AnnouncementCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_MANAGE.value)
    ),
):
    return NotificationService(db).create_announcement(
        payload,
        current_user,
    )


@router.put(
    "/announcements/{announcement_id}",
    response_model=AnnouncementResponse,
)
def update_announcement(
    announcement_id: UUID,
    payload: AnnouncementUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_MANAGE.value)
    ),
):
    return NotificationService(db).update_announcement(
        announcement_id,
        payload,
        current_user,
    )


@router.post("/announcements/{announcement_id}/publish")
def publish_announcement(
    announcement_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_MANAGE.value)
    ),
):
    return NotificationService(db).publish_announcement(
        announcement_id,
        current_user,
    )


@router.post(
    "/announcements/{announcement_id}/archive",
    response_model=AnnouncementResponse,
)
def archive_announcement(
    announcement_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_MANAGE.value)
    ),
):
    return NotificationService(db).archive_announcement(
        announcement_id,
        current_user,
    )


# -------------------------
# Personal Notifications
# -------------------------

@router.get(
    "",
)
def list_my_notifications(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_VIEW.value)
    ),
):
    return NotificationService(db).list_my_notifications(
        current_user,
        page,
        page_size,
    )


@router.post(
    "/{notification_id}/read",
    response_model=NotificationResponse,
)
def mark_notification_read(
    notification_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_VIEW.value)
    ),
):
    return NotificationService(db).mark_notification_read(
        notification_id,
        current_user,
    )


@router.post("/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_VIEW.value)
    ),
):
    return NotificationService(db).mark_all_notifications_read(
        current_user,
    )
