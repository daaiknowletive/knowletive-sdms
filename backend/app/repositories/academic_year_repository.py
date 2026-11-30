
from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models.organization import AcademicYear


class AcademicYearRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, academic_year_id: UUID) -> AcademicYear | None:
        """Get an academic year using its ID."""
        return (
            self.db.query(AcademicYear)
            .filter(AcademicYear.id == academic_year_id)
            .first()
        )

    def get_by_name(self, name: str) -> AcademicYear | None:
        """Find an academic year by name, ignoring letter case."""
        return (
            self.db.query(AcademicYear)
            .filter(
                func.lower(AcademicYear.name) == name.strip().lower()
            )
            .first()
        )

    def list_academic_years(
        self,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
        is_current: bool | None = None,
    ) -> tuple[list[AcademicYear], int]:
        """Return paginated academic years with optional filters."""

        query = self.db.query(AcademicYear)
        count_query = self.db.query(func.count(AcademicYear.id))

        if search and search.strip():
            term = f"%{search.strip()}%"

            condition = AcademicYear.name.ilike(term)

            query = query.filter(condition)
            count_query = count_query.filter(condition)

        if is_current is not None:
            query = query.filter(
                AcademicYear.is_current.is_(is_current)
            )
            count_query = count_query.filter(
                AcademicYear.is_current.is_(is_current)
            )

        total = count_query.scalar() or 0

        academic_years = (
            query
            .order_by(AcademicYear.start_date.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        return academic_years, total

    def get_current(self) -> AcademicYear | None:
        """Get the currently selected academic year."""
        return (
            self.db.query(AcademicYear)
            .filter(AcademicYear.is_current.is_(True))
            .first()
        )

    def create(self, academic_year: AcademicYear) -> AcademicYear:
        """Add a new academic year."""
        self.db.add(academic_year)
        self.db.flush()
        self.db.refresh(academic_year)
        return academic_year

    def update(self, academic_year: AcademicYear) -> AcademicYear:
        """Update an existing academic year."""
        self.db.flush()
        self.db.refresh(academic_year)
        return academic_year
