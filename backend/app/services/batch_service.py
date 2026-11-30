
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.organization import Batch, Course, AcademicYear
from app.repositories.batch_repository import BatchRepository
from app.schemas.batch import BatchCreate, BatchUpdate


class BatchService:
    def __init__(self, db: Session):
        self.db = db
        self.repository = BatchRepository(db)

    def list_batches(
        self,
        page: int = 1,
        page_size: int = 10,
        search: str | None = None,
        course_id: UUID | None = None,
        academic_year_id: UUID | None = None,
        is_active: bool | None = None,
    ):
        offset = (page - 1) * page_size

        batches, total = self.repository.list_batches(
            offset=offset,
            limit=page_size,
            search=search,
            course_id=course_id,
            academic_year_id=academic_year_id,
            is_active=is_active,
        )

        total_pages = (
            (total + page_size - 1) // page_size
            if total else 0
        )

        return {
            "items": batches,
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
        }

    def get_batch(self, batch_id: UUID) -> Batch:
        batch = self.repository.get_by_id(batch_id)

        if not batch:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Batch not found.",
            )

        return batch

    def _validate_references(
        self,
        course_id: UUID,
        academic_year_id: UUID,
    ):
        course = (
            self.db.query(Course)
            .filter(Course.id == course_id)
            .first()
        )

        if not course:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course not found.",
            )

        if not course.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot assign a batch to an inactive course.",
            )

        academic_year = (
            self.db.query(AcademicYear)
            .filter(AcademicYear.id == academic_year_id)
            .first()
        )

        if not academic_year:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Academic year not found.",
            )

        return course, academic_year

    @staticmethod
    def _validate_date_range(
        start_date,
        end_date,
    ):
        if (
            start_date is not None
            and end_date is not None
            and end_date < start_date
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="End date cannot be earlier than start date.",
            )

    def create_batch(self, payload: BatchCreate) -> Batch:
        self._validate_references(
            payload.course_id,
            payload.academic_year_id,
        )

        self._validate_date_range(
            payload.start_date,
            payload.end_date,
        )

        duplicate = self.repository.get_by_name(
            payload.course_id,
            payload.academic_year_id,
            payload.name,
        )

        if duplicate:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A batch with this name already exists for this course and academic year.",
            )

        batch = Batch(**payload.model_dump())

        try:
            self.repository.create(batch)
            self.db.commit()
            self.db.refresh(batch)
            return batch

        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Batch already exists or violates a database constraint.",
            )

        except Exception:
            self.db.rollback()
            raise

    def update_batch(
        self,
        batch_id: UUID,
        payload: BatchUpdate,
    ) -> Batch:
        batch = self.get_batch(batch_id)

        update_data = payload.model_dump(exclude_unset=True)

        course_id = update_data.get(
            "course_id",
            batch.course_id,
        )

        academic_year_id = update_data.get(
            "academic_year_id",
            batch.academic_year_id,
        )

        self._validate_references(
            course_id,
            academic_year_id,
        )

        name = update_data.get("name", batch.name)

        duplicate = self.repository.get_by_name(
            course_id,
            academic_year_id,
            name,
        )

        if duplicate and duplicate.id != batch.id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A batch with this name already exists for this course and academic year.",
            )

        start_date = update_data.get(
            "start_date",
            batch.start_date,
        )

        end_date = update_data.get(
            "end_date",
            batch.end_date,
        )

        self._validate_date_range(start_date, end_date)

        try:
            for field, value in update_data.items():
                setattr(batch, field, value)

            self.repository.update(batch)
            self.db.commit()
            self.db.refresh(batch)

            return batch

        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Batch update violates a database constraint.",
            )

        except Exception:
            self.db.rollback()
            raise

    def set_batch_status(
        self,
        batch_id: UUID,
        is_active: bool,
    ) -> Batch:
        batch = self.get_batch(batch_id)

        try:
            batch.is_active = is_active

            self.repository.update(batch)
            self.db.commit()
            self.db.refresh(batch)

            return batch

        except Exception:
            self.db.rollback()
            raise
