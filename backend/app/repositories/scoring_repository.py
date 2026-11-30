
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload, joinedload

from app.models.organization import Batch
from app.models.people import Student, StudentEnrollment, Faculty
from app.models.scoring import (
    ScoringCategory,
    ScoringPeriod,
    StudentScore,
    StudentScoreDetail,
)


class ScoringRepository:
    def __init__(self, db: Session):
        self.db = db

    # =========================================================
    # SCORING CATEGORIES
    # =========================================================

    def get_category_by_id(
        self,
        category_id: UUID,
    ) -> ScoringCategory | None:
        return self.db.get(ScoringCategory, category_id)

    def get_category_by_code(
        self,
        code: str,
    ) -> ScoringCategory | None:
        stmt = select(ScoringCategory).where(
            ScoringCategory.code == code
        )
        return self.db.scalar(stmt)

    def get_categories(
        self,
        active_only: bool = False,
    ) -> list[ScoringCategory]:
        stmt = select(ScoringCategory)

        if active_only:
            stmt = stmt.where(ScoringCategory.is_active.is_(True))

        stmt = stmt.order_by(ScoringCategory.name.asc())

        return list(self.db.scalars(stmt).all())

    def create_category(
        self,
        category_data: dict,
    ) -> ScoringCategory:
        category = ScoringCategory(**category_data)

        self.db.add(category)
        self.db.flush()
        self.db.refresh(category)

        return category

    def update_category(
        self,
        category: ScoringCategory,
        update_data: dict,
    ) -> ScoringCategory:
        for key, value in update_data.items():
            if hasattr(category, key):
                setattr(category, key, value)

        self.db.flush()
        self.db.refresh(category)

        return category

    # =========================================================
    # SCORING PERIODS
    # =========================================================

    def get_period_by_id(
        self,
        period_id: UUID,
    ) -> ScoringPeriod | None:
        return self.db.get(ScoringPeriod, period_id)

    def get_eligible_students(
        self,
        period: ScoringPeriod,
    ) -> list[Student]:
        """
        Return active students enrolled in the period's batch
        who do not already have a score for this period.
        """

        existing_score = (
            select(StudentScore.id)
            .where(
                StudentScore.student_id == Student.id,
                StudentScore.period_id == period.id,
            )
            .exists()
        )

        stmt = (
            select(Student)
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id == Student.id,
            )
            .join(
                Batch,
                Batch.id == StudentEnrollment.batch_id,
            )
            .where(
                Student.status == "ACTIVE",
                StudentEnrollment.status == "ACTIVE",
                StudentEnrollment.batch_id == period.batch_id,
                StudentEnrollment.academic_year_id == Batch.academic_year_id,
                Batch.is_active.is_(True),
                func.coalesce(
                    StudentEnrollment.start_date,
                    StudentEnrollment.enrollment_date,
                ) <= period.end_date,
                or_(
                    StudentEnrollment.end_date.is_(None),
                    StudentEnrollment.end_date >= period.start_date,
                ),
                ~existing_score,
            )
            .order_by(Student.student_code.asc())
        )

        return list(self.db.scalars(stmt).unique().all())

    def get_period_by_batch_name(
        self,
        batch_id: UUID,
        name: str,
    ) -> ScoringPeriod | None:
        stmt = select(ScoringPeriod).where(
            ScoringPeriod.batch_id == batch_id,
            ScoringPeriod.name == name,
        )

        return self.db.scalar(stmt)

    def get_periods(
        self,
        batch_id: UUID | None = None,
        status: str | None = None,
        skip: int = 0,
        limit: int = 100,
        allowed_batch_ids: list[UUID] | None = None,
    ) -> list[ScoringPeriod]:
        stmt = select(ScoringPeriod)

        # When supplied, enforce the caller's authorized batch scope.
        if allowed_batch_ids is not None:
            if not allowed_batch_ids:
                return []
            stmt = stmt.where(
                ScoringPeriod.batch_id.in_(allowed_batch_ids)
            )

        if batch_id is not None:
            stmt = stmt.where(
                ScoringPeriod.batch_id == batch_id
            )

        if status is not None:
            stmt = stmt.where(
                ScoringPeriod.status == status
            )

        stmt = (
            stmt.order_by(
                ScoringPeriod.start_date.desc(),
                ScoringPeriod.created_at.desc(),
            )
            .offset(skip)
            .limit(limit)
        )

        return list(self.db.scalars(stmt).all())

    def count_periods(
        self,
        batch_id: UUID | None = None,
        status: str | None = None,
        allowed_batch_ids: list[UUID] | None = None,
    ) -> int:
        stmt = select(func.count(ScoringPeriod.id))

        if allowed_batch_ids is not None:
            if not allowed_batch_ids:
                return 0
            stmt = stmt.where(
                ScoringPeriod.batch_id.in_(allowed_batch_ids)
            )

        if batch_id is not None:
            stmt = stmt.where(
                ScoringPeriod.batch_id == batch_id
            )

        if status is not None:
            stmt = stmt.where(
                ScoringPeriod.status == status
            )

        return self.db.scalar(stmt) or 0

    def create_period(
        self,
        period_data: dict,
    ) -> ScoringPeriod:
        period = ScoringPeriod(**period_data)

        self.db.add(period)
        self.db.flush()
        self.db.refresh(period)

        return period

    def update_period(
        self,
        period: ScoringPeriod,
        update_data: dict,
    ) -> ScoringPeriod:
        for key, value in update_data.items():
            if hasattr(period, key):
                setattr(period, key, value)

        self.db.flush()
        self.db.refresh(period)

        return period

    # =========================================================
    # STUDENT SCORES
    # =========================================================

    def get_score_by_id(
        self,
        score_id: UUID,
    ) -> StudentScore | None:
        stmt = (
            select(StudentScore)
            .where(StudentScore.id == score_id)
            .options(
                selectinload(StudentScore.period).joinedload(ScoringPeriod.batch),
                joinedload(StudentScore.student).joinedload(Student.user),
                joinedload(StudentScore.evaluator).joinedload(Faculty.user),
                selectinload(StudentScore.details).selectinload(
                    StudentScoreDetail.category
                ),
            )
        )

        return self.db.scalar(stmt)

    def get_student_score(
        self,
        student_id: UUID,
        period_id: UUID,
    ) -> StudentScore | None:
        stmt = (
            select(StudentScore)
            .where(
                StudentScore.student_id == student_id,
                StudentScore.period_id == period_id,
            )
            .options(
                selectinload(StudentScore.period).joinedload(ScoringPeriod.batch),
                joinedload(StudentScore.student).joinedload(Student.user),
                joinedload(StudentScore.evaluator).joinedload(Faculty.user),
                selectinload(StudentScore.details).selectinload(
                    StudentScoreDetail.category
                ),
            )
        )

        return self.db.scalar(stmt)

    def get_scores(
        self,
        period_id: UUID | None = None,
        batch_id: UUID | None = None,
        student_id: UUID | None = None,
        status: str | None = None,
        skip: int = 0,
        limit: int = 100,
        allowed_batch_ids: list[UUID] | None = None,
    ) -> list[StudentScore]:
        stmt = select(StudentScore)

        if allowed_batch_ids is not None:
            if not allowed_batch_ids:
                return []
            stmt = stmt.join(
                ScoringPeriod,
                StudentScore.period_id == ScoringPeriod.id,
            ).where(
                ScoringPeriod.batch_id.in_(allowed_batch_ids)
            )
        elif batch_id is not None:
            stmt = stmt.join(
                ScoringPeriod,
                StudentScore.period_id == ScoringPeriod.id,
            ).where(
                ScoringPeriod.batch_id == batch_id
            )

        if period_id is not None:
            stmt = stmt.where(
                StudentScore.period_id == period_id
            )

        if student_id is not None:
            stmt = stmt.where(
                StudentScore.student_id == student_id
            )

        if status is not None:
            stmt = stmt.where(
                StudentScore.status == status
            )

        stmt = (
            stmt.options(
                selectinload(StudentScore.period).joinedload(ScoringPeriod.batch),
                joinedload(StudentScore.student).joinedload(Student.user),
                joinedload(StudentScore.evaluator).joinedload(Faculty.user),
                selectinload(StudentScore.details).selectinload(
                    StudentScoreDetail.category
                ),
            )
            .order_by(
                StudentScore.evaluated_at.desc()
            )
            .offset(skip)
            .limit(limit)
        )

        return list(self.db.scalars(stmt).unique().all())

    def count_scores(
        self,
        period_id: UUID | None = None,
        batch_id: UUID | None = None,
        student_id: UUID | None = None,
        status: str | None = None,
        allowed_batch_ids: list[UUID] | None = None,
    ) -> int:
        stmt = select(func.count(StudentScore.id))

        if allowed_batch_ids is not None:
            if not allowed_batch_ids:
                return 0
            stmt = stmt.join(
                ScoringPeriod,
                StudentScore.period_id == ScoringPeriod.id,
            ).where(
                ScoringPeriod.batch_id.in_(allowed_batch_ids)
            )
        elif batch_id is not None:
            stmt = stmt.join(
                ScoringPeriod,
                StudentScore.period_id == ScoringPeriod.id,
            ).where(
                ScoringPeriod.batch_id == batch_id
            )

        if period_id is not None:
            stmt = stmt.where(
                StudentScore.period_id == period_id
            )

        if student_id is not None:
            stmt = stmt.where(
                StudentScore.student_id == student_id
            )

        if status is not None:
            stmt = stmt.where(
                StudentScore.status == status
            )

        return self.db.scalar(stmt) or 0

    def create_score(
        self,
        score_data: dict,
    ) -> StudentScore:
        score = StudentScore(**score_data)

        self.db.add(score)
        self.db.flush()
        self.db.refresh(score)

        return score

    def update_score(
        self,
        score: StudentScore,
        update_data: dict,
    ) -> StudentScore:
        for key, value in update_data.items():
            if hasattr(score, key):
                setattr(score, key, value)

        self.db.flush()
        self.db.refresh(score)

        return score

    # =========================================================
    # STUDENT SCORE DETAILS
    # =========================================================

    def get_score_detail(
        self,
        detail_id: UUID,
    ) -> StudentScoreDetail | None:
        stmt = (
            select(StudentScoreDetail)
            .where(StudentScoreDetail.id == detail_id)
            .options(
                selectinload(StudentScoreDetail.category)
            )
        )

        return self.db.scalar(stmt)

    def get_score_detail_by_category(
        self,
        score_id: UUID,
        category_id: UUID,
    ) -> StudentScoreDetail | None:
        stmt = select(StudentScoreDetail).where(
            StudentScoreDetail.score_id == score_id,
            StudentScoreDetail.category_id == category_id,
        )

        return self.db.scalar(stmt)

    def get_score_details(
        self,
        score_id: UUID,
    ) -> list[StudentScoreDetail]:
        stmt = (
            select(StudentScoreDetail)
            .where(StudentScoreDetail.score_id == score_id)
            .options(
                selectinload(StudentScoreDetail.category)
            )
            .order_by(StudentScoreDetail.category_id)
        )

        return list(self.db.scalars(stmt).all())

    def create_score_detail(
        self,
        detail_data: dict,
    ) -> StudentScoreDetail:
        detail = StudentScoreDetail(**detail_data)

        self.db.add(detail)
        self.db.flush()
        self.db.refresh(detail)

        return detail

    def update_score_detail(
        self,
        detail: StudentScoreDetail,
        update_data: dict,
    ) -> StudentScoreDetail:
        for key, value in update_data.items():
            if hasattr(detail, key):
                setattr(detail, key, value)

        self.db.flush()
        self.db.refresh(detail)

        return detail

    def delete_score_detail(
        self,
        detail: StudentScoreDetail,
    ) -> None:
        self.db.delete(detail)
        self.db.flush()

    # =========================================================
    # SCORE SUMMARY
    # =========================================================

    def get_period_score_summary(
        self,
        period_id: UUID,
    ) -> dict:
        stmt = select(
            func.count(StudentScore.id).label("total_students"),
            func.avg(StudentScore.total_score).label("average_score"),
            func.max(StudentScore.total_score).label("highest_score"),
            func.min(StudentScore.total_score).label("lowest_score"),
        ).where(
            StudentScore.period_id == period_id,
            StudentScore.status == "PUBLISHED",
        )

        result = self.db.execute(stmt).one()

        return {
            "total_students": result.total_students or 0,
            "average_score": result.average_score,
            "highest_score": result.highest_score,
            "lowest_score": result.lowest_score,
        }
