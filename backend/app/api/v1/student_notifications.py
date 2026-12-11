from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import require_permissions
from app.core.permissions import PermissionCode
from app.db.session import get_db
from app.schemas.student_notification import (
    MarkAllReadResponse,
    MarkModuleReadRequest,
    MarkModuleReadResponse,
    SidebarBadgesResponse,
    StudentNotificationItem,
    StudentNotificationListResponse,
)
from app.services.student_notification_service import StudentNotificationService


router = APIRouter(
    prefix="/student",
    tags=["Student Notifications"],
)


@router.get(
    "/sidebar-badges",
    response_model=SidebarBadgesResponse,
)
def get_student_sidebar_badges(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_VIEW.value)
    ),
):
    return StudentNotificationService(db).get_sidebar_badges(current_user)


@router.post(
    "/sidebar-badges/mark-read",
    response_model=MarkModuleReadResponse,
)
def mark_student_sidebar_module_read(
    payload: MarkModuleReadRequest,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_VIEW.value)
    ),
):
    return StudentNotificationService(db).mark_module_read(
        current_user,
        payload.module,
    )


@router.get(
    "/notifications",
    response_model=StudentNotificationListResponse,
)
def list_student_notifications(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    module: str | None = Query(None),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_VIEW.value)
    ),
):
    return StudentNotificationService(db).list_notifications(
        current_user,
        page=page,
        page_size=page_size,
        module_slug=module,
    )


@router.post(
    "/notifications/{notification_id}/mark-read",
    response_model=StudentNotificationItem,
)
def mark_student_notification_read(
    notification_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_VIEW.value)
    ),
):
    return StudentNotificationService(db).mark_single_notification_read(
        current_user,
        notification_id,
    )


@router.post(
    "/notifications/mark-all-read",
    response_model=MarkAllReadResponse,
)
def mark_all_student_notifications_read(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.NOTIFICATIONS_VIEW.value)
    ),
):
    return StudentNotificationService(db).mark_all_read(current_user)
