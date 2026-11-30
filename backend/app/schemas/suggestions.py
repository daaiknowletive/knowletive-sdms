
from datetime import datetime
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
)


# ==========================================
# CREATE SUGGESTION
# ==========================================

class SuggestionCreate(BaseModel):

    category: str = Field(
        ...,
        min_length=2,
        max_length=80,
    )

    subject: str = Field(
        ...,
        min_length=3,
        max_length=255,
    )

    description: str = Field(
        ...,
        min_length=10,
        max_length=5000,
    )

    @field_validator(
        "category",
        "subject",
        "description",
    )
    @classmethod
    def validate_text(cls, value):
        value = value.strip()

        if not value:
            raise ValueError("This field cannot be empty.")

        return value

    @field_validator("category")
    @classmethod
    def normalize_category(cls, value):
        return value.upper()


# ==========================================
# SUPER ADMIN REPLY
# ==========================================

class SuggestionReplyCreate(BaseModel):

    admin_reply: str = Field(
        ...,
        min_length=2,
        max_length=5000,
    )

    @field_validator("admin_reply")
    @classmethod
    def validate_admin_reply(cls, value):
        value = value.strip()

        if not value:
            raise ValueError("Reply cannot be empty.")

        return value


# ==========================================
# SUGGESTION RESPONSE
# ==========================================

class SuggestionResponse(BaseModel):

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    submitted_by_id: UUID
    category: str
    subject: str
    description: str
    created_at: datetime
    submitted_by_name: str

    # Super Admin reply details
    admin_reply: str | None = None
    replied_by_id: UUID | None = None
    replied_at: datetime | None = None
    replied_by_name: str | None = None


# ==========================================
# PAGINATED RESPONSE
# ==========================================

class SuggestionPaginatedResponse(BaseModel):

    items: list[SuggestionResponse]

    total: int

    page: int

    page_size: int
