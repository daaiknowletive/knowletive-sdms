from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.identity import User
from app.models.organization import Course
from app.repositories.course_repository import CourseRepository
from app.schemas.course import CourseCreate, CourseUpdate


class CourseService:
    def __init__(self, db: Session):
        self.db = db
        self.repository = CourseRepository(db)

    def create_course(
        self,
        payload: CourseCreate,
        current_user: User,
    ) -> Course:
        """Create a new course."""

        code = payload.code.strip()
        name = payload.name.strip()

        if not code or not name:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Course code and name cannot be empty.",
            )

        if self.repository.get_by_code(code):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Course code already exists.",
            )

        course = Course(
            code=code,
            name=name,
            description=(
                payload.description.strip()
                if payload.description
                else None
            ),
            duration_months=payload.duration_months,
            is_active=True,
        )

        try:
            self.repository.create(course)
            self.db.commit()
            return self.repository.get_by_id(course.id)

        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Course code already exists.",
            )

        except Exception:
            self.db.rollback()
            raise

    def get_course(self, course_id: UUID) -> Course:
        course = self.repository.get_by_id(course_id)

        if course is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course not found.",
            )

        return course

    def list_courses(
        self,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
        is_active: bool | None = None,
    ):
        return self.repository.list_courses(
            offset=offset,
            limit=limit,
            search=search,
            is_active=is_active,
        )

    def update_course(
        self,
        course_id: UUID,
        payload: CourseUpdate,
    ) -> Course:
        course = self.get_course(course_id)

        updates = payload.model_dump(exclude_unset=True)

        if not updates:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No update data provided.",
            )

        if "code" in updates and updates["code"] is not None:
            code = updates["code"].strip()

            if not code:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Course code cannot be empty.",
                )

            existing = self.repository.get_by_code(code)

            if existing and existing.id != course.id:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Course code already exists.",
                )

            updates["code"] = code

        if "name" in updates and updates["name"] is not None:
            name = updates["name"].strip()

            if not name:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Course name cannot be empty.",
                )

            updates["name"] = name

        if "description" in updates and updates["description"]:
            updates["description"] = updates["description"].strip()

        for field, value in updates.items():
            setattr(course, field, value)

        try:
            self.repository.update(course)
            self.db.commit()
            return self.repository.get_by_id(course.id)

        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Course update conflicts with existing data.",
            )

        except Exception:
            self.db.rollback()
            raise