
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CommunicationMessageCreate(BaseModel):
    message: str = Field(min_length=1, max_length=5000)


class CommunicationMessageResponse(BaseModel):
    id: UUID
    conversation_id: UUID
    sender_id: UUID
    sender_name: str
    sender_role: str
    sender_profile_pic_url: str | None = None
    message: str
    created_at: datetime


class CommunicationConversationResponse(BaseModel):
    id: UUID
    student_id: UUID
    student_name: str
    student_profile_pic_url: str | None = None
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None
    batch_id: UUID
    batch_name: str
    faculty_names: list[str]
    unread_count: int
    last_message: str | None = None
    last_message_at: datetime | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CommunicationConversationDetailResponse(
    CommunicationConversationResponse
):
    messages: list[CommunicationMessageResponse]
