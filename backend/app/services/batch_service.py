
from datetime import date
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, or_, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.attendance import AttendanceRecord, AttendanceSession
from app.models.identity import User
from app.models.organization import Batch, Course, AcademicYear
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)
from app.models.work_submissions import WorkAssignment
from app.repositories.batch_repository import BatchRepository
from app.schemas.batch import BatchCreate, BatchUpdate
from app.services.leaderboard_service import invalidate_leaderboard_cache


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


    def get_batch_details(
        self,
        batch_id: UUID,
        search: str | None = None,
        page: int = 1,
        page_size: int = 10,
    ) -> dict:
        batch = self.get_batch(batch_id)
        course = self.db.query(Course).filter(Course.id == batch.course_id).first()
        academic_year = (
            self.db.query(AcademicYear)
            .filter(AcademicYear.id == batch.academic_year_id)
            .first()
        )

        today = date.today()
        if not batch.is_active:
            computed_status = "Inactive"
        elif batch.start_date and batch.start_date > today:
            computed_status = "Upcoming"
        elif batch.end_date and batch.end_date < today:
            computed_status = "Completed"
        else:
            computed_status = "Active"

        duration_days = (
            (batch.end_date - batch.start_date).days + 1
            if batch.start_date and batch.end_date and batch.end_date >= batch.start_date
            else None
        )

        # Assigned faculty for this batch
        faculty_rows = (
            self.db.query(Faculty, User)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.faculty_id == Faculty.id,
            )
            .join(User, User.id == Faculty.user_id)
            .filter(
                FacultyBatchAssignment.batch_id == batch.id,
                FacultyBatchAssignment.is_active.is_(True),
            )
            .order_by(User.full_name.asc())
            .all()
        )
        assigned_faculty = [
            {
                "faculty_id": str(fac.id),
                "full_name": usr.full_name,
                "email": usr.email,
                "employee_code": fac.employee_code,
            }
            for fac, usr in faculty_rows
        ]

        # Attendance overview (submitted sessions strictly for this batch)
        total_lectures = (
            self.db.query(func.count(func.distinct(AttendanceSession.id)))
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
            )
            .scalar()
            or 0
        )
        eligible_records = (
            self.db.query(func.count(AttendanceRecord.id))
            .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
                AttendanceRecord.status != "ON_HOLD",
            )
            .scalar()
            or 0
        )
        absent_records = (
            self.db.query(func.count(AttendanceRecord.id))
            .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
                AttendanceRecord.status == "ABSENT",
            )
            .scalar()
            or 0
        )
        avg_attendance_percent = (
            round(((eligible_records - absent_records) / eligible_records) * 100, 1)
            if eligible_records > 0
            else 0.0
        )

        # Total students assigned to this batch (all active/on_hold/enrolled strictly for this batch)
        total_assigned_students = (
            self.db.query(func.count(func.distinct(StudentEnrollment.student_id)))
            .filter(StudentEnrollment.batch_id == batch.id)
            .scalar()
            or 0
        )

        # Paginated students strictly in this batch
        student_query = (
            self.db.query(StudentEnrollment, Student, User)
            .join(Student, Student.id == StudentEnrollment.student_id)
            .join(User, User.id == Student.user_id)
            .filter(StudentEnrollment.batch_id == batch.id)
        )
        if search and search.strip():
            term = f"%{search.strip()}%"
            student_query = student_query.filter(
                or_(
                    User.full_name.ilike(term),
                    User.email.ilike(term),
                    Student.student_code.ilike(term),
                    Student.phone.ilike(term),
                )
            )

        filtered_total = student_query.count()
        offset = (page - 1) * page_size
        student_rows = (
            student_query.order_by(User.full_name.asc())
            .offset(offset)
            .limit(page_size)
            .all()
        )
        students = [
            {
                "enrollment_id": str(enr.id),
                "student_id": str(stu.id),
                "student_code": stu.student_code,
                "full_name": usr.full_name,
                "email": usr.email,
                "phone": stu.phone,
                "course_name": course.name if course else None,
                "enrollment_date": (
                    enr.enrollment_date.isoformat() if enr.enrollment_date else None
                ),
                "enrollment_status": enr.status,
                "student_status": stu.status,
            }
            for enr, stu, usr in student_rows
        ]
        total_pages = (
            (filtered_total + page_size - 1) // page_size
            if filtered_total
            else 0
        )

        # Recent batch activities (latest submitted sessions & published assignments)
        recent_sessions = (
            self.db.query(AttendanceSession)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
            )
            .order_by(AttendanceSession.attendance_date.desc())
            .limit(5)
            .all()
        )
        recent_assignments = (
            self.db.query(WorkAssignment)
            .filter(
                WorkAssignment.batch_id == batch.id,
                WorkAssignment.status.in_(("PUBLISHED", "CLOSED")),
            )
            .order_by(WorkAssignment.created_at.desc())
            .limit(5)
            .all()
        )
        recent_activities = [
            {
                "type": "ATTENDANCE",
                "title": f"Attendance submitted ({s.attendance_date.isoformat()})",
                "date": s.attendance_date.isoformat(),
            }
            for s in recent_sessions
        ] + [
            {
                "type": "ASSIGNMENT",
                "title": f"Assignment: {a.title}",
                "date": a.created_at.date().isoformat() if a.created_at else "",
            }
            for a in recent_assignments
        ]
        recent_activities.sort(key=lambda item: item["date"], reverse=True)

        return {
            "batch": {
                "id": str(batch.id),
                "name": batch.name,
                "code": batch.code,
                "course_id": str(batch.course_id),
                "course_name": course.name if course else None,
                "academic_year_id": str(batch.academic_year_id),
                "academic_year_name": academic_year.name if academic_year else None,
                "capacity": batch.capacity,
                "start_date": batch.start_date.isoformat() if batch.start_date else None,
                "end_date": batch.end_date.isoformat() if batch.end_date else None,
                "duration_days": duration_days,
                "course_duration_months": course.duration_months if course else None,
                "is_active": batch.is_active,
                "computed_status": computed_status,
                "total_assigned_students": int(total_assigned_students),
                "created_at": batch.created_at.isoformat() if batch.created_at else None,
            },
            "assigned_faculty": assigned_faculty,
            "attendance_overview": {
                "total_lectures": int(total_lectures),
                "average_attendance_percent": avg_attendance_percent,
            },
            "students": {
                "items": students,
                "total": filtered_total,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
            },
            "recent_activities": recent_activities[:6],
        }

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


    def get_batch_details(
        self,
        batch_id: UUID,
        search: str | None = None,
        page: int = 1,
        page_size: int = 10,
    ) -> dict:
        batch = self.get_batch(batch_id)
        course = self.db.query(Course).filter(Course.id == batch.course_id).first()
        academic_year = (
            self.db.query(AcademicYear)
            .filter(AcademicYear.id == batch.academic_year_id)
            .first()
        )

        today = date.today()
        if not batch.is_active:
            computed_status = "Inactive"
        elif batch.start_date and batch.start_date > today:
            computed_status = "Upcoming"
        elif batch.end_date and batch.end_date < today:
            computed_status = "Completed"
        else:
            computed_status = "Active"

        duration_days = (
            (batch.end_date - batch.start_date).days + 1
            if batch.start_date and batch.end_date and batch.end_date >= batch.start_date
            else None
        )

        # Assigned faculty for this batch
        faculty_rows = (
            self.db.query(Faculty, User)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.faculty_id == Faculty.id,
            )
            .join(User, User.id == Faculty.user_id)
            .filter(
                FacultyBatchAssignment.batch_id == batch.id,
                FacultyBatchAssignment.is_active.is_(True),
            )
            .order_by(User.full_name.asc())
            .all()
        )
        assigned_faculty = [
            {
                "faculty_id": str(fac.id),
                "full_name": usr.full_name,
                "email": usr.email,
                "employee_code": fac.employee_code,
            }
            for fac, usr in faculty_rows
        ]

        # Attendance overview (submitted sessions strictly for this batch)
        total_lectures = (
            self.db.query(func.count(func.distinct(AttendanceSession.id)))
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
            )
            .scalar()
            or 0
        )
        eligible_records = (
            self.db.query(func.count(AttendanceRecord.id))
            .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
                AttendanceRecord.status != "ON_HOLD",
            )
            .scalar()
            or 0
        )
        absent_records = (
            self.db.query(func.count(AttendanceRecord.id))
            .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
                AttendanceRecord.status == "ABSENT",
            )
            .scalar()
            or 0
        )
        avg_attendance_percent = (
            round(((eligible_records - absent_records) / eligible_records) * 100, 1)
            if eligible_records > 0
            else 0.0
        )

        # Total students assigned to this batch (all active/on_hold/enrolled strictly for this batch)
        total_assigned_students = (
            self.db.query(func.count(func.distinct(StudentEnrollment.student_id)))
            .filter(StudentEnrollment.batch_id == batch.id)
            .scalar()
            or 0
        )

        # Paginated students strictly in this batch
        student_query = (
            self.db.query(StudentEnrollment, Student, User)
            .join(Student, Student.id == StudentEnrollment.student_id)
            .join(User, User.id == Student.user_id)
            .filter(StudentEnrollment.batch_id == batch.id)
        )
        if search and search.strip():
            term = f"%{search.strip()}%"
            student_query = student_query.filter(
                or_(
                    User.full_name.ilike(term),
                    User.email.ilike(term),
                    Student.student_code.ilike(term),
                    Student.phone.ilike(term),
                )
            )

        filtered_total = student_query.count()
        offset = (page - 1) * page_size
        student_rows = (
            student_query.order_by(User.full_name.asc())
            .offset(offset)
            .limit(page_size)
            .all()
        )
        students = [
            {
                "enrollment_id": str(enr.id),
                "student_id": str(stu.id),
                "student_code": stu.student_code,
                "full_name": usr.full_name,
                "email": usr.email,
                "phone": stu.phone,
                "course_name": course.name if course else None,
                "enrollment_date": (
                    enr.enrollment_date.isoformat() if enr.enrollment_date else None
                ),
                "enrollment_status": enr.status,
                "student_status": stu.status,
            }
            for enr, stu, usr in student_rows
        ]
        total_pages = (
            (filtered_total + page_size - 1) // page_size
            if filtered_total
            else 0
        )

        # Recent batch activities (latest submitted sessions & published assignments)
        recent_sessions = (
            self.db.query(AttendanceSession)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
            )
            .order_by(AttendanceSession.attendance_date.desc())
            .limit(5)
            .all()
        )
        recent_assignments = (
            self.db.query(WorkAssignment)
            .filter(
                WorkAssignment.batch_id == batch.id,
                WorkAssignment.status.in_(("PUBLISHED", "CLOSED")),
            )
            .order_by(WorkAssignment.created_at.desc())
            .limit(5)
            .all()
        )
        recent_activities = [
            {
                "type": "ATTENDANCE",
                "title": f"Attendance submitted ({s.attendance_date.isoformat()})",
                "date": s.attendance_date.isoformat(),
            }
            for s in recent_sessions
        ] + [
            {
                "type": "ASSIGNMENT",
                "title": f"Assignment: {a.title}",
                "date": a.created_at.date().isoformat() if a.created_at else "",
            }
            for a in recent_assignments
        ]
        recent_activities.sort(key=lambda item: item["date"], reverse=True)

        return {
            "batch": {
                "id": str(batch.id),
                "name": batch.name,
                "code": batch.code,
                "course_id": str(batch.course_id),
                "course_name": course.name if course else None,
                "academic_year_id": str(batch.academic_year_id),
                "academic_year_name": academic_year.name if academic_year else None,
                "capacity": batch.capacity,
                "start_date": batch.start_date.isoformat() if batch.start_date else None,
                "end_date": batch.end_date.isoformat() if batch.end_date else None,
                "duration_days": duration_days,
                "course_duration_months": course.duration_months if course else None,
                "is_active": batch.is_active,
                "computed_status": computed_status,
                "total_assigned_students": int(total_assigned_students),
                "created_at": batch.created_at.isoformat() if batch.created_at else None,
            },
            "assigned_faculty": assigned_faculty,
            "attendance_overview": {
                "total_lectures": int(total_lectures),
                "average_attendance_percent": avg_attendance_percent,
            },
            "students": {
                "items": students,
                "total": filtered_total,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
            },
            "recent_activities": recent_activities[:6],
        }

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

    def get_batch_details(
        self,
        batch_id: UUID,
        search: str | None = None,
        page: int = 1,
        page_size: int = 10,
    ) -> dict:
        batch = self.get_batch(batch_id)
        course = self.db.query(Course).filter(Course.id == batch.course_id).first()
        academic_year = (
            self.db.query(AcademicYear)
            .filter(AcademicYear.id == batch.academic_year_id)
            .first()
        )

        today = date.today()
        if not batch.is_active:
            computed_status = "Inactive"
        elif batch.start_date and batch.start_date > today:
            computed_status = "Upcoming"
        elif batch.end_date and batch.end_date < today:
            computed_status = "Completed"
        else:
            computed_status = "Active"

        duration_days = (
            (batch.end_date - batch.start_date).days + 1
            if batch.start_date and batch.end_date and batch.end_date >= batch.start_date
            else None
        )

        # Assigned faculty for this batch
        faculty_rows = (
            self.db.query(Faculty, User)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.faculty_id == Faculty.id,
            )
            .join(User, User.id == Faculty.user_id)
            .filter(
                FacultyBatchAssignment.batch_id == batch.id,
                FacultyBatchAssignment.is_active.is_(True),
            )
            .order_by(User.full_name.asc())
            .all()
        )
        assigned_faculty = [
            {
                "faculty_id": str(fac.id),
                "full_name": usr.full_name,
                "email": usr.email,
                "employee_code": fac.employee_code,
            }
            for fac, usr in faculty_rows
        ]

        # Attendance overview (submitted sessions strictly for this batch)
        total_lectures = (
            self.db.query(func.count(func.distinct(AttendanceSession.id)))
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
            )
            .scalar()
            or 0
        )
        eligible_records = (
            self.db.query(func.count(AttendanceRecord.id))
            .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
                AttendanceRecord.status != "ON_HOLD",
            )
            .scalar()
            or 0
        )
        absent_records = (
            self.db.query(func.count(AttendanceRecord.id))
            .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
                AttendanceRecord.status == "ABSENT",
            )
            .scalar()
            or 0
        )
        avg_attendance_percent = (
            round(((eligible_records - absent_records) / eligible_records) * 100, 1)
            if eligible_records > 0
            else 0.0
        )

        # Total students assigned to this batch (all active/on_hold/enrolled strictly for this batch)
        total_assigned_students = (
            self.db.query(func.count(func.distinct(StudentEnrollment.student_id)))
            .filter(StudentEnrollment.batch_id == batch.id)
            .scalar()
            or 0
        )

        # Paginated students strictly in this batch
        student_query = (
            self.db.query(StudentEnrollment, Student, User)
            .join(Student, Student.id == StudentEnrollment.student_id)
            .join(User, User.id == Student.user_id)
            .filter(StudentEnrollment.batch_id == batch.id)
        )
        if search and search.strip():
            term = f"%{search.strip()}%"
            student_query = student_query.filter(
                or_(
                    User.full_name.ilike(term),
                    User.email.ilike(term),
                    Student.student_code.ilike(term),
                    Student.phone.ilike(term),
                )
            )

        filtered_total = student_query.count()
        offset = (page - 1) * page_size
        student_rows = (
            student_query.order_by(User.full_name.asc())
            .offset(offset)
            .limit(page_size)
            .all()
        )
        students = [
            {
                "enrollment_id": str(enr.id),
                "student_id": str(stu.id),
                "student_code": stu.student_code,
                "full_name": usr.full_name,
                "email": usr.email,
                "phone": stu.phone,
                "course_name": course.name if course else None,
                "enrollment_date": (
                    enr.enrollment_date.isoformat() if enr.enrollment_date else None
                ),
                "enrollment_status": enr.status,
                "student_status": stu.status,
            }
            for enr, stu, usr in student_rows
        ]
        total_pages = (
            (filtered_total + page_size - 1) // page_size
            if filtered_total
            else 0
        )

        # Recent batch activities (latest submitted sessions & published assignments)
        recent_sessions = (
            self.db.query(AttendanceSession)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
            )
            .order_by(AttendanceSession.attendance_date.desc())
            .limit(5)
            .all()
        )
        recent_assignments = (
            self.db.query(WorkAssignment)
            .filter(
                WorkAssignment.batch_id == batch.id,
                WorkAssignment.status.in_(("PUBLISHED", "CLOSED")),
            )
            .order_by(WorkAssignment.created_at.desc())
            .limit(5)
            .all()
        )
        recent_activities = [
            {
                "type": "ATTENDANCE",
                "title": f"Attendance submitted ({s.attendance_date.isoformat()})",
                "date": s.attendance_date.isoformat(),
            }
            for s in recent_sessions
        ] + [
            {
                "type": "ASSIGNMENT",
                "title": f"Assignment: {a.title}",
                "date": a.created_at.date().isoformat() if a.created_at else "",
            }
            for a in recent_assignments
        ]
        recent_activities.sort(key=lambda item: item["date"], reverse=True)

        return {
            "batch": {
                "id": str(batch.id),
                "name": batch.name,
                "code": batch.code,
                "course_id": str(batch.course_id),
                "course_name": course.name if course else None,
                "academic_year_id": str(batch.academic_year_id),
                "academic_year_name": academic_year.name if academic_year else None,
                "capacity": batch.capacity,
                "start_date": batch.start_date.isoformat() if batch.start_date else None,
                "end_date": batch.end_date.isoformat() if batch.end_date else None,
                "duration_days": duration_days,
                "course_duration_months": course.duration_months if course else None,
                "is_active": batch.is_active,
                "computed_status": computed_status,
                "total_assigned_students": int(total_assigned_students),
                "created_at": batch.created_at.isoformat() if batch.created_at else None,
            },
            "assigned_faculty": assigned_faculty,
            "attendance_overview": {
                "total_lectures": int(total_lectures),
                "average_attendance_percent": avg_attendance_percent,
            },
            "students": {
                "items": students,
                "total": filtered_total,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
            },
            "recent_activities": recent_activities[:6],
        }


    def _find_batch_dependencies(self, batch_id: UUID) -> list[str]:
        """Return human-readable labels of dependent records referencing this batch."""
        found: list[str] = []
        existing_tables = {
            row[0]
            for row in self.db.execute(
                text(
                    "SELECT table_name FROM information_schema.tables "
                    "WHERE table_schema = 'public'"
                )
            ).fetchall()
        }
        for table_name, fk_col, label in self._DEPENDENCY_CHECKS:
            if table_name not in existing_tables:
                continue
            count = (
                self.db.execute(
                    text(
                        f"SELECT COUNT(1) FROM {table_name} WHERE {fk_col} = :bid"
                    ),
                    {"bid": batch_id},
                ).scalar()
                or 0
            )
            if count > 0:
                found.append(f"{count} {label}")
        return found

    def delete_batch(self, batch_id: UUID) -> dict:
        batch = self.get_batch(batch_id)

        dependencies = self._find_batch_dependencies(batch.id)
        if dependencies:
            deps_str = ", ".join(dependencies[:5])
            if len(dependencies) > 5:
                deps_str += f", and {len(dependencies) - 5} more"
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Cannot delete '{batch.name}' because it has associated academic records "
                    f"({deps_str}). Please mark it as Inactive instead to preserve history."
                ),
            )

        try:
            self.db.delete(batch)
            self.db.commit()
            invalidate_leaderboard_cache()
            return {
                "detail": f"Batch '{batch.name}' deleted successfully.",
                "id": str(batch_id),
            }
        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Cannot delete '{batch.name}' because other academic records still reference it. "
                    "Please mark it as Inactive instead."
                ),
            )
        except Exception:
            self.db.rollback()
            raise

    def get_batch_details(
        self,
        batch_id: UUID,
        search: str | None = None,
        page: int = 1,
        page_size: int = 10,
    ) -> dict:
        batch = self.get_batch(batch_id)
        course = self.db.query(Course).filter(Course.id == batch.course_id).first()
        academic_year = (
            self.db.query(AcademicYear)
            .filter(AcademicYear.id == batch.academic_year_id)
            .first()
        )

        today = date.today()
        if not batch.is_active:
            computed_status = "Inactive"
        elif batch.start_date and batch.start_date > today:
            computed_status = "Upcoming"
        elif batch.end_date and batch.end_date < today:
            computed_status = "Completed"
        else:
            computed_status = "Active"

        duration_days = (
            (batch.end_date - batch.start_date).days + 1
            if batch.start_date and batch.end_date and batch.end_date >= batch.start_date
            else None
        )

        # Assigned faculty for this batch
        faculty_rows = (
            self.db.query(Faculty, User)
            .join(
                FacultyBatchAssignment,
                FacultyBatchAssignment.faculty_id == Faculty.id,
            )
            .join(User, User.id == Faculty.user_id)
            .filter(
                FacultyBatchAssignment.batch_id == batch.id,
                FacultyBatchAssignment.is_active.is_(True),
            )
            .order_by(User.full_name.asc())
            .all()
        )
        assigned_faculty = [
            {
                "faculty_id": str(fac.id),
                "full_name": usr.full_name,
                "email": usr.email,
                "employee_code": fac.employee_code,
            }
            for fac, usr in faculty_rows
        ]

        # Attendance overview (submitted sessions strictly for this batch)
        total_lectures = (
            self.db.query(func.count(func.distinct(AttendanceSession.id)))
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
            )
            .scalar()
            or 0
        )
        eligible_records = (
            self.db.query(func.count(AttendanceRecord.id))
            .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
                AttendanceRecord.status != "ON_HOLD",
            )
            .scalar()
            or 0
        )
        absent_records = (
            self.db.query(func.count(AttendanceRecord.id))
            .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
                AttendanceRecord.status == "ABSENT",
            )
            .scalar()
            or 0
        )
        avg_attendance_percent = (
            round(((eligible_records - absent_records) / eligible_records) * 100, 1)
            if eligible_records > 0
            else 0.0
        )

        # Total students assigned to this batch (all active/on_hold/enrolled strictly for this batch)
        total_assigned_students = (
            self.db.query(func.count(func.distinct(StudentEnrollment.student_id)))
            .filter(StudentEnrollment.batch_id == batch.id)
            .scalar()
            or 0
        )

        # Paginated students strictly in this batch
        student_query = (
            self.db.query(StudentEnrollment, Student, User)
            .join(Student, Student.id == StudentEnrollment.student_id)
            .join(User, User.id == Student.user_id)
            .filter(StudentEnrollment.batch_id == batch.id)
        )
        if search and search.strip():
            term = f"%{search.strip()}%"
            student_query = student_query.filter(
                or_(
                    User.full_name.ilike(term),
                    User.email.ilike(term),
                    Student.student_code.ilike(term),
                    Student.phone.ilike(term),
                )
            )

        filtered_total = student_query.count()
        offset = (page - 1) * page_size
        student_rows = (
            student_query.order_by(User.full_name.asc())
            .offset(offset)
            .limit(page_size)
            .all()
        )
        students = [
            {
                "enrollment_id": str(enr.id),
                "student_id": str(stu.id),
                "student_code": stu.student_code,
                "full_name": usr.full_name,
                "email": usr.email,
                "phone": stu.phone,
                "course_name": course.name if course else None,
                "enrollment_date": (
                    enr.enrollment_date.isoformat() if enr.enrollment_date else None
                ),
                "enrollment_status": enr.status,
                "student_status": stu.status,
            }
            for enr, stu, usr in student_rows
        ]
        total_pages = (
            (filtered_total + page_size - 1) // page_size
            if filtered_total
            else 0
        )

        # Recent batch activities (latest submitted sessions & published assignments)
        recent_sessions = (
            self.db.query(AttendanceSession)
            .filter(
                AttendanceSession.batch_id == batch.id,
                AttendanceSession.is_submitted.is_(True),
            )
            .order_by(AttendanceSession.attendance_date.desc())
            .limit(5)
            .all()
        )
        recent_assignments = (
            self.db.query(WorkAssignment)
            .filter(
                WorkAssignment.batch_id == batch.id,
                WorkAssignment.status.in_(("PUBLISHED", "CLOSED")),
            )
            .order_by(WorkAssignment.created_at.desc())
            .limit(5)
            .all()
        )
        recent_activities = [
            {
                "type": "ATTENDANCE",
                "title": f"Attendance submitted ({s.attendance_date.isoformat()})",
                "date": s.attendance_date.isoformat(),
            }
            for s in recent_sessions
        ] + [
            {
                "type": "ASSIGNMENT",
                "title": f"Assignment: {a.title}",
                "date": a.created_at.date().isoformat() if a.created_at else "",
            }
            for a in recent_assignments
        ]
        recent_activities.sort(key=lambda item: item["date"], reverse=True)

        return {
            "batch": {
                "id": str(batch.id),
                "name": batch.name,
                "code": batch.code,
                "course_id": str(batch.course_id),
                "course_name": course.name if course else None,
                "academic_year_id": str(batch.academic_year_id),
                "academic_year_name": academic_year.name if academic_year else None,
                "capacity": batch.capacity,
                "start_date": batch.start_date.isoformat() if batch.start_date else None,
                "end_date": batch.end_date.isoformat() if batch.end_date else None,
                "duration_days": duration_days,
                "course_duration_months": course.duration_months if course else None,
                "is_active": batch.is_active,
                "computed_status": computed_status,
                "total_assigned_students": int(total_assigned_students),
                "created_at": batch.created_at.isoformat() if batch.created_at else None,
            },
            "assigned_faculty": assigned_faculty,
            "attendance_overview": {
                "total_lectures": int(total_lectures),
                "average_attendance_percent": avg_attendance_percent,
            },
            "students": {
                "items": students,
                "total": filtered_total,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
            },
            "recent_activities": recent_activities[:6],
        }
