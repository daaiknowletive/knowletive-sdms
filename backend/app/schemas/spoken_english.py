
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
)


# =========================================================
# STATUS CONSTANTS
# =========================================================

SPOKEN_LESSON_TYPES = {
    "GENERAL",
    "GRAMMAR",
    "SPEAKING",
    "LISTENING",
    "PRONUNCIATION",
    "VOCABULARY",
}

SPOKEN_DIFFICULTIES = {
    "BEGINNER",
    "INTERMEDIATE",
    "ADVANCED",
}

SPOKEN_LESSON_STATUSES = {
    "DRAFT",
    "PUBLISHED",
    "ARCHIVED",
}

SPOKEN_MATERIAL_TYPES = {
    "PDF",
    "PPT",
    "AUDIO",
    "VIDEO",
    "LINK",
    "OTHER",
}

SPOKEN_ASSIGNMENT_TYPES = {
    "SPEAKING",
    "WRITING",
    "LISTENING",
    "GRAMMAR",
}

SPOKEN_ASSIGNMENT_STATUSES = {
    "DRAFT",
    "PUBLISHED",
    "CLOSED",
    "ARCHIVED",
}

SPOKEN_SUBMISSION_STATUSES = {
    "SUBMITTED",
    "EVALUATED",
    "RETURNED",
}


# =========================================================
# LESSON SCHEMAS
# =========================================================

class SpokenEnglishLessonCreate(BaseModel):
    batch_id: UUID | None = None

    title: str = Field(min_length=2, max_length=255)
    description: str | None = None
    content: str | None = None

    lesson_type: str = "GENERAL"
    difficulty: str = "BEGINNER"
    status: str = "DRAFT"

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Lesson title cannot be empty.")

        return value

    @field_validator("lesson_type")
    @classmethod
    def validate_lesson_type(cls, value: str) -> str:
        value = value.upper()

        if value not in SPOKEN_LESSON_TYPES:
            raise ValueError("Invalid lesson type.")

        return value

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, value: str) -> str:
        value = value.upper()

        if value not in SPOKEN_DIFFICULTIES:
            raise ValueError("Invalid difficulty.")

        return value

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str) -> str:
        value = value.upper()

        if value not in SPOKEN_LESSON_STATUSES:
            raise ValueError("Invalid lesson status.")

        return value


class SpokenEnglishLessonUpdate(BaseModel):
    batch_id: UUID | None = None

    title: str | None = Field(
        default=None,
        min_length=2,
        max_length=255,
    )

    description: str | None = None
    content: str | None = None
    lesson_type: str | None = None
    difficulty: str | None = None
    status: str | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value):
        if value is not None:
            value = value.strip()

            if not value:
                raise ValueError("Lesson title cannot be empty.")

        return value

    @field_validator("lesson_type")
    @classmethod
    def validate_lesson_type(cls, value):
        if value is not None:
            value = value.upper()

            if value not in SPOKEN_LESSON_TYPES:
                raise ValueError("Invalid lesson type.")

        return value

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, value):
        if value is not None:
            value = value.upper()

            if value not in SPOKEN_DIFFICULTIES:
                raise ValueError("Invalid difficulty.")

        return value

    @field_validator("status")
    @classmethod
    def validate_status(cls, value):
        if value is not None:
            value = value.upper()

            if value not in SPOKEN_LESSON_STATUSES:
                raise ValueError("Invalid lesson status.")

        return value


class SpokenEnglishLessonResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    batch_id: UUID | None = None
    created_by: UUID

    title: str
    description: str | None = None
    content: str | None = None

    lesson_type: str
    difficulty: str
    status: str

    published_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


# =========================================================
# LESSON MATERIAL SCHEMAS
# =========================================================

class SpokenEnglishMaterialCreate(BaseModel):
    lesson_id: UUID

    title: str = Field(min_length=2, max_length=255)
    material_type: str

    external_url: str | None = Field(
        default=None,
        max_length=1000,
    )

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Material title cannot be empty.")

        return value

    @field_validator("material_type")
    @classmethod
    def validate_material_type(cls, value: str) -> str:
        value = value.upper()

        if value not in SPOKEN_MATERIAL_TYPES:
            raise ValueError("Invalid material type.")

        return value


class SpokenEnglishMaterialResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    lesson_id: UUID
    uploaded_by: UUID

    title: str
    material_type: str

    original_filename: str | None = None
    content_type: str | None = None
    file_size: int | None = None

    external_url: str | None = None
    created_at: datetime


# =========================================================
# VOCABULARY SCHEMAS
# =========================================================

class SpokenEnglishVocabularyCreate(BaseModel):
    word: str = Field(min_length=1, max_length=150)
    meaning: str = Field(min_length=1)

    pronunciation: str | None = Field(
        default=None,
        max_length=255,
    )

    example_sentence: str | None = None
    synonyms: str | None = None

    difficulty: str = "BEGINNER"
    is_word_of_the_day: bool = False
    is_active: bool = True

    @field_validator("word")
    @classmethod
    def validate_word(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Vocabulary word cannot be empty.")

        return value

    @field_validator("meaning")
    @classmethod
    def validate_meaning(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Meaning cannot be empty.")

        return value

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, value: str) -> str:
        value = value.upper()

        if value not in SPOKEN_DIFFICULTIES:
            raise ValueError("Invalid difficulty.")

        return value


class SpokenEnglishVocabularyUpdate(BaseModel):
    word: str | None = Field(
        default=None,
        min_length=1,
        max_length=150,
    )

    meaning: str | None = None
    pronunciation: str | None = None
    example_sentence: str | None = None
    synonyms: str | None = None

    difficulty: str | None = None
    is_word_of_the_day: bool | None = None
    is_active: bool | None = None

    @field_validator("word")
    @classmethod
    def validate_word(cls, value):
        if value is not None:
            value = value.strip()

            if not value:
                raise ValueError("Vocabulary word cannot be empty.")

        return value

    @field_validator("meaning")
    @classmethod
    def validate_meaning(cls, value):
        if value is not None:
            value = value.strip()

            if not value:
                raise ValueError("Meaning cannot be empty.")

        return value

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, value):
        if value is not None:
            value = value.upper()

            if value not in SPOKEN_DIFFICULTIES:
                raise ValueError("Invalid difficulty.")

        return value


class SpokenEnglishVocabularyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_by: UUID

    word: str
    meaning: str
    pronunciation: str | None = None
    example_sentence: str | None = None
    synonyms: str | None = None

    difficulty: str
    is_word_of_the_day: bool
    is_active: bool

    created_at: datetime


# =========================================================
# PRACTICE ASSIGNMENT SCHEMAS
# =========================================================

class SpokenEnglishAssignmentCreate(BaseModel):
    lesson_id: UUID | None = None
    batch_id: UUID

    title: str = Field(min_length=2, max_length=255)
    description: str | None = None
    instructions: str | None = None

    assignment_type: str = "SPEAKING"
    due_at: datetime | None = None

    max_marks: Decimal = Field(
        default=Decimal("100"),
        gt=0,
        max_digits=8,
        decimal_places=2,
    )

    allow_resubmissions: bool = True
    status: str = "DRAFT"

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Assignment title cannot be empty.")

        return value

    @field_validator("assignment_type")
    @classmethod
    def validate_assignment_type(cls, value: str) -> str:
        value = value.upper()

        if value not in SPOKEN_ASSIGNMENT_TYPES:
            raise ValueError("Invalid assignment type.")

        return value

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str) -> str:
        value = value.upper()

        if value not in SPOKEN_ASSIGNMENT_STATUSES:
            raise ValueError("Invalid assignment status.")

        return value


