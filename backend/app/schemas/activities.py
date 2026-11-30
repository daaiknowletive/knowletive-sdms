
from datetime import date, datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)

from app.models.activities import (
    ActivityStatus,
    ActivityType,
    ParticipationStatus,
)


# ============================================================
# ACTIVITY SCHEMAS
# ============================================================

class ActivityBase(BaseModel):
    title: str = Field(
        ...,
        min_length=2,
        max_length=200,
    )

    description: Optional[str] = None

    activity_type: ActivityType

    domain_id: Optional[UUID] = None

    coordinator_id: Optional[UUID] = None

    start_date: date

    end_date: Optional[date] = None

    venue: Optional[str] = Field(
        default=None,
        max_length=255,
    )

    maximum_participants: Optional[int] = Field(
        default=None,
        gt=0,
    )

    status: ActivityStatus = ActivityStatus.PLANNED

    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_date and self.end_date < self.start_date:
            raise ValueError(
                "Activity end date cannot be before start date."
            )

        return self


class ActivityCreate(ActivityBase):
    batch_ids: list[UUID] = Field(
        ...,
        min_length=1,
    )


class ActivityUpdate(BaseModel):
    title: Optional[str] = Field(
        default=None,
        min_length=2,
        max_length=200,
    )

    description: Optional[str] = None

    activity_type: Optional[ActivityType] = None

    domain_id: Optional[UUID] = None

    coordinator_id: Optional[UUID] = None

    start_date: Optional[date] = None

    end_date: Optional[date] = None

    venue: Optional[str] = Field(
        default=None,
        max_length=255,
    )

    maximum_participants: Optional[int] = Field(
        default=None,
        gt=0,
    )

    status: Optional[ActivityStatus] = None

    batch_ids: Optional[list[UUID]] = Field(
        default=None,
        min_length=1,
    )

    @model_validator(mode="after")
    def validate_dates(self):
        if (
            self.start_date is not None
            and self.end_date is not None
            and self.end_date < self.start_date
        ):
            raise ValueError(
                "Activity end date cannot be before start date."
            )

        return self


class ActivityResponse(ActivityBase):
    model_config = ConfigDict(
        from_attributes=True,
    )

    id: UUID

    created_by: UUID

    created_at: datetime

    updated_at: datetime

    batch_ids: list[UUID] = Field(
        default_factory=list,
    )


class ActivityListResponse(BaseModel):
    items: list[ActivityResponse]

    pagination: dict


# ============================================================
# ACTIVITY PARTICIPANT SCHEMAS
# ============================================================

class ActivityParticipantCreate(BaseModel):
    student_id: UUID


class ActivityParticipantUpdate(BaseModel):
    status: Optional[ParticipationStatus] = None

    score: Optional[Decimal] = Field(
        default=None,
        ge=0,
        max_digits=7,
        decimal_places=2,
    )

    feedback: Optional[str] = None


class ActivityParticipantResponse(BaseModel):
    model_config = ConfigDict(
        from_attributes=True,
    )

    id: UUID

    activity_id: UUID

    student_id: UUID

    status: ParticipationStatus

    score: Optional[Decimal] = None

    feedback: Optional[str] = None

    registered_at: datetime


class ActivityParticipantListResponse(BaseModel):
    items: list[ActivityParticipantResponse]
    total: int
