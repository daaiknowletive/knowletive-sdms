
from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models.organization import Batch, Course, AcademicYear


class BatchRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, batch_id: UUID) -> Batch | None:
        """Get a batch using its ID."""
        return (
            self.db.query(Batch)
            .filter(Batch.id == batch_id)
            .first()
        )

    def get_by_name(
        self,
        course_id: UUID,
        academic_year_id: UUID,
        name: str,
    ) -> Batch | None:
        """Find a batch by name, course and academic year."""
        return (
            self.db.query(Batch)
            .filter(
                Batch.course_id == course_id,
                Batch.academic_year_id == academic_year_id,
                func.lower(Batch.name) == name.strip().lower(),
            )
            .first()
        )

    def list_batches(
        self,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
        course_id: UUID | None = None,
        academic_year_id: UUID | None = None,
        is_active: bool | None = None,
    ) -> tuple[list[Batch], int]:
        """Return paginated batches with optional search and filters."""

        query = (
            self.db.query(Batch)
            .join(Course, Batch.course_id == Course.id)
            .join(
                AcademicYear,
                Batch.academic_year_id == AcademicYear.id,
            )
        )

        count_query = (
            self.db.query(func.count(Batch.id))
            .join(Course, Batch.course_id == Course.id)
            .join(
                AcademicYear,
                Batch.academic_year_id == AcademicYear.id,
            )
        )

        if search and search.strip():
            term = f"%{search.strip()}%"

            condition = or_(
                Batch.name.ilike(term),
                Batch.code.ilike(term),
                Course.name.ilike(term),
                Course.code.ilike(term),
                AcademicYear.name.ilike(term),
            )

            query = query.filter(condition)
            count_query = count_query.filter(condition)

        if course_id is not None:
            query = query.filter(Batch.course_id == course_id)
            count_query = count_query.filter(
                Batch.course_id == course_id
            )

        if academic_year_id is not None:
            query = query.filter(
                Batch.academic_year_id == academic_year_id
            )
            count_query = count_query.filter(
                Batch.academic_year_id == academic_year_id
            )

        if is_active is not None:
            query = query.filter(
                Batch.is_active.is_(is_active)
            )
            count_query = count_query.filter(
                Batch.is_active.is_(is_active)
            )

        total = count_query.scalar() or 0

        batches = (
            query
            .order_by(Batch.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        return batches, total

    def create(self, batch: Batch) -> Batch:
        """Add a new batch."""
        self.db.add(batch)
        self.db.flush()
        self.db.refresh(batch)
        return batch

    def update(self, batch: Batch) -> Batch:
        """Update an existing batch."""
        self.db.flush()
        self.db.refresh(batch)
        return batch
