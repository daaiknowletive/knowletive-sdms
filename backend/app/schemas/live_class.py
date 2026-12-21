from datetime import datetime
import re
from urllib.parse import urlparse
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


_MEET_CODE_RE = re.compile(r"^/[a-zA-Z0-9-]+(?:/[a-zA-Z0-9_-]+)*/?$")


def validate_google_meet_url(raw_url: str) -> str:
    """Validate and normalize a legitimate Google Meet HTTPS URL."""
    cleaned = (raw_url or "").strip()
    if not cleaned:
        raise ValueError("Google Meet URL is required.")
    if any(ch.isspace() for ch in cleaned):
        raise ValueError("Google Meet URL must not contain spaces.")

    try:
        parsed = urlparse(cleaned)
    except ValueError as exc:
        raise ValueError("Invalid Google Meet URL format.") from exc

    if parsed.scheme.lower() != "https":
        raise ValueError("Google Meet URL must start with https://.")
    if (parsed.hostname or "").lower() != "meet.google.com":
        raise ValueError(
            "Enter a valid Google Meet link (for example, https://meet.google.com/abc-defg-hij)."
        )
    if not parsed.path or parsed.path == "/" or not _MEET_CODE_RE.match(parsed.path):
        raise ValueError(
            "Enter a complete Google Meet room link (for example, https://meet.google.com/abc-defg-hij)."
        )

    return cleaned


class LiveClassBatchOption(BaseModel):
    id: UUID
    name: str
    code: str | None = None


class LiveClassCreate(BaseModel):
    batch_id: UUID
    title: str | None = Field(default=None, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    meeting_url: str = Field(..., min_length=1, max_length=500)
    scheduled_at: datetime | None = None
    is_active: bool = True

    @field_validator("meeting_url")
    @classmethod
    def check_meet_url(cls, value: str) -> str:
        return validate_google_meet_url(value)

    @field_validator("title", "description")
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class LiveClassUpdate(BaseModel):
    batch_id: UUID | None = None
    title: str | None = Field(default=None, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    meeting_url: str | None = Field(default=None, min_length=1, max_length=500)
    scheduled_at: datetime | None = None
    is_active: bool | None = None

    @field_validator("meeting_url")
    @classmethod
    def check_meet_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return validate_google_meet_url(value)

    @field_validator("title", "description")
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class LiveClassStatusToggle(BaseModel):
    is_active: bool


class LiveClassRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    batch_id: UUID | None = None
    batch_name: str | None = None
    batch_code: str | None = None
    title: str | None = None
    description: str | None = None
    meeting_url: str
    scheduled_at: datetime | None = None
    is_active: bool
    created_by: UUID | None = None
    created_by_name: str | None = None
    created_at: datetime
    updated_at: datetime


class LiveClassManageResponse(BaseModel):
    items: list[LiveClassRead]
    batches: list[LiveClassBatchOption] = []
