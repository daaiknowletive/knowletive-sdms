from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


EmailProviderType = Literal["BREVO"]
EmailNotificationType = Literal[
    "ATTENDANCE_ABSENT",
    "NOTICE",
    "LOW_ATTENDANCE",
    "WEEKLY_SUMMARY",
    "TEST",
]
EmailDeliveryStatus = Literal[
    "PENDING",
    "RETRYING",
    "QUEUED_QUOTA",
    "SENT",
    "DELIVERED",
    "OPENED",
    "CLICKED",
    "BOUNCED",
    "BLOCKED",
    "FAILED",
]


class EmailConfigurationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID | None = None
    provider: str = "BREVO"
    has_api_key: bool = False
    api_key_masked: str | None = None
    sender_name: str = "Student Management System"
    sender_email: str | None = None
    test_email: str | None = None
    is_enabled: bool = False
    low_attendance_threshold: float = 75.0
    low_attendance_cooldown_days: int = 7
    daily_send_limit: int = 300
    has_webhook_secret: bool = False
    webhook_secret_masked: str | None = None
    last_tested_at: datetime | None = None
    last_test_status: str | None = None
    last_test_error: str | None = None
    updated_at: datetime | None = None


class EmailConfigurationUpdate(BaseModel):
    provider: EmailProviderType = "BREVO"
    api_key: str | None = Field(default=None, max_length=500)
    sender_name: str = Field(..., min_length=1, max_length=150)
    sender_email: EmailStr
    test_email: EmailStr | None = None
    is_enabled: bool = False
    low_attendance_threshold: float = Field(default=75.0, ge=1.0, le=99.0)
    low_attendance_cooldown_days: int = Field(default=7, ge=0, le=90)
    daily_send_limit: int = Field(default=300, ge=1, le=100000)
    webhook_secret: str | None = Field(default=None, max_length=255)
    clear_webhook_secret: bool = False


class TestConnectionRequest(BaseModel):
    api_key: str | None = Field(default=None, max_length=500)


class TestConnectionResponse(BaseModel):
    ok: bool
    message: str
    account_email: str | None = None
    tested_at: datetime


class SendTestEmailRequest(BaseModel):
    test_email: EmailStr | None = None
    api_key: str | None = Field(default=None, max_length=500)
    sender_name: str | None = Field(default=None, max_length=150)
    sender_email: EmailStr | None = None


class SendTestEmailResponse(BaseModel):
    ok: bool
    message: str
    notification_id: UUID | None = None
    provider_message_id: str | None = None


class EmailNotificationEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    event_type: str
    provider_message_id: str | None = None
    reason: str | None = None
    occurred_at: datetime


class EmailNotificationLogItem(BaseModel):
    id: UUID
    recipient_student_id: UUID | None = None
    recipient_student_code: str | None = None
    recipient_name: str
    recipient_email: str
    batch_id: UUID | None = None
    batch_name: str | None = None
    notification_type: str
    subject: str
    status: str
    provider: str
    provider_message_id: str | None = None
    retry_count: int
    max_retries: int
    next_retry_at: datetime | None = None
    last_event: str | None = None
    last_event_at: datetime | None = None
    error_message: str | None = None
    sent_at: datetime | None = None
    delivered_at: datetime | None = None
    created_at: datetime


class EmailNotificationDetail(EmailNotificationLogItem):
    html_body: str
    text_body: str | None = None
    reference_type: str | None = None
    reference_id: UUID | None = None
    events: list[EmailNotificationEventRead] = []


class EmailNotificationSummaryKPIs(BaseModel):
    total_emails: int = 0
    sent_emails: int = 0
    delivered_emails: int = 0
    opened_emails: int = 0
    failed_emails: int = 0
    pending_emails: int = 0
    attendance_notifications: int = 0
    notice_notifications: int = 0
    low_attendance_warnings: int = 0
    weekly_summary_notifications: int = 0
    daily_sent_today: int = 0
    daily_send_limit: int = 300


class EmailNotificationHistoryResponse(BaseModel):
    kpis: EmailNotificationSummaryKPIs
    items: list[EmailNotificationLogItem]
    total: int
    page: int
    page_size: int


class RetryEmailResponse(BaseModel):
    message: str
    item: EmailNotificationLogItem


class WeeklySummaryTriggerRequest(BaseModel):
    batch_id: UUID | None = None
    as_of_date: date | None = None


class WeeklySummaryTriggerResponse(BaseModel):
    message: str
    queued_count: int
    processed_count: int = 0
