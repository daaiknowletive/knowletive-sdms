from datetime import date
from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.models.identity import Role, User
from app.models.organization import Batch
from app.models.people import (
    CollegeFacultyBatchAccess,
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)


class FacultyRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, faculty_id: UUID) -> Faculty | None:
        return (
            self.db.query(Faculty)
            .options(joinedload(Faculty.user).joinedload(User.role))
            .filter(Faculty.id == faculty_id)
            .first()
        )

    def get_by_user_id(self, user_id: UUID) -> Faculty | None:
        return (
            self.db.query(Faculty)
            .options(joinedload(Faculty.user).joinedload(User.role))
            .filter(Faculty.user_id == user_id)
            .first()
        )

    def get_by_employee_code(self, employee_code: str) -> Faculty | None:
        return (
            self.db.query(Faculty)
            .filter(func.lower(Faculty.employee_code) == employee_code.strip().lower())
            .first()
        )

    def get_user_by_id(self, user_id: UUID) -> User | None:
        return (
            self.db.query(User)
            .options(joinedload(User.role))
            .filter(User.id == user_id)
            .first()
        )

    def list_faculty(
        self,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
        is_active: bool | None = None,
    ) -> tuple[list[Faculty], int]:
        query = (
            self.db.query(Faculty)
            .join(User, Faculty.user_id == User.id)
            .options(joinedload(Faculty.user).joinedload(User.role))
        )
        count_query = self.db.query(func.count(Faculty.id)).join(
            User, Faculty.user_id == User.id
        )

        if search and search.strip():
            term = f"%{search.strip()}%"
            condition = or_(
                Faculty.employee_code.ilike(term),
                Faculty.designation.ilike(term),
                Faculty.department.ilike(term),
                Faculty.phone.ilike(term),
                User.full_name.ilike(term),
                User.email.ilike(term),
            )
            query = query.filter(condition)
            count_query = count_query.filter(condition)

        if is_active is not None:
            query = query.filter(Faculty.is_active.is_(is_active))
            count_query = count_query.filter(Faculty.is_active.is_(is_active))

        total = count_query.scalar() or 0
        faculty_members = (
            query.order_by(Faculty.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )
        return faculty_members, total

    def list_faculty_for_college_faculty(
        self,
        college_faculty_user_id: UUID,
        as_of: date,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
    ) -> tuple[list[Faculty], int]:
        """Return active faculty assigned to batches granted to this College Faculty."""
        base_query = (
            self.db.query(Faculty)
            .join(User, Faculty.user_id == User.id)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.faculty_id == Faculty.id,
            )
            .join(Batch, Batch.id == FacultyBatchAssignment.batch_id)
            .join(
                CollegeFacultyBatchAccess,
                CollegeFacultyBatchAccess.batch_id == Batch.id,
            )
            .options(joinedload(Faculty.user).joinedload(User.role))
            .filter(
                CollegeFacultyBatchAccess.user_id == college_faculty_user_id,
                CollegeFacultyBatchAccess.is_active.is_(True),
                CollegeFacultyBatchAccess.revoked_at.is_(None),
                Faculty.is_active.is_(True),
                User.is_active.is_(True),
                FacultyBatchAssignment.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= as_of)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= as_of)
                ),
                Batch.is_active.is_(True),
            )
        )

        if search and search.strip():
            term = f"%{search.strip()}%"
            base_query = base_query.filter(
                or_(
                    Faculty.employee_code.ilike(term),
                    Faculty.designation.ilike(term),
                    Faculty.department.ilike(term),
                    Faculty.phone.ilike(term),
                    User.full_name.ilike(term),
                    User.email.ilike(term),
                )
            )

        total = (
            base_query.with_entities(func.count(func.distinct(Faculty.id))).scalar()
            or 0
        )
        faculty_members = (
            base_query.distinct()
            .order_by(Faculty.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )
        return faculty_members, total

    def get_college_faculty_batch_overview(
        self,
        college_faculty_user_id: UUID,
        as_of: date,
    ) -> list[dict]:
        """Return each authorized batch with its active faculty and students.

        Access is determined only by CollegeFacultyBatchAccess. Faculty are
        included when they have an active, currently valid assignment to the
        batch. Students are included when they have an ACTIVE enrollment in
        the batch and both their profile and user account are active.
        """
        authorized_batches = (
            self.db.query(Batch)
            .join(
                CollegeFacultyBatchAccess,
                CollegeFacultyBatchAccess.batch_id == Batch.id,
            )
            .filter(
                CollegeFacultyBatchAccess.user_id == college_faculty_user_id,
                CollegeFacultyBatchAccess.is_active.is_(True),
                CollegeFacultyBatchAccess.revoked_at.is_(None),
                Batch.is_active.is_(True),
            )
            .order_by(Batch.name.asc())
            .all()
        )

        if not authorized_batches:
            return []

        batch_ids = [batch.id for batch in authorized_batches]

        faculty_rows = (
            self.db.query(FacultyBatchAssignment.batch_id, Faculty)
            .join(Faculty, FacultyBatchAssignment.faculty_id == Faculty.id)
            .join(User, Faculty.user_id == User.id)
            .options(joinedload(Faculty.user).joinedload(User.role))
            .filter(
                FacultyBatchAssignment.batch_id.in_(batch_ids),
                FacultyBatchAssignment.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= as_of)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= as_of)
                ),
                Faculty.is_active.is_(True),
                User.is_active.is_(True),
            )
            .order_by(User.full_name.asc())
            .all()
        )

        faculty_by_batch: dict[UUID, list[Faculty]] = {}
        seen_faculty: set[tuple[UUID, UUID]] = set()
        for batch_id, fac in faculty_rows:
            key = (batch_id, fac.id)
            if key not in seen_faculty:
                seen_faculty.add(key)
                faculty_by_batch.setdefault(batch_id, []).append(fac)

        student_rows = (
            self.db.query(StudentEnrollment.batch_id, Student)
            .join(Student, StudentEnrollment.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .options(joinedload(Student.user).joinedload(User.role))
            .filter(
                StudentEnrollment.batch_id.in_(batch_ids),
                StudentEnrollment.status == "ACTIVE",
                Student.status == "ACTIVE",
                User.is_active.is_(True),
            )
            .order_by(User.full_name.asc())
            .all()
        )

        students_by_batch: dict[UUID, list[Student]] = {}
        seen_students: set[tuple[UUID, UUID]] = set()
        for batch_id, stu in student_rows:
            key = (batch_id, stu.id)
            if key not in seen_students:
                seen_students.add(key)
                students_by_batch.setdefault(batch_id, []).append(stu)

        overview: list[dict] = []
        for batch in authorized_batches:
            faculty_members = faculty_by_batch.get(batch.id, [])
            students = students_by_batch.get(batch.id, [])
            overview.append(
                {
                    "batch_id": batch.id,
                    "batch_name": batch.name,
                    "batch_code": batch.code,
                    "is_active": batch.is_active,
                    "faculty": faculty_members,
                    "faculty_count": len(faculty_members),
                    "students": students,
                    "student_count": len(students),
                }
            )

        return overview

    def list_available_faculty_users(
        self,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
    ) -> tuple[list[User], int]:
        base_query = (
            self.db.query(User)
            .join(Role, User.role_id == Role.id)
            .outerjoin(Faculty, Faculty.user_id == User.id)
            .filter(
                func.upper(Role.code) == "FACULTY",
                User.is_active.is_(True),
                Faculty.id.is_(None),
            )
        )
        count_query = (
            self.db.query(func.count(User.id))
            .join(Role, User.role_id == Role.id)
            .outerjoin(Faculty, Faculty.user_id == User.id)
            .filter(
                func.upper(Role.code) == "FACULTY",
                User.is_active.is_(True),
                Faculty.id.is_(None),
            )
        )

        if search and search.strip():
            term = f"%{search.strip()}%"
            condition = or_(User.full_name.ilike(term), User.email.ilike(term))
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

    def create(self, faculty: Faculty) -> Faculty:
        self.db.add(faculty)
        self.db.flush()
        self.db.refresh(faculty)
        return faculty

    def get_batch_by_id(self, batch_id: UUID) -> Batch | None:
        return self.db.query(Batch).filter(Batch.id == batch_id).first()

    def get_assignment_by_id(self, assignment_id: UUID) -> FacultyBatchAssignment | None:
        return (
            self.db.query(FacultyBatchAssignment)
            .filter(FacultyBatchAssignment.id == assignment_id)
            .first()
        )

    def get_existing_assignment(
        self, faculty_id: UUID, batch_id: UUID
    ) -> FacultyBatchAssignment | None:
        return (
            self.db.query(FacultyBatchAssignment)
            .filter(
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.batch_id == batch_id,
            )
            .first()
        )

    def list_faculty_assignments(self, faculty_id: UUID) -> list[FacultyBatchAssignment]:
        return (
            self.db.query(FacultyBatchAssignment)
            .filter(FacultyBatchAssignment.faculty_id == faculty_id)
            .order_by(FacultyBatchAssignment.created_at.desc())
            .all()
        )

    def list_my_active_batch_assignments(
        self, faculty_id: UUID, as_of: date
    ) -> list[dict]:
        rows = (
            self.db.query(
                FacultyBatchAssignment.id.label("assignment_id"),
                FacultyBatchAssignment.batch_id,
                FacultyBatchAssignment.assigned_from,
                FacultyBatchAssignment.assigned_until,
                Batch.name.label("batch_name"),
                Batch.code.label("batch_code"),
            )
            .join(Batch, Batch.id == FacultyBatchAssignment.batch_id)
            .filter(
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.is_active.is_(True),
                Batch.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= as_of)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= as_of)
                ),
            )
            .order_by(Batch.name.asc())
            .all()
        )
        return [
            {
                "assignment_id": row.assignment_id,
                "batch_id": row.batch_id,
                "batch_name": row.batch_name,
                "batch_code": row.batch_code,
                "assigned_from": row.assigned_from,
                "assigned_until": row.assigned_until,
            }
            for row in rows
        ]

    def create_assignment(self, assignment: FacultyBatchAssignment) -> FacultyBatchAssignment:
        self.db.add(assignment)
        self.db.flush()
        self.db.refresh(assignment)
        return assignment

    def list_assigned_students(
        self,
        faculty_id: UUID,
        as_of: date,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
    ) -> tuple[list[Student], int]:
        query = (
            self.db.query(Student)
            .join(User, Student.user_id == User.id)
            .join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
            .join(Batch, Batch.id == StudentEnrollment.batch_id)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.batch_id == StudentEnrollment.batch_id,
            )
            .options(joinedload(Student.user).joinedload(User.role))
            .filter(
                FacultyBatchAssignment.faculty_id == faculty_id,
                FacultyBatchAssignment.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= as_of)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= as_of)
                ),
                Batch.is_active.is_(True),
                StudentEnrollment.status == "ACTIVE",
                # The approved monitoring scope includes all ACTIVE
                # enrollments in the assigned batches, even if end_date passed.
                Student.status == "ACTIVE",
                User.is_active.is_(True),
            )
        )

        if search and search.strip():
            term = f"%{search.strip()}%"
            query = query.filter(
                or_(
                    Student.student_code.ilike(term),
                    Student.roll_number.ilike(term),
                    User.full_name.ilike(term),
                    User.email.ilike(term),
                )
            )

        total = (
            query.with_entities(func.count(func.distinct(Student.id))).scalar()
            or 0
        )
        students = (
            query.distinct()
            .order_by(Student.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )
        return students, total