class SpokenEnglishAssignmentUpdate(BaseModel):
    lesson_id: UUID | None = None

    title: str | None = Field(
        default=None,
        min_length=2,
        max_length=255,
    )

    description: str | None = None
    instructions: str | None = None
    assignment_type: str | None = None
    due_at: datetime | None = None

    max_marks: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=8,
        decimal_places=2,
    )

    allow_resubmissions: bool | None = None
    status: str | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value):
        if value is not None:
            value = value.strip()

            if not value:
                raise ValueError("Assignment title cannot be empty.")

        return value

    @field_validator("assignment_type")
    @classmethod
    def validate_assignment_type(cls, value):
        if value is not None:
            value = value.upper()

            if value not in SPOKEN_ASSIGNMENT_TYPES:
                raise ValueError("Invalid assignment type.")

        return value

    @field_validator("status")
    @classmethod
    def validate_status(cls, value):
        if value is not None:
            value = value.upper()

            if value not in SPOKEN_ASSIGNMENT_STATUSES:
                raise ValueError("Invalid assignment status.")

        return value


class SpokenEnglishAssignmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    lesson_id: UUID | None = None
    batch_id: UUID
    created_by: UUID

    title: str
    description: str | None = None
    instructions: str | None = None

    assignment_type: str
    due_at: datetime | None = None

    max_marks: Decimal
    allow_resubmissions: bool

    status: str
    published_at: datetime | None = None

    created_at: datetime
    updated_at: datetime


# =========================================================
# STUDENT SUBMISSION SCHEMAS
# =========================================================

class SpokenEnglishSubmissionCreate(BaseModel):
    submission_text: str | None = None

    @field_validator("submission_text")
    @classmethod
    def validate_submission_text(cls, value):
        if value is not None:
            value = value.strip()

        return value


class SpokenEnglishSubmissionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    assignment_id: UUID
    student_id: UUID

    submission_text: str | None = None

    original_filename: str | None = None
    content_type: str | None = None
    file_size: int | None = None

    attempt_number: int
    status: str

    submitted_at: datetime

    marks_obtained: Decimal | None = None
    feedback: str | None = None

    evaluated_by: UUID | None = None
    evaluated_at: datetime | None = None

    student_name: str | None = None
    student_profile_pic_url: str | None = None
    profile_pic_url: str | None = None

    created_at: datetime
    updated_at: datetime


# =========================================================
# FACULTY EVALUATION SCHEMAS
# =========================================================

class SpokenEnglishEvaluationCreate(BaseModel):
    marks_obtained: Decimal = Field(
        ge=0,
        max_digits=8,
        decimal_places=2,
    )

    pronunciation_feedback: str | None = None
    grammar_feedback: str | None = None
    fluency_feedback: str | None = None
    overall_feedback: str | None = None


class SpokenEnglishEvaluationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    submission_id: UUID

    revision_number: int
    marks_obtained: Decimal

    pronunciation_feedback: str | None = None
    grammar_feedback: str | None = None
    fluency_feedback: str | None = None
    overall_feedback: str | None = None

    evaluated_by: UUID
    evaluated_at: datetime


# =========================================================
# DETAILED SUBMISSION RESPONSE
# =========================================================

class SpokenEnglishSubmissionDetailResponse(
    SpokenEnglishSubmissionResponse
):
    evaluations: list[SpokenEnglishEvaluationResponse] = Field(
        default_factory=list
    )


# =========================================================
# LIST AND PAGINATION SCHEMAS
# =========================================================

class SpokenEnglishPaginationResponse(BaseModel):
    page: int
    page_size: int
    total: int
    total_pages: int


class SpokenEnglishLessonPaginatedResponse(BaseModel):
    items: list[SpokenEnglishLessonResponse]
    pagination: SpokenEnglishPaginationResponse


class SpokenEnglishAssignmentPaginatedResponse(BaseModel):
    items: list[SpokenEnglishAssignmentResponse]
    pagination: SpokenEnglishPaginationResponse


class SpokenEnglishSubmissionPaginatedResponse(BaseModel):
    items: list[SpokenEnglishSubmissionDetailResponse]
    pagination: SpokenEnglishPaginationResponse


class SpokenEnglishVocabularyListResponse(BaseModel):
    items: list[SpokenEnglishVocabularyResponse]
    total: int


class SpokenEnglishMaterialListResponse(BaseModel):
    items: list[SpokenEnglishMaterialResponse]
    total: int
