from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, Field


class LeaderboardEntryResponse(BaseModel):
    rank: int
    previous_rank: int | None = None
    rank_change: int = 0
    student_id: UUID
    display_name: str
    student_code: str
    avatar_initial: str
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None
    batch_id: UUID
    batch_name: str
    course_id: UUID | None = None
    course_name: str | None = None
    academic_year_id: UUID | None = None
    academic_year_name: str | None = None
    institution_id: UUID | None = None
    institution_name: str | None = None
    department: str | None = None
    attendance_percent: float | None = None
    assignment_percent: float | None = None
    assessment_percent: float | None = None
    project_percent: float | None = None
    overall_score: float
    metrics_available_count: int = 0
    performance_tier: str = "ON_TRACK"
    needs_attention_reason: str | None = None
    is_current_student: bool = False


class PersonalRankResponse(BaseModel):
    rank: int | None = None
    previous_rank: int | None = None
    rank_change: int = 0
    crown_tier: int | None = None
    profile_photo_url: str | None = None
    profile_pic_url: str | None = None
    total_students: int = 0
    eligible_students: int = 0
    attendance_percent: float | None = None
    assignment_percent: float | None = None
    assessment_percent: float | None = None
    project_percent: float | None = None
    overall_score: float | None = None
    batch_id: UUID | None = None
    batch_name: str | None = None
    is_ranked: bool = False
    status_note: str | None = None


class LeaderboardScopeOption(BaseModel):
    scope_type: str
    scope_id: UUID
    label: str


class LeaderboardFilterOption(BaseModel):
    id: str
    label: str
    secondary_label: str | None = None


class LeaderboardFilterOptions(BaseModel):
    institutions: list[LeaderboardFilterOption] = Field(default_factory=list)
    departments: list[str] = Field(default_factory=list)
    courses: list[LeaderboardFilterOption] = Field(default_factory=list)
    batches: list[LeaderboardFilterOption] = Field(default_factory=list)
    academic_years: list[LeaderboardFilterOption] = Field(default_factory=list)


class LeaderboardComparisonItem(BaseModel):
    id: str
    name: str
    secondary_label: str | None = None
    student_count: int = 0
    average_score: float = 0.0
    average_attendance: float | None = None
    average_assignment: float | None = None
    average_assessment: float | None = None
    average_project: float | None = None
    top_student_name: str | None = None
    top_student_score: float | None = None
    needs_support_count: int = 0


class LeaderboardInsightsSummary(BaseModel):
    total_students: int = 0
    eligible_students: int = 0
    average_overall_score: float | None = None
    top_performers_count: int = 0
    on_track_count: int = 0
    needs_support_count: int = 0


class LeaderboardResponse(BaseModel):
    scope_type: str
    scope_id: UUID | None = None
    scope_label: str
    viewer_role: str = "STUDENT"
    period_type: str = "OVERALL"
    period_label: str = "Overall Academic Performance"
    date_from: date | None = None
    date_to: date | None = None
    available_scopes: list[LeaderboardScopeOption] = Field(default_factory=list)
    filter_options: LeaderboardFilterOptions = Field(
        default_factory=LeaderboardFilterOptions
    )
    summary: LeaderboardInsightsSummary = Field(
        default_factory=LeaderboardInsightsSummary
    )
    top_three: list[LeaderboardEntryResponse] = Field(default_factory=list)
    entries: list[LeaderboardEntryResponse] = Field(default_factory=list)
    my_rank: PersonalRankResponse
    total_students: int = 0
    institution_comparisons: list[LeaderboardComparisonItem] = Field(
        default_factory=list
    )
    department_comparisons: list[LeaderboardComparisonItem] = Field(
        default_factory=list
    )
    course_comparisons: list[LeaderboardComparisonItem] = Field(
        default_factory=list
    )
    batch_comparisons: list[LeaderboardComparisonItem] = Field(
        default_factory=list
    )
    last_updated_at: datetime


class StudentLeaderboardBreakdownResponse(BaseModel):
    entry: LeaderboardEntryResponse
    scope_label: str
    period_type: str
    period_label: str
    date_from: date | None = None
    date_to: date | None = None
    weights: dict[str, int]
    roll_number: str | None = None
    admission_date: date | None = None
    attendance_present: int = 0
    attendance_total_lectures: int = 0
    evaluated_daily_work_count: int = 0
    published_assessments_count: int = 0
    reviewed_projects_count: int = 0
    daily_work_items: list[dict] = Field(default_factory=list)
    assessment_items: list[dict] = Field(default_factory=list)
    project_items: list[dict] = Field(default_factory=list)


class LeaderboardRecalculateResponse(BaseModel):
    batches_recalculated: int
    courses_recalculated: int
    snapshot_rows: int
    recalculated_at: datetime
