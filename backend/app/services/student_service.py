
from datetime import date
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.models.identity import User
from app.models.organization import AcademicYear, Batch, Course
from app.models.people import (
    Student,
    Faculty,
    FacultyBatchAssignment,
    StudentEnrollment,
    ExternalFacultyStudentAccess,
)
from app.repositories.student_repository import StudentRepository
from app.schemas.students import StudentCreate, StudentUpdate
from app.schemas.student_enrollment import (
    StudentEnrollmentCreate,
    StudentEnrollmentUpdate,
)


class StudentService:

    ENROLLMENT_STATUSES = {
        "ACTIVE",
        "COMPLETED",
        "WITHDRAWN",
        "CANCELLED",
    }

    def __init__(self, db: Session):
        self.db = db
        self.repository = StudentRepository(db)

    def _grant_batch_access_to_existing_college_faculty(
        self,
        student: Student,
        batch_id: UUID,
        granted_by: UUID,
    ) -> None:
        """
        Give a newly enrolled student READ_ONLY access to College Faculty
        accounts that already have active access to another active student
        in the same batch. This reuses existing batch-level authorization
        and does not expose the student to unrelated College Faculty users.
        """
        today = date.today()

        faculty_user_ids = (
            self.db.query(ExternalFacultyStudentAccess.user_id)
            .join(
                StudentEnrollment,
                StudentEnrollment.student_id
                == ExternalFacultyStudentAccess.student_id,
            )
            .join(
                Student,
                Student.id == StudentEnrollment.student_id,
            )
            .join(
                User,
                User.id == ExternalFacultyStudentAccess.user_id,
            )
            .filter(
                StudentEnrollment.batch_id == batch_id,
                StudentEnrollment.status == "ACTIVE",
                Student.id != student.id,
                Student.status == "ACTIVE",
                User.is_active.is_(True),
                User.role.has(code=RoleCode.COLLEGE_FACULTY.value),
                ExternalFacultyStudentAccess.is_active.is_(True),
                ExternalFacultyStudentAccess.revoked_at.is_(None),
                ExternalFacultyStudentAccess.access_scope == "READ_ONLY",
                (
                    ExternalFacultyStudentAccess.valid_from.is_(None)
                    | (ExternalFacultyStudentAccess.valid_from <= today)
                ),
                (
                    ExternalFacultyStudentAccess.valid_until.is_(None)
                    | (ExternalFacultyStudentAccess.valid_until >= today)
                ),
            )
            .distinct()
            .all()
        )

        for (faculty_user_id,) in faculty_user_ids:
            existing = (
                self.db.query(ExternalFacultyStudentAccess)
                .filter(
                    ExternalFacultyStudentAccess.user_id == faculty_user_id,
                    ExternalFacultyStudentAccess.student_id == student.id,
                )
                .first()
            )

            # Never override a previously revoked or inactive access record.
            if existing is not None:
                continue

            self.db.add(
                ExternalFacultyStudentAccess(
                    user_id=faculty_user_id,
                    student_id=student.id,
                    granted_by=granted_by,
                    valid_from=today,
                    valid_until=None,
                    access_scope="READ_ONLY",
                    reason=(
                        "Automatically granted because this student was "
                        "enrolled in a batch already monitored by this "
                        "College Faculty account."
                    ),
                    is_active=True,
                    revoked_at=None,
                )
            )

    @staticmethod
    def _role(user: User) -> str:
        return user.role.code.upper()

    # ---------------------------------------------------------
    # STUDENT PROFILE MANAGEMENT
    # ---------------------------------------------------------

    def create_student(
        self,
        payload: StudentCreate,
        current_user: User,
    ) -> Student:

        role = self._role(current_user)

        if role not in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only administrators can create student profiles.",
            )

        linked_user = self.repository.get_user_by_id(payload.user_id)

        if linked_user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User account not found.",
            )

        if linked_user.role.code.upper() != RoleCode.STUDENT.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The linked user must have the STUDENT role.",
            )

        if self.repository.get_by_user_id(payload.user_id):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A student profile already exists for this user.",
            )

        if self.repository.get_by_student_code(payload.student_code):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Student code already exists.",
            )

        student = Student(
            user_id=payload.user_id,
            student_code=payload.student_code,
            roll_number=payload.roll_number,
            phone=payload.phone,
            date_of_birth=payload.date_of_birth,
            admission_date=payload.admission_date,
            status=payload.status,
            profile_photo_url=payload.profile_photo_url,
            address=payload.address,
            emergency_contact_name=payload.emergency_contact_name,
            emergency_contact_phone=payload.emergency_contact_phone,
        )

        try:
            self.repository.create(student)
            self.db.commit()
            self.db.refresh(student)
            return student

        except Exception:
            self.db.rollback()
            raise

    def _check_student_access(
        self,
        student_id: UUID,
        current_user: User,
    ) -> Student:

        role = self._role(current_user)

        student = self.repository.get_by_id(student_id)

        if student is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student profile not found.",
            )

        if role in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }:
            return student

        if role == RoleCode.STUDENT.value:

            if student.user_id != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You can access only your own student profile.",
                )

            return student

        if role == RoleCode.FACULTY.value:

            faculty = (
                self.db.query(Faculty)
                .filter(Faculty.user_id == current_user.id)
                .first()
            )

            if faculty is None or not faculty.is_active:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Active faculty profile not found.",
                )

            has_access = (
                self.db.query(StudentEnrollment.id)
                .join(
                    FacultyBatchAssignment,
                    FacultyBatchAssignment.batch_id
                    == StudentEnrollment.batch_id,
                )
                .filter(
                    StudentEnrollment.student_id == student_id,
                    StudentEnrollment.status == "ACTIVE",
                    FacultyBatchAssignment.faculty_id == faculty.id,
                    FacultyBatchAssignment.is_active.is_(True),
                )
                .first()
            )

            if has_access:
                return student

        elif role == RoleCode.COLLEGE_FACULTY.value:

            today = date.today()

            access = (
                self.db.query(ExternalFacultyStudentAccess.id)
                .filter(
                    ExternalFacultyStudentAccess.user_id
                    == current_user.id,
                    ExternalFacultyStudentAccess.student_id
                    == student_id,
                    ExternalFacultyStudentAccess.is_active.is_(True),
                    ExternalFacultyStudentAccess.revoked_at.is_(None),
                    ExternalFacultyStudentAccess.access_scope == "READ_ONLY",
                    (
                        ExternalFacultyStudentAccess.valid_from.is_(None)
                        | (
                            ExternalFacultyStudentAccess.valid_from
                            <= today
                        )
                    ),
                    (
                        ExternalFacultyStudentAccess.valid_until.is_(None)
                        | (
                            ExternalFacultyStudentAccess.valid_until
                            >= today
                        )
                    ),
                )
                .first()
            )

            if access:
                return student

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this student profile.",
        )

    def get_student(
        self,
        student_id: UUID,
        current_user: User,
    ) -> Student:
        return self._check_student_access(student_id, current_user)

    def get_my_profile(self, current_user: User) -> Student:

        if self._role(current_user) != RoleCode.STUDENT.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This endpoint is available to students only.",
            )

        student = self.repository.get_by_user_id(current_user.id)

        if student is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Your student profile has not been created yet.",
            )

        return student

    def list_students_for_college_faculty(
        self,
        current_user: User,
        offset: int = 0,
        limit: int = 50,
        search: str | None = None,
    ) -> tuple[list[Student], int]:
        """
        Return only students explicitly granted to this College Faculty user.

        Access is restricted by active, non-revoked READ_ONLY access records
        and their validity dates in the repository query.
        """

        if self._role(current_user) != RoleCode.COLLEGE_FACULTY.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This endpoint is available to College Faculty only.",
            )

        return self.repository.list_students_for_college_faculty(
            faculty_user_id=current_user.id,
            offset=offset,
            limit=limit,
            search=search,
        )

    def update_student(
        self,
        student_id: UUID,
        payload: StudentUpdate,
        current_user: User,
    ) -> Student:

        role = self._role(current_user)

        if role not in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only administrators can update student profiles.",
            )

        student = self.repository.get_by_id(student_id)

        if student is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student profile not found.",
            )

        updates = payload.model_dump(exclude_unset=True)

        for field, value in updates.items():
            setattr(student, field, value)

        try:
            self.db.commit()
            self.db.refresh(student)
            return student

        except Exception:
            self.db.rollback()
            raise

    # ---------------------------------------------------------
    # STUDENT ENROLLMENT MANAGEMENT
    # ---------------------------------------------------------

    def _check_enrollment_admin(
        self,
        current_user: User,
    ) -> None:

        role = self._role(current_user)

        if role not in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only administrators can manage student enrollments.",
            )

    def list_enrollments(
        self,
        current_user: User,
        offset: int = 0,
        limit: int = 50,
        student_id: UUID | None = None,
        batch_id: UUID | None = None,
        academic_year_id: UUID | None = None,
        enrollment_status: str | None = None,
    ):

        self._check_enrollment_admin(current_user)

        enrollments, total = self.repository.list_enrollments(
            offset=offset,
            limit=limit,
            student_id=student_id,
            batch_id=batch_id,
            academic_year_id=academic_year_id,
            enrollment_status=enrollment_status,
        )

        return enrollments, total

    def create_enrollment(
        self,
        payload: StudentEnrollmentCreate,
        current_user: User,
    ) -> StudentEnrollment:

        self._check_enrollment_admin(current_user)

        # Validate student
        student = self.repository.get_by_id(payload.student_id)

        if student is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student profile not found.",
            )

        if student.status.upper() != "ACTIVE":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot enroll an inactive student.",
            )

        # Validate academic year
        academic_year = (
            self.db.query(AcademicYear)
            .filter(
                AcademicYear.id == payload.academic_year_id
            )
            .first()
        )

        if academic_year is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Academic year not found.",
            )

        # Validate batch
        batch = (
            self.db.query(Batch)
            .filter(Batch.id == payload.batch_id)
            .first()
        )

        if batch is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Batch not found.",
            )

        if not batch.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot enroll students in an inactive batch.",
            )

        # Ensure batch belongs to selected academic year
        if batch.academic_year_id != payload.academic_year_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected batch does not belong to the selected academic year.",
            )

        # Validate course
        course = (
            self.db.query(Course)
            .filter(Course.id == batch.course_id)
            .first()
        )

        if course is None or not course.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The batch course is unavailable or inactive.",
            )

        # Validate enrollment status
        enrollment_status = payload.status.upper()

        if enrollment_status not in self.ENROLLMENT_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid enrollment status.",
            )

        # Validate enrollment date against academic year
        if not (
            academic_year.start_date
            <= payload.enrollment_date
            <= academic_year.end_date
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Enrollment date must be within the selected academic year.",
            )

        # Validate date range
        if (
            payload.start_date is not None
            and payload.end_date is not None
            and payload.end_date < payload.start_date
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="End date cannot be earlier than start date.",
            )

        # Prevent duplicate enrollment
        duplicate = (
            self.db.query(StudentEnrollment)
            .filter(
                StudentEnrollment.student_id == payload.student_id,
                StudentEnrollment.academic_year_id
                == payload.academic_year_id,
                StudentEnrollment.batch_id == payload.batch_id,
            )
            .first()
        )

        if duplicate:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Student is already enrolled in this batch for this academic year.",
            )

        # Check batch capacity for active enrollment
        if (
            enrollment_status == "ACTIVE"
            and batch.capacity is not None
        ):

            active_count = (
                self.db.query(func.count(StudentEnrollment.id))
                .filter(
                    StudentEnrollment.batch_id == batch.id,
                    StudentEnrollment.status == "ACTIVE",
                )
                .scalar()
                or 0
            )

            if active_count >= batch.capacity:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Batch capacity has been reached.",
                )

        enrollment = StudentEnrollment(
            student_id=payload.student_id,
            academic_year_id=payload.academic_year_id,
            batch_id=payload.batch_id,
            enrollment_date=payload.enrollment_date,
            start_date=payload.start_date,
            end_date=payload.end_date,
            status=enrollment_status,
            remarks=payload.remarks,
        )

        try:
            self.repository.create_enrollment(enrollment)

            if enrollment_status == "ACTIVE":
                self._grant_batch_access_to_existing_college_faculty(
                    student=student,
                    batch_id=batch.id,
                    granted_by=current_user.id,
                )

            self.db.commit()
            self.db.refresh(enrollment)

            return enrollment

        except IntegrityError:
            self.db.rollback()

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This student enrollment already exists.",
            )

        except Exception:
            self.db.rollback()
            raise

    def update_enrollment(
        self,
        enrollment_id: UUID,
        payload: StudentEnrollmentUpdate,
        current_user: User,
    ) -> StudentEnrollment:

        self._check_enrollment_admin(current_user)

        enrollment = self.repository.get_enrollment_by_id(
            enrollment_id
        )

        if enrollment is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student enrollment not found.",
            )

        updates = payload.model_dump(exclude_unset=True)

        # Validate status
        new_status = updates.get("status", enrollment.status)

        if new_status is not None:

            new_status = new_status.upper()

            if new_status not in self.ENROLLMENT_STATUSES:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid enrollment status.",
                )

            updates["status"] = new_status

        # Validate combined date range
        start_date = updates.get(
            "start_date",
            enrollment.start_date,
        )

        end_date = updates.get(
            "end_date",
            enrollment.end_date,
        )

        if (
            start_date is not None
            and end_date is not None
            and end_date < start_date
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="End date cannot be earlier than start date.",
            )

        # Check capacity when activating an enrollment
        if new_status == "ACTIVE":

            batch = (
                self.db.query(Batch)
                .filter(Batch.id == enrollment.batch_id)
                .first()
            )

            if batch is None or not batch.is_active:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot activate enrollment for an inactive or missing batch.",
                )

            if batch.capacity is not None:

                active_count = (
                    self.db.query(func.count(StudentEnrollment.id))
                    .filter(
                        StudentEnrollment.batch_id == batch.id,
                        StudentEnrollment.status == "ACTIVE",
                        StudentEnrollment.id != enrollment.id,
                    )
                    .scalar()
                    or 0
                )

                if active_count >= batch.capacity:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Batch capacity has been reached.",
                    )

        # Apply updates
        for field, value in updates.items():
            setattr(enrollment, field, value)

        try:
            self.repository.update_enrollment(enrollment)
            self.db.commit()
            self.db.refresh(enrollment)

            return enrollment

        except Exception:
            self.db.rollback()
            raise
