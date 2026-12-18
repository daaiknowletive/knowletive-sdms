from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Request
from sqlalchemy.orm import Session

from app.core.dependencies import require_roles
from app.core.roles import RoleCode
from app.db.session import get_db
from app.schemas.email_notification import (
    EmailConfigurationRead,
    EmailConfigurationUpdate,
    EmailNotificationDetail,
    EmailNotificationHistoryResponse,
    RetryEmailResponse,
    SendTestEmailRequest,
    SendTestEmailResponse,
    TestConnectionRequest,
    TestConnectionResponse,
    WeeklySummaryTriggerRequest,
    WeeklySummaryTriggerResponse,
)
from app.services.email_notification_service import EmailNotificationService


router = APIRouter(
    prefix="/email",
    tags=["Email Notifications"],
)


# -------------------------
# Admin Configuration
# -------------------------

@router.get("/config", response_model=EmailConfigurationRead)
def get_email_configuration(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value)
    ),
):
    return EmailNotificationService(db).get_configuration(current_user)


@router.put("/config", response_model=EmailConfigurationRead)
def update_email_configuration(
    payload: EmailConfigurationUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value)
    ),
):
    return EmailNotificationService(db).update_configuration(payload, current_user)


@router.post("/config/test-connection", response_model=TestConnectionResponse)
def test_brevo_connection(
    payload: TestConnectionRequest,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value)
    ),
):
    return EmailNotificationService(db).test_connection(payload, current_user)


@router.post("/config/send-test", response_model=SendTestEmailResponse)
def send_test_email(
    payload: SendTestEmailRequest,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value)
    ),
):
    return EmailNotificationService(db).send_test_email(payload, current_user)


# -------------------------
# Notification History & Controls
# -------------------------

@router.get("/notifications", response_model=EmailNotificationHistoryResponse)
def list_email_notifications(
    search: str | None = Query(default=None),
    batch_id: UUID | None = Query(default=None),
    notification_type: str | None = Query(default=None),
    status: str | None = Query(default=None),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value)
    ),
):
    return EmailNotificationService(db).get_history(
        current_user=current_user,
        search=search,
        batch_id=batch_id,
        notification_type=notification_type,
        status_filter=status,
        start_date=start_date,
        end_date=end_date,
        page=page,
        page_size=page_size,
    )


@router.get("/notifications/filter-options")
def get_email_filter_options(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value)
    ),
):
    return EmailNotificationService(db).list_filter_options(current_user)


@router.get("/notifications/{log_id}", response_model=EmailNotificationDetail)
def get_email_notification_detail(
    log_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value)
    ),
):
    return EmailNotificationService(db).get_detail(log_id, current_user)


@router.post("/notifications/{log_id}/retry", response_model=RetryEmailResponse)
def retry_email_notification(
    log_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value)
    ),
):
    item = EmailNotificationService(db).retry_notification(log_id, current_user)
    return RetryEmailResponse(
        message="Email retry executed.",
        item=item,
    )


@router.post("/queue/process")
def process_email_queue(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value)
    ),
):
    return EmailNotificationService(db).trigger_process_queue_admin(current_user)


@router.post("/weekly-summary/send", response_model=WeeklySummaryTriggerResponse)
def send_weekly_attendance_summary(
    payload: WeeklySummaryTriggerRequest,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value)
    ),
):
    return EmailNotificationService(db).trigger_weekly_summaries(payload, current_user)


# -------------------------
# Brevo Transactional Webhook
# -------------------------

@router.post("/webhooks/brevo")
async def receive_brevo_webhook(
    request: Request,
    token: str | None = Query(default=None),
    x_brevo_webhook_token: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    payload = await request.json()
    provided = x_brevo_webhook_token or authorization or token
    return EmailNotificationService(db).process_brevo_webhook(
        payload,
        provided_token=provided,
    )
