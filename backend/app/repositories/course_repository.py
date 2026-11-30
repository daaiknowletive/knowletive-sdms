from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models.organization import Course


class CourseRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, course_id: UUID) -> Course | None:
        """Get a course using its ID."""
        return (
            self.db.query(Course)
            .filter(Course.id == course_id)
            .first()
        )

    def get_by_code(self, code: str) -> Course | None:
        """Find a course using its code, ignoring letter case."""
        return (
            self.db.query(Course)
            .filter(
                func.lower(Course.code) == code.strip().lower()
            )
            .first()
        )

    def list_courses(
        self,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
        is_active: bool | None = None,
    ) -> tuple[list[Course], int]:
        """Return paginated courses with optional search and status filter."""

        query = self.db.query(Course)
        count_query = self.db.query(func.count(Course.id))

        if search and search.strip():
            term = f"%{search.strip()}%"

            condition = or_(
                Course.code.ilike(term),
                Course.name.ilike(term),
                Course.description.ilike(term),
            )

            query = query.filter(condition)
            count_query = count_query.filter(condition)

        if is_active is not None:
            query = query.filter(
                Course.is_active.is_(is_active)
            )
            count_query = count_query.filter(
                Course.is_active.is_(is_active)
            )

        total = count_query.scalar() or 0

        courses = (
            query
            .order_by(Course.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        return courses, total

    def create(self, course: Course) -> Course:
        """Add a new course."""
        self.db.add(course)
        self.db.flush()
        self.db.refresh(course)
        return course

    def update(self, course: Course) -> Course:
        """Update an existing course."""
        self.db.flush()
        self.db.refresh(course)
        return course