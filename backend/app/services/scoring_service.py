
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID

from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.organization import Batch
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    CollegeFacultyBatchAccess,
    Student,
    StudentEnrollment,
)
from app.models.scoring import (
    ScoringCategory,
    ScoringPeriod,
    ScoringPeriodStatus,
    StudentScore,
    StudentScoreDetail,
    StudentScoreStatus,
)
from app.repositories.scoring_repository import ScoringRepository
from app.services.leaderboard_service import invalidate_leaderboard_cache
from app.services.student_notification_service import StudentNotificationService


class ScoringService:

    def __init__(self, db: Session):
        self.db = db
        self.repository = ScoringRepository(db)

    # =========================================================
    # COMMON HELPERS AND AUTHORIZATION
    # =========================================================

    @staticmethod
    def _role(current_user) -> str:
        return (
            current_user.role.code.upper()
            if current_user.role
            else ""
        )

    @staticmethod
    def _require_admin(current_user):
        if ScoringService._role(current_user) not in {
            "SUPER_ADMIN",
            "ADMIN",
        }:
            raise PermissionError(
                "Administrator access is required."
            )

    def _get_faculty(self, current_user) -> Faculty:
        faculty = self.db.scalar(
            select(Faculty).where(
                Faculty.user_id == current_user.id,
                Faculty.is_active.is_(True),
            )
        )

        if not faculty:
            raise PermissionError(
                "Active faculty profile not found."
            )

        return faculty

    def _get_college_faculty_batch_ids(self, current_user) -> list[UUID]:
        """Return only active batches explicitly granted to this College Faculty user."""
        if self._role(current_user) != "COLLEGE_FACULTY":
            raise PermissionError("College Faculty access is required.")

        rows = self.db.scalars(
            select(CollegeFacultyBatchAccess.batch_id)
            .join(Batch, Batch.id == CollegeFacultyBatchAccess.batch_id)
            .where(
                CollegeFacultyBatchAccess.user_id == current_user.id,
                CollegeFacultyBatchAccess.is_active.is_(True),
                CollegeFacultyBatchAccess.revoked_at.is_(None),
                Batch.is_active.is_(True),
            )
            .distinct()
        ).all()
        return list(rows)

    def list_college_faculty_batches(self, current_user):
        """List batches explicitly authorized for the logged-in College Faculty."""
        batch_ids = self._get_college_faculty_batch_ids(current_user)
        if not batch_ids:
            return {"items": []}

        batches = self.db.scalars(
            select(Batch)
            .where(Batch.id.in_(batch_ids), Batch.is_active.is_(True))
            .order_by(Batch.name.asc())
        ).all()
        return {
            "items": [
                {
                    "id": str(batch.id),
                    "name": batch.name,
                    "code": getattr(batch, "code", None),
                }
                for batch in batches
            ]
        }

    def _check_batch_access(
        self,
        batch_id: UUID,
        reference_date: date,
        current_user,
    ):
        role = self._role(current_user)

        if role in {"SUPER_ADMIN", "ADMIN"}:
            return

        if role == "COLLEGE_FACULTY":
            access = self.db.scalar(
                select(CollegeFacultyBatchAccess.id)
                .join(Batch, Batch.id == CollegeFacultyBatchAccess.batch_id)
                .where(
                    CollegeFacultyBatchAccess.user_id == current_user.id,
                    CollegeFacultyBatchAccess.batch_id == batch_id,
                    CollegeFacultyBatchAccess.is_active.is_(True),
                    CollegeFacultyBatchAccess.revoked_at.is_(None),
                    Batch.is_active.is_(True),
                )
            )
            if not access:
                raise PermissionError("You are not authorized to access this batch.")
            return

        if role != "FACULTY":
            raise PermissionError(
                "You are not authorized to access this batch."
            )

        faculty = self._get_faculty(current_user)

        assignment = self.db.scalar(
            select(FacultyBatchAssignment.id).where(
                FacultyBatchAssignment.faculty_id == faculty.id,
                FacultyBatchAssignment.batch_id == batch_id,
                FacultyBatchAssignment.is_active.is_(True),
                or_(
                    FacultyBatchAssignment.assigned_from.is_(None),
                    FacultyBatchAssignment.assigned_from <= reference_date,
                ),
                or_(
                    FacultyBatchAssignment.assigned_until.is_(None),
                    FacultyBatchAssignment.assigned_until >= reference_date,
                ),
            )
        )

        if not assignment:
            raise PermissionError(
                "You are not assigned to this batch for the selected period."
            )

    def _get_batch(self, batch_id: UUID) -> Batch:
        batch = self.db.get(Batch, batch_id)

        if not batch:
            raise ValueError("Batch not found.")

        if not batch.is_active:
            raise ValueError("Cannot score students in an inactive batch.")

        return batch

    def _get_period(
        self,
        period_id: UUID,
        current_user,
    ) -> ScoringPeriod:
        period = self.repository.get_period_by_id(period_id)

        if not period:
            raise ValueError("Scoring period not found.")

        self._check_batch_access(
            period.batch_id,
            period.start_date,
            current_user,
        )

        return period

    def _validate_period_dates(
        self,
        start_date: date,
        end_date: date,
    ):
        if end_date < start_date:
            raise ValueError(
                "Scoring period end date cannot be before start date."
            )

    def _validate_period_status(
        self,
        status: str,
    ):
        try:
            return ScoringPeriodStatus(status).value
        except ValueError:
            raise ValueError("Invalid scoring period status.")

    # =========================================================
    # SCORING CATEGORIES
    # =========================================================

    def list_categories(
        self,
        current_user,
        active_only: bool = False,
    ):
        role = self._role(current_user)

        if role not in {"SUPER_ADMIN", "ADMIN", "FACULTY", "COLLEGE_FACULTY"}:
            raise PermissionError(
                "You are not authorized to view scoring categories."
            )

        return self.repository.get_categories(
            active_only=active_only
        )

    def create_category(
        self,
        data: dict,
        current_user,
    ):
        self._require_admin(current_user)

        code = data.get("code", "").strip().upper()

        if not code:
            raise ValueError("Category code is required.")

        if self.repository.get_category_by_code(code):
            raise ValueError(
                "A scoring category with this code already exists."
            )

        weight = Decimal(str(data.get("weight", 0)))
        max_points = Decimal(str(data.get("max_points", 100)))

        if weight < 0:
            raise ValueError("Category weight cannot be negative.")

        if max_points <= 0:
            raise ValueError(
                "Category maximum points must be greater than zero."
            )

        data["code"] = code
        data["weight"] = weight
        data["max_points"] = max_points

        try:
            category = self.repository.create_category(data)
            self.db.commit()
            self.db.refresh(category)
            return category

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Unable to create scoring category. Check duplicate codes and values."
            )

    def update_category(
        self,
        category_id: UUID,
        data: dict,
        current_user,
    ):
        self._require_admin(current_user)

        category = self.repository.get_category_by_id(
            category_id
        )

        if not category:
            raise ValueError("Scoring category not found.")

        if "code" in data:
            code = data["code"].strip().upper()

            existing = self.repository.get_category_by_code(code)

            if existing and existing.id != category_id:
                raise ValueError(
                    "Another scoring category already uses this code."
                )

            data["code"] = code

        if "weight" in data:
            data["weight"] = Decimal(str(data["weight"]))

            if data["weight"] < 0:
                raise ValueError(
                    "Category weight cannot be negative."
                )

        if "max_points" in data:
            data["max_points"] = Decimal(
                str(data["max_points"])
            )

            if data["max_points"] <= 0:
                raise ValueError(
                    "Category maximum points must be greater than zero."
                )

        try:
            category = self.repository.update_category(
                category,
                data,
            )

            self.db.commit()
            self.db.refresh(category)
            return category

        except IntegrityError:
            self.db.rollback()
            raise ValueError("Scoring category update failed.")

    # =========================================================
    # SCORING PERIODS
    # =========================================================

    def list_periods(
        self,
        current_user,
        batch_id: UUID | None = None,
        status: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ):
        if page < 1 or page_size < 1 or page_size > 100:
            raise ValueError("Invalid pagination values.")

        role = self._role(current_user)

        if role not in {"SUPER_ADMIN", "ADMIN", "FACULTY", "COLLEGE_FACULTY"}:
            raise PermissionError(
                "You are not authorized to view scoring periods."
            )

        if batch_id:
            self._check_batch_access(
                batch_id,
                date.today(),
                current_user,
            )

        if status:
            status = self._validate_period_status(status)

        skip = (page - 1) * page_size

        authorized_batch_ids = None
        if role == "COLLEGE_FACULTY":
            authorized_batch_ids = self._get_college_faculty_batch_ids(current_user)
            if batch_id and batch_id not in authorized_batch_ids:
                raise PermissionError("You are not authorized to access this batch.")

        periods = self.repository.get_periods(
            batch_id=batch_id,
            status=status,
            skip=skip,
            limit=page_size,
            allowed_batch_ids=authorized_batch_ids,
        )

        total = self.repository.count_periods(
            batch_id=batch_id,
            status=status,
            allowed_batch_ids=authorized_batch_ids,
        )

        return {
            "items": periods,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (total + page_size - 1) // page_size,
            },
        }

    def create_period(
        self,
        data: dict,
        current_user,
    ):
        self._require_admin(current_user)

        batch_id = data["batch_id"]
        batch = self._get_batch(batch_id)

        self._validate_period_dates(
            data["start_date"],
            data["end_date"],
        )

        if self.repository.get_period_by_batch_name(
            batch_id,
            data["name"],
        ):
            raise ValueError(
                "A scoring period with this name already exists for this batch."
            )

        total_points = Decimal(
            str(data.get("total_points", 100))
        )

        if total_points <= 0:
            raise ValueError(
                "Total points must be greater than zero."
            )

        data["total_points"] = total_points
        data["status"] = ScoringPeriodStatus.DRAFT.value
        data["created_by"] = current_user.id

        try:
            period = self.repository.create_period(data)

            self.db.commit()
            self.db.refresh(period)
            return period

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Unable to create scoring period. Check the batch and period name."
            )

    def update_period(
        self,
        period_id: UUID,
        data: dict,
        current_user,
    ):
        self._require_admin(current_user)

        period = self.repository.get_period_by_id(period_id)

        if not period:
            raise ValueError("Scoring period not found.")

        if period.status == ScoringPeriodStatus.COMPLETED.value:
            raise ValueError(
                "A completed scoring period cannot be modified."
            )

        start_date = data.get("start_date", period.start_date)
        end_date = data.get("end_date", period.end_date)

        self._validate_period_dates(start_date, end_date)

        if "name" in data:
            existing = self.repository.get_period_by_batch_name(
                period.batch_id,
                data["name"],
            )

            if existing and existing.id != period.id:
                raise ValueError(
                    "Another scoring period already uses this name in the batch."
                )

        if "total_points" in data:
            total_points = Decimal(str(data["total_points"]))

            if total_points <= 0:
                raise ValueError(
                    "Total points must be greater than zero."
                )

            data["total_points"] = total_points

        try:
            period = self.repository.update_period(period, data)

            self.db.commit()
            self.db.refresh(period)
            return period

        except IntegrityError:
            self.db.rollback()
            raise ValueError("Scoring period update failed.")

    def change_period_status(
        self,
        period_id: UUID,
        new_status: str,
        current_user,
    ):
        self._require_admin(current_user)

        period = self.repository.get_period_by_id(period_id)

        if not period:
            raise ValueError("Scoring period not found.")

        new_status = self._validate_period_status(new_status)

        allowed_transitions = {
            "DRAFT": {"ACTIVE"},
            "ACTIVE": {"COMPLETED"},
            "COMPLETED": set(),
        }

        if new_status not in allowed_transitions[period.status]:
            raise ValueError(
                f"Cannot change period status from {period.status} to {new_status}."
            )

        if new_status == "COMPLETED":
            unpublished_count = self.repository.count_scores(
                period_id=period.id,
                status=StudentScoreStatus.DRAFT.value,
            )

            if unpublished_count:
                raise ValueError(
                    "Publish or resolve all draft scores before completing this period."
                )

        try:
            period.status = new_status
            self.db.commit()
            self.db.refresh(period)
            return period

        except IntegrityError:
            self.db.rollback()
            raise ValueError("Unable to change scoring period status.")

    # =========================================================
    # STUDENT VALIDATION
    # =========================================================

    def _validate_student_enrollment(
        self,
        student_id: UUID,
        period: ScoringPeriod,
    ) -> Student:
        student = self.db.get(Student, student_id)

        if not student or student.status.upper() != "ACTIVE":
            raise ValueError("Active student not found.")

        batch = self._get_batch(period.batch_id)

        enrollment = self.db.scalar(
            select(StudentEnrollment).where(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.batch_id == batch.id,
                StudentEnrollment.academic_year_id == batch.academic_year_id,
                StudentEnrollment.status == "ACTIVE",
                or_(
                    StudentEnrollment.start_date.is_(None),
                    StudentEnrollment.start_date <= period.end_date,
                ),
                or_(
                    StudentEnrollment.end_date.is_(None),
                    StudentEnrollment.end_date >= period.start_date,
                ),
            )
        )

        if not enrollment:
            raise ValueError(
                "Student is not actively enrolled in this batch during the scoring period."
            )

        return student

    # =========================================================
    # ELIGIBLE STUDENTS FOR SCORING
    # =========================================================

    def get_eligible_students(
        self,
        period_id: UUID,
        current_user,
    ):
        # Verify scoring period and faculty batch assignment.
        period = self._get_period(
            period_id,
            current_user,
        )

        # Return only eligible students who do not
        # already have a score for this period.
        return self.repository.get_eligible_students(period)

    # =========================================================
    # SCORE CALCULATION
    # =========================================================

    def _calculate_total_score(
        self,
        details: list[dict],
    ) -> Decimal:
        if not details:
            raise ValueError(
                "At least one scoring category is required."
            )

        category_ids = [
            item["category_id"] for item in details
        ]

        if len(category_ids) != len(set(category_ids)):
            raise ValueError(
                "Duplicate scoring categories are not allowed."
            )

        categories = {
            category.id: category
            for category in self.db.scalars(
                select(ScoringCategory).where(
                    ScoringCategory.id.in_(category_ids),
                    ScoringCategory.is_active.is_(True),
                )
            ).all()
        }

        if len(categories) != len(category_ids):
            raise ValueError(
                "One or more scoring categories are invalid or inactive."
            )

        weighted_score = Decimal("0")
        total_weight = Decimal("0")

        for item in details:
            category = categories[item["category_id"]]

            awarded = Decimal(
                str(item["awarded_points"])
            )

            if awarded < 0:
                raise ValueError(
                    "Awarded points cannot be negative."
                )

            if awarded > category.max_points:
                raise ValueError(
                    f"Awarded points cannot exceed {category.max_points} "
                    f"for category {category.name}."
                )

            weight = category.weight

            weighted_score += (
                awarded / category.max_points
            ) * weight

            total_weight += weight

        if total_weight <= 0:
            raise ValueError(
                "The selected scoring categories must have a combined weight greater than zero."
            )

        # Normalize weighted category scores to a 0-100 scale.
        total_score = (
            weighted_score / total_weight
        ) * Decimal("100")

        return total_score.quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )

    # =========================================================
    # STUDENT SCORES
    # =========================================================

    def list_scores(
        self,
        current_user,
        period_id: UUID | None = None,
        batch_id: UUID | None = None,
        student_id: UUID | None = None,
        status: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ):
        if page < 1 or page_size < 1 or page_size > 100:
            raise ValueError("Invalid pagination values.")

        role = self._role(current_user)

        if role not in {"SUPER_ADMIN", "ADMIN", "FACULTY", "COLLEGE_FACULTY"}:
            raise PermissionError(
                "You are not authorized to view student scores."
            )

        if status:
            try:
                status = StudentScoreStatus(status).value
            except ValueError:
                raise ValueError("Invalid student score status.")

        if period_id:
            period = self._get_period(period_id, current_user)

            if batch_id and period.batch_id != batch_id:
                raise ValueError(
                    "The selected scoring period does not belong to this batch."
                )

            batch_id = period.batch_id

        if batch_id:
            self._check_batch_access(
                batch_id,
                date.today(),
                current_user,
            )

        skip = (page - 1) * page_size

        authorized_batch_ids = None
        if role == "COLLEGE_FACULTY":
            authorized_batch_ids = self._get_college_faculty_batch_ids(current_user)
            if batch_id and batch_id not in authorized_batch_ids:
                raise PermissionError("You are not authorized to access this batch.")
            # College Faculty can view published results only.
            status = StudentScoreStatus.PUBLISHED.value

        scores = self.repository.get_scores(
            period_id=period_id,
            batch_id=batch_id,
            student_id=student_id,
            status=status,
            skip=skip,
            limit=page_size,
            allowed_batch_ids=authorized_batch_ids,
        )

        total = self.repository.count_scores(
            period_id=period_id,
            batch_id=batch_id,
            student_id=student_id,
            status=status,
            allowed_batch_ids=authorized_batch_ids,
        )

        return {
            "items": scores,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (total + page_size - 1) // page_size,
            },
        }

    def get_score(
        self,
        score_id: UUID,
        current_user,
    ):
        score = self.repository.get_score_by_id(score_id)

        if not score:
            raise ValueError("Student score not found.")

        self._get_period(score.period_id, current_user)

        if (
            self._role(current_user) == "FACULTY"
            and score.evaluated_by != self._get_faculty(current_user).id
        ):
            raise PermissionError(
                "You are not authorized to view this score."
            )

        if (
            self._role(current_user) == "FACULTY"
            and score.status == StudentScoreStatus.DRAFT.value
        ):
            raise PermissionError(
                "You cannot view another faculty member's draft score."
            )

        return score

    def create_score(
        self,
        data: dict,
        current_user,
    ):
        if self._role(current_user) != "FACULTY":
            raise PermissionError(
                "Only faculty members can evaluate student scores."
            )

        faculty = self._get_faculty(current_user)

        period = self._get_period(
            data["period_id"],
            current_user,
        )

        if period.status != ScoringPeriodStatus.ACTIVE.value:
            raise ValueError(
                "Scores can only be created for active scoring periods."
            )

        self._validate_student_enrollment(
            data["student_id"],
            period,
        )

        if self.repository.get_student_score(
            data["student_id"],
            period.id,
        ):
            raise ValueError(
                "A score already exists for this student in this period."
            )

        details = data.get("details", [])

        total_score = self._calculate_total_score(details)

        score_data = {
            "student_id": data["student_id"],
            "period_id": period.id,
            "total_score": total_score,
            "remarks": data.get("remarks"),
            "status": StudentScoreStatus.DRAFT.value,
            "evaluated_by": faculty.id,
        }

        try:
            score = self.repository.create_score(score_data)

            for item in details:
                self.repository.create_score_detail({
                    "score_id": score.id,
                    "category_id": item["category_id"],
                    "awarded_points": Decimal(
                        str(item["awarded_points"])
                    ),
                    "feedback": item.get("feedback"),
                })

            self.db.commit()
            invalidate_leaderboard_cache()

            return self.repository.get_score_by_id(score.id)

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Unable to create score. Check student, period and category references."
            )

        except Exception:
            self.db.rollback()
            raise

    def update_score(
        self,
        score_id: UUID,
        data: dict,
        current_user,
    ):
        if self._role(current_user) != "FACULTY":
            raise PermissionError(
                "Only faculty members can update student scores."
            )

        faculty = self._get_faculty(current_user)

        score = self.repository.get_score_by_id(score_id)

        if not score:
            raise ValueError("Student score not found.")

        if score.evaluated_by != faculty.id:
            raise PermissionError(
                "Only the evaluating faculty member can update this score."
            )

        if score.status != StudentScoreStatus.DRAFT.value:
            raise ValueError(
                "Published scores cannot be modified."
            )

        period = self._get_period(
            score.period_id,
            current_user,
        )

        if period.status != ScoringPeriodStatus.ACTIVE.value:
            raise ValueError(
                "Only scores in active periods can be modified."
            )

        details = data.get("details")

        try:
            update_data = {}

            if "remarks" in data:
                update_data["remarks"] = data["remarks"]

            if details is not None:
                total_score = self._calculate_total_score(details)

                update_data["total_score"] = total_score

                existing_details = self.repository.get_score_details(
                    score.id
                )

                for detail in existing_details:
                    self.repository.delete_score_detail(detail)

                for item in details:
                    self.repository.create_score_detail({
                        "score_id": score.id,
                        "category_id": item["category_id"],
                        "awarded_points": Decimal(
                            str(item["awarded_points"])
                        ),
                        "feedback": item.get("feedback"),
                    })

            if update_data:
                self.repository.update_score(
                    score,
                    update_data,
                )

            self.db.commit()
            invalidate_leaderboard_cache()

            return self.repository.get_score_by_id(score.id)

        except IntegrityError:
            self.db.rollback()
            raise ValueError("Student score update failed.")

        except Exception:
            self.db.rollback()
            raise

    # =========================================================
    # PUBLISH SCORES
    # =========================================================

    def publish_score(
        self,
        score_id: UUID,
        current_user,
    ):
        if self._role(current_user) not in {
            "SUPER_ADMIN",
            "ADMIN",
            "FACULTY",
        }:
            raise PermissionError(
                "You are not authorized to publish scores."
            )

        score = self.repository.get_score_by_id(score_id)

        if not score:
            raise ValueError("Student score not found.")

        self._get_period(score.period_id, current_user)

        if self._role(current_user) == "FACULTY":
            faculty = self._get_faculty(current_user)

            if score.evaluated_by != faculty.id:
                raise PermissionError(
                    "Only the evaluating faculty member can publish this score."
                )

        if score.status == StudentScoreStatus.PUBLISHED.value:
            raise ValueError("This score is already published.")

        period = self.repository.get_period_by_id(
            score.period_id
        )

        if period.status != ScoringPeriodStatus.ACTIVE.value:
            raise ValueError(
                "Scores can only be published during an active scoring period."
            )

        details = self.repository.get_score_details(score.id)

        if not details:
            raise ValueError(
                "A score must contain at least one category before publishing."
            )

        try:
            score.status = StudentScoreStatus.PUBLISHED.value
            self.db.flush()

            StudentNotificationService.notify_student_ids(
                self.db,
                [score.student_id],
                module_slug="academic-scoring",
                notification_type="GRADE",
                title=f"Academic Score Published: {period.name}",
                message=score.remarks or f"Your total score ({score.total_score}) has been published.",
                reference_id=score.id,
                reference_type="STUDENT_SCORE",
                exclude_user_id=current_user.id,
            )

            self.db.commit()
            invalidate_leaderboard_cache()

            return self.repository.get_score_by_id(score.id)

        except IntegrityError:
            self.db.rollback()
            raise ValueError("Unable to publish student score.")

    # =========================================================
    # PERIOD SUMMARY
    # =========================================================

    def get_period_summary(
        self,
        period_id: UUID,
        current_user,
    ):
        period = self._get_period(
            period_id,
            current_user,
        )

        summary = self.repository.get_period_score_summary(
            period.id
        )

        return {
            "period_id": period.id,
            "period_name": period.name,
            "batch_id": period.batch_id,
            "period_status": period.status,
            **summary,
        }


    
    # =========================================================
    # LOGGED-IN STUDENT'S PUBLISHED RESULTS
    # =========================================================

    def get_my_results(
        self,
        current_user,
        page: int = 1,
        page_size: int = 20,
    ):
        if self._role(current_user) != "STUDENT":
            raise PermissionError(
                "Only students can access their own results."
            )

        if page < 1 or page_size < 1 or page_size > 100:
            raise ValueError("Invalid pagination values.")

        student = self.db.scalar(
            select(Student).where(
                Student.user_id == current_user.id,
                Student.status == "ACTIVE",
            )
        )

        if not student:
            raise PermissionError(
                "Active student profile not found."
            )

        today = date.today()
        active_batch_ids = list(
            self.db.scalars(
                select(StudentEnrollment.batch_id).where(
                    StudentEnrollment.student_id == student.id,
                    StudentEnrollment.status == "ACTIVE",
                    or_(
                        StudentEnrollment.start_date.is_(None),
                        StudentEnrollment.start_date <= today,
                    ),
                    or_(
                        StudentEnrollment.end_date.is_(None),
                        StudentEnrollment.end_date >= today,
                    ),
                )
            ).all()
        )
        if not active_batch_ids:
            return {
                "items": [],
                "pagination": {
                    "page": page,
                    "page_size": page_size,
                    "total": 0,
                    "total_pages": 0,
                },
            }

        skip = (page - 1) * page_size

        scores = self.repository.get_scores(
            student_id=student.id,
            status=StudentScoreStatus.PUBLISHED.value,
            skip=skip,
            limit=page_size,
            allowed_batch_ids=active_batch_ids,
        )

        total = self.repository.count_scores(
            student_id=student.id,
            status=StudentScoreStatus.PUBLISHED.value,
            allowed_batch_ids=active_batch_ids,
        )

        return {
            "items": scores,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (
                    total + page_size - 1
                ) // page_size,
            },
        }

