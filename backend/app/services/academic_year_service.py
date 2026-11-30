
from math import ceil
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.organization import AcademicYear
from app.repositories.academic_year_repository import AcademicYearRepository
from app.schemas.academic_year import (
    AcademicYearCreate,
    AcademicYearListResponse,
    AcademicYearRead,
    AcademicYearUpdate,
)


class AcademicYearService:
    def __init__(self, db: Session):
        self.db = db
        self.repository = AcademicYearRepository(db)

    def list_academic_years(
        self,
        page: int = 1,
        page_size: int = 50,
        search: str | None = None,
        is_current: bool | None = None,
    ) -> AcademicYearListResponse:
        if page < 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Page must be greater than or equal to 1.",
            )

        if page_size < 1 or page_size > 100:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Page size must be between 1 and 100.",
            )

        offset = (page - 1) * page_size

        academic_years, total = self.repository.list_academic_years(
            offset=offset,
            limit=page_size,
            search=search,
            is_current=is_current,
        )

        return AcademicYearListResponse(
            items=academic_years,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=ceil(total / page_size) if total else 0,
        )

    def get_academic_year(self, academic_year_id: UUID) -> AcademicYear:
        academic_year = self.repository.get_by_id(academic_year_id)

        if not academic_year:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Academic year not found.",
            )

        return academic_year

    def get_current_academic_year(self) -> AcademicYear:
        academic_year = self.repository.get_current()

        if not academic_year:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No current academic year has been configured.",
            )

        return academic_year

    def create_academic_year(
        self,
        data: AcademicYearCreate,
    ) -> AcademicYear:
        existing = self.repository.get_by_name(data.name)

        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An academic year with this name already exists.",
            )

        academic_year = AcademicYear(
            name=data.name.strip(),
            start_date=data.start_date,
            end_date=data.end_date,
            is_current=False,
        )

        try:
            self.repository.create(academic_year)

            if data.is_current:
                self._set_current(academic_year)

            self.db.commit()
            self.db.refresh(academic_year)

            return academic_year

        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Academic year could not be created because of a duplicate or database constraint.",
            )

        except Exception:
            self.db.rollback()
            raise

    def update_academic_year(
        self,
        academic_year_id: UUID,
        data: AcademicYearUpdate,
    ) -> AcademicYear:
        academic_year = self.get_academic_year(academic_year_id)

        update_data = data.model_dump(exclude_unset=True)

        if "name" in update_data and update_data["name"] is not None:
            new_name = update_data["name"].strip()
            existing = self.repository.get_by_name(new_name)

            if existing and existing.id != academic_year.id:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="An academic year with this name already exists.",
                )

            update_data["name"] = new_name

        new_start_date = update_data.get(
            "start_date", academic_year.start_date
        )
        new_end_date = update_data.get(
            "end_date", academic_year.end_date
        )

        if new_end_date < new_start_date:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="End date cannot be earlier than start date.",
            )

        try:
            if update_data.get("is_current") is True:
                self._set_current(academic_year)

            for field, value in update_data.items():
                if field != "is_current" or value is not True:
                    setattr(academic_year, field, value)

            self.repository.update(academic_year)
            self.db.commit()
            self.db.refresh(academic_year)

            return academic_year

        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Academic year could not be updated because of a duplicate or database constraint.",
            )

        except Exception:
            self.db.rollback()
            raise

    def set_current_academic_year(
        self,
        academic_year_id: UUID,
    ) -> AcademicYear:
        academic_year = self.get_academic_year(academic_year_id)

        try:
            self._set_current(academic_year)
            self.db.commit()
            self.db.refresh(academic_year)
            return academic_year

        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Could not change the current academic year.",
            )

        except Exception:
            self.db.rollback()
            raise

    def _set_current(self, academic_year: AcademicYear) -> None:
        """
        Mark the selected academic year as current
        and unset the previous current academic year.
        """
        current_year = self.repository.get_current()

        if current_year and current_year.id != academic_year.id:
            current_year.is_current = False

        academic_year.is_current = True
        self.db.flush()
