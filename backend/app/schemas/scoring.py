
from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


# =========================================================
# ENUMS
# =========================================================

SCORING_PERIOD_STATUSES = {
    "DRAFT",
    "ACTIVE",
    "COMPLETED",
}

STUDENT_SCORE_STATUSES = {
    "DRAFT",
    "PUBLISHED",
}


# =========================================================
# SCORING CATEGORY SCHEMAS
# =========================================================

class ScoringCategoryBase(BaseModel):
    code: str = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=150)
    description: str | None = None
    weight: Decimal = Field(ge=0, max_digits=6, decimal_places=2)
    max_points: Decimal = Field(
        default=Decimal("100"),
        gt=0,
        max_digits=6,
        decimal_places=2,
    )
    is_active: bool = True

    @field_validator("code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        return value.strip().upper()

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Category name cannot be empty.")

        return value


class ScoringCategoryCreate(ScoringCategoryBase):
    pass


class ScoringCategoryUpdate(BaseModel):
    code: str | None = Field(
        default=None,
        min_length=1,
        max_length=50,
    )
    name: str | None = Field(
        default=None,
        min_length=1,
        max_length=150,
    )
    description: str | None = None
    weight: Decimal | None = Field(
        default=None,
        ge=0,
        max_digits=6,
        decimal_places=2,
    )
    max_points: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=6,
        decimal_places=2,
    )
    is_active: bool | None = None

    @field_validator("code")
    @classmethod
    def normalize_code(cls, value):
        if value is not None:
            return value.strip().upper()
        return value

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        if value is not None:
            value = value.strip()

            if not value:
                raise ValueError("Category name cannot be empty.")

        return value


class ScoringCategoryResponse(ScoringCategoryBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_at: datetime


# =========================================================
# SCORING PERIOD SCHEMAS
# =========================================================

class ScoringPeriodBase(BaseModel):
    batch_id: UUID
    name: str = Field(min_length=1, max_length=150)
    start_date: date
    end_date: date
    total_points: Decimal = Field(
        default=Decimal("100"),
        gt=0,
        max_digits=7,
        decimal_places=2,
    )

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Scoring period name cannot be empty.")

        return value

    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_date < self.start_date:
            raise ValueError(
                "End date cannot be before start date."
            )

        return self


class ScoringPeriodCreate(ScoringPeriodBase):
    pass


class ScoringPeriodUpdate(BaseModel):
    name: str | None = Field(
        default=None,
        min_length=1,
        max_length=150,
    )
    start_date: date | None = None
    end_date: date | None = None
    total_points: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=7,
        decimal_places=2,
    )

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        if value is not None:
            value = value.strip()

            if not value:
                raise ValueError("Scoring period name cannot be empty.")

        return value

    @model_validator(mode="after")
    def validate_dates(self):
        if (
            self.start_date is not None
            and self.end_date is not None
            and self.end_date < self.start_date
        ):
            raise ValueError(
                "End date cannot be before start date."
            )

        return self


class ScoringPeriodStatusUpdate(BaseModel):
    status: str

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str) -> str:
        value = value.upper()

        if value not in SCORING_PERIOD_STATUSES:
            raise ValueError("Invalid scoring period status.")

        return value


class ScoringBatchResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    code: str | None = None


class ScoringPeriodResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    batch_id: UUID
    batch: ScoringBatchResponse | None = None
    name: str
    start_date: date
    end_date: date
    total_points: Decimal
    status: str
    created_by: UUID
    created_at: datetime

# =========================================================
# ELIGIBLE STUDENTS SCHEMA
# =========================================================

class EligibleStudentUserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    full_name: str
    email: str


class EligibleStudentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    student_code: str
    roll_number: str | None = None
    status: str
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None
    user: EligibleStudentUserResponse

    @model_validator(mode="after")
    def sync_profile_pic(self):
        if self.profile_pic_url is None and self.profile_photo_url is not None:
            self.profile_pic_url = self.profile_photo_url
        return self

# =========================================================
# STUDENT SCORE DETAIL SCHEMAS
# =========================================================

class StudentScoreDetailCreate(BaseModel):
    category_id: UUID
    awarded_points: Decimal = Field(
        ge=0,
        max_digits=6,
        decimal_places=2,
    )
    feedback: str | None = None


class StudentScoreDetailUpdate(BaseModel):
    awarded_points: Decimal | None = Field(
        default=None,
        ge=0,
        max_digits=6,
        decimal_places=2,
    )
    feedback: str | None = None


class StudentScoreDetailResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    score_id: UUID
    category_id: UUID
    awarded_points: Decimal
    feedback: str | None = None
    category: ScoringCategoryResponse | None = None


# =========================================================
# STUDENT SCORE SCHEMAS
# =========================================================

class StudentScoreCreate(BaseModel):
    student_id: UUID
    period_id: UUID
    remarks: str | None = None
    details: list[StudentScoreDetailCreate] = Field(
        min_length=1
    )

    @model_validator(mode="after")
    def validate_unique_categories(self):
        category_ids = [
            detail.category_id for detail in self.details
        ]

        if len(category_ids) != len(set(category_ids)):
            raise ValueError(
                "Duplicate scoring categories are not allowed."
            )

        return self


class StudentScoreUpdate(BaseModel):
    remarks: str | None = None
    details: list[StudentScoreDetailCreate] | None = Field(
        default=None,
        min_length=1,
    )

    @model_validator(mode="after")
    def validate_unique_categories(self):
        if self.details is not None:
            category_ids = [
                detail.category_id for detail in self.details
            ]

            if len(category_ids) != len(set(category_ids)):
                raise ValueError(
                    "Duplicate scoring categories are not allowed."
                )

        return self


class ScorePersonUserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    full_name: str


class ScoreStudentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    student_code: str
    roll_number: str | None = None
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None
    user: ScorePersonUserResponse

    @model_validator(mode="after")
    def sync_profile_pic(self):
        if self.profile_pic_url is None and self.profile_photo_url is not None:
            self.profile_pic_url = self.profile_photo_url
        return self


class ScoreFacultyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    employee_code: str
    user: ScorePersonUserResponse


class StudentScoreResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    student_id: UUID
    period_id: UUID
    total_score: Decimal
    remarks: str | None = None
    status: str
    evaluated_by: UUID
    evaluated_at: datetime
    student: ScoreStudentResponse | None = None
    evaluator: ScoreFacultyResponse | None = None
    period: ScoringPeriodResponse | None = None
    details: list[StudentScoreDetailResponse] = Field(
        default_factory=list
    )


# =========================================================
# PAGINATION SCHEMAS
# =========================================================

class PaginationResponse(BaseModel):
    page: int
    page_size: int
    total: int
    total_pages: int


class ScoringPeriodListResponse(BaseModel):
    items: list[ScoringPeriodResponse]
    pagination: PaginationResponse


class StudentScoreListResponse(BaseModel):
    items: list[StudentScoreResponse]
    pagination: PaginationResponse


# =========================================================
# SCORING SUMMARY SCHEMA
# =========================================================

class ScoringSummaryResponse(BaseModel):
    period_id: UUID
    period_name: str
    batch_id: UUID
    period_status: str
    total_students: int
    average_score: Decimal | None = None
    highest_score: Decimal | None = None
    lowest_score: Decimal | None = None
