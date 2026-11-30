from datetime import date
from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.models.identity import Role, User
from app.models.organization import Batch
from app.models.people import Student, StudentEnrollment, CollegeFacultyBatchAccess


class StudentRepository:

    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, student_id: UUID) -> Student | None:
        return (
            self.db.query(Student)
            .options(joinedload(Student.user).joinedload(User.role))
            .filter(Student.id == student_id)
            .first()
        )

    def get_by_user_id(self, user_id: UUID) -> Student | None:
        return (
            self.db.query(Student)
            .options(joinedload(Student.user).joinedload(User.role))
            .filter(Student.user_id == user_id)
            .first()
        )

    def get_by_student_code(self, student_code: str) -> Student | None:
        return self.db.query(Student).filter(Student.student_code == student_code).first()

    def get_user_by_id(self, user_id: UUID) -> User | None:
        return (
            self.db.query(User)
            .options(joinedload(User.role))
            .filter(User.id == user_id)
            .first()
        )

    def list_students(
        self,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
    ) -> tuple[list[Student], int]:
        query = (
            self.db.query(Student)
            .join(User, Student.user_id == User.id)
            .options(joinedload(Student.user).joinedload(User.role))
        )
        count_query = (
            self.db.query(func.count(Student.id))
            .join(User, Student.user_id == User.id)
        )

        if search and search.strip():
            search_term = f"%{search.strip()}%"
            condition = or_(
                Student.student_code.ilike(search_term),
                Student.roll_number.ilike(search_term),
                User.full_name.ilike(search_term),
                User.email.ilike(search_term),
            )
            query = query.filter(condition)
            count_query = count_query.filter(condition)

        total = count_query.scalar() or 0
        students = (
            query.order_by(Student.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )
        return students, total

    def list_students_for_college_faculty(
        self,
        faculty_user_id: UUID,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
    ) -> tuple[list[Student], int]:
        """List active students in batches explicitly granted to this College Faculty user."""
        authorized_batch_ids = (
            self.db.query(CollegeFacultyBatchAccess.batch_id)
            .join(Batch, Batch.id == CollegeFacultyBatchAccess.batch_id)
            .filter(
                CollegeFacultyBatchAccess.user_id == faculty_user_id,
                CollegeFacultyBatchAccess.is_active.is_(True),
                CollegeFacultyBatchAccess.revoked_at.is_(None),
                Batch.is_active.is_(True),
            )
            .distinct()
            .subquery()
        )

        base_query = (
            self.db.query(Student)
            .join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .options(joinedload(Student.user).joinedload(User.role))
            .filter(
                StudentEnrollment.status == "ACTIVE",
                StudentEnrollment.batch_id.in_(
                    self.db.query(authorized_batch_ids.c.batch_id)
                ),
                Student.status == "ACTIVE",
                User.is_active.is_(True),
            )
            .distinct()
        )

        count_query = (
            self.db.query(func.count(func.distinct(Student.id)))
            .join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .filter(
                StudentEnrollment.status == "ACTIVE",
                StudentEnrollment.batch_id.in_(
                    self.db.query(authorized_batch_ids.c.batch_id)
                ),
                Student.status == "ACTIVE",
                User.is_active.is_(True),
            )
        )

        if search and search.strip():
            search_term = f"%{search.strip()}%"
            condition = or_(
                Student.student_code.ilike(search_term),
                Student.roll_number.ilike(search_term),
                User.full_name.ilike(search_term),
                User.email.ilike(search_term),
            )
            base_query = base_query.filter(condition)
            count_query = count_query.filter(condition)

        total = count_query.scalar() or 0
        students = (
            base_query.order_by(Student.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )
        return students, total

    def list_available_student_users(
        self,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
    ) -> tuple[list[User], int]:
        base_query = (
            self.db.query(User)
            .join(Role, User.role_id == Role.id)
            .outerjoin(Student, Student.user_id == User.id)
            .filter(
                func.upper(Role.code) == "STUDENT",
                User.is_active.is_(True),
                Student.id.is_(None),
            )
        )
        count_query = (
            self.db.query(func.count(User.id))
            .join(Role, User.role_id == Role.id)
            .outerjoin(Student, Student.user_id == User.id)
            .filter(
                func.upper(Role.code) == "STUDENT",
                User.is_active.is_(True),
                Student.id.is_(None),
            )
        )

        if search and search.strip():
            search_term = f"%{search.strip()}%"
            condition = or_(
                User.full_name.ilike(search_term),
                User.email.ilike(search_term),
            )
            base_query = base_query.filter(condition)
            count_query = count_query.filter(condition)

        total = count_query.scalar() or 0
        users = (
            base_query.options(joinedload(User.role))
            .order_by(User.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )
        return users, total

    def create(self, student: Student) -> Student:
        self.db.add(student)
        self.db.flush()
        self.db.refresh(student)
        return student

    def get_enrollment_by_id(self, enrollment_id: UUID) -> StudentEnrollment | None:
        return (
            self.db.query(StudentEnrollment)
            .filter(StudentEnrollment.id == enrollment_id)
            .first()
        )

    def list_enrollments(
        self,
        offset: int = 0,
        limit: int = 50,
        student_id: UUID | None = None,
        batch_id: UUID | None = None,
        academic_year_id: UUID | None = None,
        enrollment_status: str | None = None,
    ) -> tuple[list[StudentEnrollment], int]:
        query = self.db.query(StudentEnrollment)

        if student_id:
            query = query.filter(StudentEnrollment.student_id == student_id)
        if batch_id:
            query = query.filter(StudentEnrollment.batch_id == batch_id)
        if academic_year_id:
            query = query.filter(StudentEnrollment.academic_year_id == academic_year_id)
        if enrollment_status:
            query = query.filter(StudentEnrollment.status == enrollment_status)

        total = query.count()
        enrollments = (
            query.order_by(StudentEnrollment.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )
        return enrollments, total

    def create_enrollment(self, enrollment: StudentEnrollment) -> StudentEnrollment:
        self.db.add(enrollment)
        self.db.flush()
        self.db.refresh(enrollment)
        return enrollment

    def update_enrollment(self, enrollment: StudentEnrollment) -> StudentEnrollment:
        self.db.flush()
        self.db.refresh(enrollment)
        return enrollment
