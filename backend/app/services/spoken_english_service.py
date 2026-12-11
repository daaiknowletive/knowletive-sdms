
from datetime import date, datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.organization import Batch
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)
from app.models.spoken_english import (
    SpokenEnglishLesson,
    SpokenEnglishMaterial,
    SpokenEnglishVocabulary,
    SpokenEnglishAssignment,
    SpokenEnglishSubmission,
    SpokenEnglishEvaluation,
)
from app.repositories.spoken_english_repository import (
    SpokenEnglishRepository,
)
from app.services.student_notification_service import StudentNotificationService


class SpokenEnglishService:

    def __init__(self, db: Session):
        self.db = db
        self.repository = SpokenEnglishRepository(db)

    # =====================================================
    # COMMON HELPERS AND AUTHORIZATION
    # =====================================================

    @staticmethod
    def _role(current_user) -> str:
        return (
            current_user.role.code.upper()
            if current_user.role
            else ""
        )

    @staticmethod
    def _require_manager(current_user):
        if SpokenEnglishService._role(current_user) not in {
            "ADMIN", "FACULTY"
        }:
            raise PermissionError(
                "Only administrators and faculty can manage Spoken English."
            )

    def _get_faculty(self, current_user) -> Faculty:
        faculty = self.db.scalar(
            select(Faculty).where(
                Faculty.user_id == current_user.id,
                Faculty.is_active.is_(True),
            )
        )
        if not faculty:
            raise PermissionError("Active faculty profile not found.")
        return faculty

    def _get_student(self, current_user) -> Student:
        student = self.db.scalar(
            select(Student).where(
                Student.user_id == current_user.id
            )
        )
        if not student or student.status.upper() != "ACTIVE":
            raise PermissionError("Active student profile not found.")
        return student

    def _get_batch(self, batch_id: UUID) -> Batch:
        batch = self.db.get(Batch, batch_id)
        if not batch:
            raise ValueError("Batch not found.")
        if not batch.is_active:
            raise ValueError("Selected batch is inactive.")
        return batch

    def _check_batch_access(
        self,
        batch_id: UUID,
        reference_date: date,
        current_user,
    ):
        role = self._role(current_user)

        if role == "ADMIN":
            return

        if role != "FACULTY":
            raise PermissionError(
                "You are not authorized to access this batch."
            )

        faculty = self._get_faculty(current_user)

        assignment = self.db.scalar(
            select(FacultyBatchAssignment.id).where(
                FacultyBatchAssignment.faculty_id == faculty.id,
                FacultyBatchAssignment.batch_id == batch_id,
                FacultyBatchAssignment.is_active.is_(True),
                or_(
                    FacultyBatchAssignment.assigned_from.is_(None),
                    FacultyBatchAssignment.assigned_from <= reference_date,
                ),
                or_(
                    FacultyBatchAssignment.assigned_until.is_(None),
                    FacultyBatchAssignment.assigned_until >= reference_date,
                ),
            )
        )

        if not assignment:
            raise PermissionError(
                "You are not assigned to this batch for the selected period."
            )

    def _validate_student_enrollment(
        self,
        student_id: UUID,
        batch: Batch,
    ) -> Student:
        student = self.db.get(Student, student_id)

        if not student or student.status.upper() != "ACTIVE":
            raise ValueError("Active student not found.")

        today = date.today()

        enrollment = self.db.scalar(
            select(StudentEnrollment).where(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.batch_id == batch.id,
                StudentEnrollment.academic_year_id == batch.academic_year_id,
                StudentEnrollment.status == "ACTIVE",
                or_(
                    StudentEnrollment.start_date.is_(None),
                    StudentEnrollment.start_date <= today,
                ),
                or_(
                    StudentEnrollment.end_date.is_(None),
                    StudentEnrollment.end_date >= today,
                ),
            )
        )

        if not enrollment:
            raise PermissionError(
                "Student is not actively enrolled in this batch."
            )

        return student

    @staticmethod
    def _validate_pagination(page: int, page_size: int):
        if page < 1 or page_size < 1 or page_size > 100:
            raise ValueError("Invalid pagination values.")

    @staticmethod
    def _now():
        return datetime.now(timezone.utc)

    @staticmethod
    def _normalize_datetime(value):
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)

    @staticmethod
    def _clean_title(data: dict):
        if "title" in data:
            title = (data["title"] or "").strip()
            if not title:
                raise ValueError("Title is required.")
            data["title"] = title

    def _notify_lesson_students(
        self,
        lesson: SpokenEnglishLesson,
        *,
        notification_type: str,
        title: str,
        message: str,
        reference_id: UUID,
        reference_type: str,
        exclude_user_id: UUID | None = None,
    ):
        if lesson.batch_id:
            StudentNotificationService.notify_students_for_batches(
                self.db,
                [lesson.batch_id],
                module_slug="spoken-english",
                notification_type=notification_type,
                title=title,
                message=message,
                reference_id=reference_id,
                reference_type=reference_type,
                exclude_user_id=exclude_user_id,
            )
        else:
            StudentNotificationService.notify_all_active_students(
                self.db,
                module_slug="spoken-english",
                notification_type=notification_type,
                title=title,
                message=message,
                reference_id=reference_id,
                reference_type=reference_type,
                exclude_user_id=exclude_user_id,
            )

    # =====================================================
    # LESSONS
    # =====================================================

    def create_lesson(self, data: dict, current_user):
        self._require_manager(current_user)
        data = dict(data)
        self._clean_title(data)

        batch_id = data.get("batch_id")
        if batch_id:
            self._get_batch(batch_id)
            self._check_batch_access(
                batch_id, date.today(), current_user
            )

        status = str(data.get("status", "DRAFT")).upper()
        if status not in {"DRAFT", "PUBLISHED", "ARCHIVED"}:
            raise ValueError("Invalid lesson status.")

        data["status"] = status
        data["created_by"] = current_user.id
        data["published_at"] = (
            self._now() if status == "PUBLISHED" else None
        )

        try:
            lesson = self.repository.create_lesson(data)
            if lesson.status == "PUBLISHED":
                self._notify_lesson_students(
                    lesson,
                    notification_type="LESSON",
                    title=f"New Spoken English Lesson: {lesson.title}",
                    message=lesson.description or f"{lesson.title} is now available.",
                    reference_id=lesson.id,
                    reference_type="SPOKEN_ENGLISH_LESSON",
                    exclude_user_id=current_user.id,
                )
            self.db.commit()
            return self.repository.get_lesson_by_id(lesson.id)
        except IntegrityError:
            self.db.rollback()
            raise ValueError("Unable to create lesson.")
        except Exception:
            self.db.rollback()
            raise

    def update_lesson(
        self,
        lesson_id: UUID,
        data: dict,
        current_user,
    ):
        self._require_manager(current_user)
        lesson = self.repository.get_lesson_by_id(lesson_id)

        if not lesson:
            raise ValueError("Lesson not found.")

        if lesson.batch_id:
            self._check_batch_access(
                lesson.batch_id,
                lesson.created_at.date(),
                current_user,
            )

        if lesson.status == "ARCHIVED":
            raise ValueError("Archived lessons cannot be modified.")

        data = dict(data)
        allowed = {
            "title", "description", "content",
            "lesson_type", "difficulty",
        }
        data = {k: v for k, v in data.items() if k in allowed}
        self._clean_title(data)

        try:
            self.repository.update_lesson(lesson, data)
            self.db.commit()
            return self.repository.get_lesson_by_id(lesson.id)
        except Exception:
            self.db.rollback()
            raise

    def change_lesson_status(
        self,
        lesson_id: UUID,
        new_status: str,
        current_user,
    ):
        self._require_manager(current_user)
        lesson = self.repository.get_lesson_by_id(lesson_id)

        if not lesson:
            raise ValueError("Lesson not found.")

        if lesson.batch_id:
            self._check_batch_access(
                lesson.batch_id,
                lesson.created_at.date(),
                current_user,
            )

        new_status = str(new_status).upper()
        transitions = {
            "DRAFT": {"PUBLISHED", "ARCHIVED"},
            "PUBLISHED": {"ARCHIVED"},
            "ARCHIVED": set(),
        }

        if new_status not in transitions.get(lesson.status, set()):
            raise ValueError(
                f"Cannot change lesson status from {lesson.status} to {new_status}."
            )

        lesson.status = new_status
        if new_status == "PUBLISHED":
            lesson.published_at = self._now()
            self._notify_lesson_students(
                lesson,
                notification_type="LESSON",
                title=f"New Spoken English Lesson: {lesson.title}",
                message=lesson.description or f"{lesson.title} has been published.",
                reference_id=lesson.id,
                reference_type="SPOKEN_ENGLISH_LESSON",
                exclude_user_id=current_user.id,
            )

        try:
            self.db.commit()
            return self.repository.get_lesson_by_id(lesson.id)
        except Exception:
            self.db.rollback()
            raise

    def get_lesson(self, lesson_id: UUID, current_user):
        lesson = self.repository.get_lesson_by_id(lesson_id)
        if not lesson:
            raise ValueError("Lesson not found.")

        role = self._role(current_user)

        if role == "STUDENT":
            student = self._get_student(current_user)

            if lesson.status != "PUBLISHED":
                raise PermissionError("This lesson is not available.")

            if lesson.batch_id:
                batch = self._get_batch(lesson.batch_id)
                self._validate_student_enrollment(student.id, batch)

            return lesson

        if role == "SUPER_ADMIN":
            return lesson

        if role in {"ADMIN", "FACULTY"}:
            if lesson.batch_id:
                self._check_batch_access(
                    lesson.batch_id,
                    lesson.created_at.date(),
                    current_user,
                )
            return lesson

        raise PermissionError("You are not authorized to view this lesson.")

    def list_lessons(
        self,
        current_user,
        batch_id: UUID | None = None,
        status: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ):
        self._validate_pagination(page, page_size)
        role = self._role(current_user)

        if role not in {"ADMIN", "SUPER_ADMIN", "FACULTY", "STUDENT"}:
            raise PermissionError("You cannot view lessons.")

        if status:
            status = str(status).upper()
            if status not in {"DRAFT", "PUBLISHED", "ARCHIVED"}:
                raise ValueError("Invalid lesson status.")

        if role == "STUDENT":
            student = self._get_student(current_user)
            today = date.today()

            enrollments = self.db.scalars(
                select(StudentEnrollment).where(
                    StudentEnrollment.student_id == student.id,
                    StudentEnrollment.status == "ACTIVE",
                    or_(
                        StudentEnrollment.start_date.is_(None),
                        StudentEnrollment.start_date <= today,
                    ),
                    or_(
                        StudentEnrollment.end_date.is_(None),
                        StudentEnrollment.end_date >= today,
                    ),
                )
            ).all()

            batch_ids = list({e.batch_id for e in enrollments})

            if batch_id and batch_id not in batch_ids:
                raise PermissionError("You are not enrolled in this batch.")

            if batch_id:
                batch_ids = [batch_id]

            if not batch_ids:
                return {
                    "items": [],
                    "pagination": {
                        "page": page,
                        "page_size": page_size,
                        "total": 0,
                        "total_pages": 0,
                    },
                }

            # Fetch published global lessons and lessons for enrolled batches in one query.
            skip = (page - 1) * page_size

            items = self.repository.get_lessons(
                batch_ids=batch_ids,
                include_global=True,
                status="PUBLISHED",
                skip=skip,
                limit=page_size,
            )
            total = self.repository.count_lessons(
                batch_ids=batch_ids,
                include_global=True,
                status="PUBLISHED",
            )

            return {
                "items": items,
                "pagination": {
                    "page": page,
                    "page_size": page_size,
                    "total": total,
                    "total_pages": (total + page_size - 1) // page_size,
                },
            }

        if role in {"ADMIN", "FACULTY"} and batch_id:
            self._check_batch_access(batch_id, date.today(), current_user)

        skip = (page - 1) * page_size
        items = self.repository.get_lessons(
            batch_id=batch_id,
            status=status,
            skip=skip,
            limit=page_size,
        )
        total = self.repository.count_lessons(
            batch_id=batch_id,
            status=status,
        )

        return {
            "items": items,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (total + page_size - 1) // page_size,
            },
        }

    # =====================================================
    # LESSON MATERIALS
    # =====================================================

    def add_material(
        self,
        lesson_id: UUID,
        data: dict,
        current_user,
    ):
        self._require_manager(current_user)
        lesson = self.repository.get_lesson_by_id(lesson_id)

        if not lesson:
            raise ValueError("Lesson not found.")

        if lesson.status == "ARCHIVED":
            raise ValueError("Cannot add materials to archived lessons.")

        if lesson.batch_id:
            self._check_batch_access(
                lesson.batch_id,
                lesson.created_at.date(),
                current_user,
            )

        data = dict(data)
        data["lesson_id"] = lesson.id
        data["uploaded_by"] = current_user.id

        try:
            material = self.repository.create_material(data)
            if lesson.status == "PUBLISHED":
                self._notify_lesson_students(
                    lesson,
                    notification_type="UPLOAD",
                    title=f"New Spoken English Material: {material.title}",
                    message=f"Added to lesson: {lesson.title}",
                    reference_id=material.id,
                    reference_type="SPOKEN_ENGLISH_MATERIAL",
                    exclude_user_id=current_user.id,
                )
            self.db.commit()
            return material
        except IntegrityError:
            self.db.rollback()
            raise ValueError("Unable to save lesson material.")
        except Exception:
            self.db.rollback()
            raise

    def list_materials(self, lesson_id: UUID, current_user):
        lesson = self.get_lesson(lesson_id, current_user)
        return self.repository.get_lesson_materials(lesson.id)

    def delete_material(self, material_id: UUID, current_user):
        self._require_manager(current_user)
        material = self.repository.get_material_by_id(material_id)

        if not material:
            raise ValueError("Material not found.")

        lesson = material.lesson
        if lesson.batch_id:
            self._check_batch_access(
                lesson.batch_id,
                lesson.created_at.date(),
                current_user,
            )

        try:
            self.repository.delete_material(material)
            self.db.commit()
            return {"message": "Material deleted successfully."}
        except Exception:
            self.db.rollback()
            raise

    # =====================================================
    # VOCABULARY
    # =====================================================

    def create_vocabulary(self, data: dict, current_user):
        self._require_manager(current_user)
        data = dict(data)

        word = (data.get("word") or "").strip()
        meaning = (data.get("meaning") or "").strip()

        if not word or not meaning:
            raise ValueError("Word and meaning are required.")

        data["word"] = word
        data["meaning"] = meaning
        data["created_by"] = current_user.id

        try:
            item = self.repository.create_vocabulary(data)
            self.db.commit()
            return self.repository.get_vocabulary_by_id(item.id)
        except IntegrityError:
            self.db.rollback()
            raise ValueError("Unable to create vocabulary entry.")
        except Exception:
            self.db.rollback()
            raise

    def update_vocabulary(
        self,
        vocabulary_id: UUID,
        data: dict,
        current_user,
    ):
        self._require_manager(current_user)
        item = self.repository.get_vocabulary_by_id(vocabulary_id)

        if not item:
            raise ValueError("Vocabulary entry not found.")

        data = dict(data)
        allowed = {
            "word", "meaning", "pronunciation",
            "example_sentence", "synonyms",
            "difficulty", "is_word_of_the_day", "is_active",
        }
        data = {k: v for k, v in data.items() if k in allowed}

        if "word" in data:
            data["word"] = (data["word"] or "").strip()
            if not data["word"]:
                raise ValueError("Word cannot be empty.")

        if "meaning" in data:
            data["meaning"] = (data["meaning"] or "").strip()
            if not data["meaning"]:
                raise ValueError("Meaning cannot be empty.")

        try:
            self.repository.update_vocabulary(item, data)
            self.db.commit()
            return self.repository.get_vocabulary_by_id(item.id)
        except Exception:
            self.db.rollback()
            raise

    def list_vocabulary(
        self,
        current_user,
        difficulty: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ):
        self._validate_pagination(page, page_size)

        role = self._role(current_user)
        if role not in {"ADMIN", "SUPER_ADMIN", "FACULTY", "STUDENT"}:
            raise PermissionError("You cannot view vocabulary.")

        if role == "STUDENT":
            self._get_student(current_user)

        if difficulty:
            difficulty = str(difficulty).upper()
            if difficulty not in {"BEGINNER", "INTERMEDIATE", "ADVANCED"}:
                raise ValueError("Invalid difficulty.")

        skip = (page - 1) * page_size
        items = self.repository.get_vocabulary(
            difficulty=difficulty,
            is_active=True if role == "STUDENT" else None,
            skip=skip,
            limit=page_size,
        )
        total = self.repository.count_vocabulary(
            difficulty=difficulty,
            is_active=True if role == "STUDENT" else None,
        )

        return {
            "items": items,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (total + page_size - 1) // page_size,
            },
        }

    # =====================================================
    # PRACTICE ASSIGNMENTS
    # =====================================================

    @staticmethod
    def _validate_assignment_status(value):
        value = str(value).upper()
        if value not in {"DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"}:
            raise ValueError("Invalid assignment status.")
        return value

    def create_assignment(self, data: dict, current_user):
        self._require_manager(current_user)
        data = dict(data)

        batch_id = data.get("batch_id")
        if not batch_id:
            raise ValueError("Batch is required.")

        self._get_batch(batch_id)
        self._check_batch_access(batch_id, date.today(), current_user)

        self._clean_title(data)

        if "max_marks" in data:
            marks = Decimal(str(data["max_marks"]))
            if marks <= 0:
                raise ValueError("Maximum marks must be greater than zero.")
            data["max_marks"] = marks.quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )

        status = self._validate_assignment_status(
            data.get("status", "DRAFT")
        )
        data["status"] = status
        data["created_by"] = current_user.id
        data["published_at"] = (
            self._now() if status == "PUBLISHED" else None
        )

        lesson_id = data.get("lesson_id")
        if lesson_id:
            lesson = self.repository.get_lesson_by_id(lesson_id)
            if not lesson:
                raise ValueError("Linked lesson not found.")
            if lesson.batch_id not in {None, batch_id}:
                raise ValueError("Lesson belongs to a different batch.")

        try:
            assignment = self.repository.create_assignment(data)
            if assignment.status == "PUBLISHED":
                StudentNotificationService.notify_students_for_batches(
                    self.db,
                    [assignment.batch_id],
                    module_slug="spoken-english",
                    notification_type="ASSIGNMENT",
                    title=f"New Speaking Assignment: {assignment.title}",
                    message=assignment.description or "New speaking practice task assigned.",
                    reference_id=assignment.id,
                    reference_type="SPOKEN_ENGLISH_ASSIGNMENT",
                    exclude_user_id=current_user.id,
                )
            self.db.commit()
            return self.repository.get_assignment_by_id(assignment.id)
        except IntegrityError:
            self.db.rollback()
            raise ValueError("Unable to create practice assignment.")
        except Exception:
            self.db.rollback()
            raise

    def update_assignment(
        self,
        assignment_id: UUID,
        data: dict,
        current_user,
    ):
        self._require_manager(current_user)
        assignment = self.repository.get_assignment_by_id(assignment_id)

        if not assignment:
            raise ValueError("Assignment not found.")

        self._check_batch_access(
            assignment.batch_id,
            assignment.created_at.date(),
            current_user,
        )

        if assignment.status in {"CLOSED", "ARCHIVED"}:
            raise ValueError("Closed or archived assignments cannot be modified.")

        data = dict(data)
        allowed = {
            "lesson_id", "title", "description", "instructions",
            "assignment_type", "due_at", "max_marks",
            "allow_resubmissions",
        }
        data = {k: v for k, v in data.items() if k in allowed}
        self._clean_title(data)

        if "max_marks" in data:
            maximum = Decimal(str(data["max_marks"]))
            if maximum <= 0:
                raise ValueError("Maximum marks must be greater than zero.")

            highest = self.db.scalar(
                select(SpokenEnglishSubmission.marks_obtained)
                .join(
                    SpokenEnglishAssignment,
                    SpokenEnglishSubmission.assignment_id
                    == SpokenEnglishAssignment.id,
                )
                .where(
                    SpokenEnglishAssignment.id == assignment.id,
                    SpokenEnglishSubmission.marks_obtained.is_not(None),
                )
                .order_by(SpokenEnglishSubmission.marks_obtained.desc())
                .limit(1)
            )

            if highest is not None and highest > maximum:
                raise ValueError(
                    "Maximum marks cannot be lower than marks already awarded."
                )

            data["max_marks"] = maximum.quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )

        try:
            self.repository.update_assignment(assignment, data)
            self.db.commit()
            return self.repository.get_assignment_by_id(assignment.id)
        except Exception:
            self.db.rollback()
            raise

    def change_assignment_status(
        self,
        assignment_id: UUID,
        new_status: str,
        current_user,
    ):
        self._require_manager(current_user)
        assignment = self.repository.get_assignment_by_id(assignment_id)

        if not assignment:
            raise ValueError("Assignment not found.")

        self._check_batch_access(
            assignment.batch_id,
            assignment.created_at.date(),
            current_user,
        )

        new_status = self._validate_assignment_status(new_status)
        transitions = {
            "DRAFT": {"PUBLISHED", "ARCHIVED"},
            "PUBLISHED": {"CLOSED", "ARCHIVED"},
            "CLOSED": {"ARCHIVED"},
            "ARCHIVED": set(),
        }

        if new_status not in transitions[assignment.status]:
            raise ValueError(
                f"Cannot change assignment status from {assignment.status} to {new_status}."
            )

        assignment.status = new_status
        if new_status == "PUBLISHED":
            assignment.published_at = self._now()
            StudentNotificationService.notify_students_for_batches(
                self.db,
                [assignment.batch_id],
                module_slug="spoken-english",
                notification_type="ASSIGNMENT",
                title=f"New Speaking Assignment: {assignment.title}",
                message=assignment.description or "New speaking practice task published.",
                reference_id=assignment.id,
                reference_type="SPOKEN_ENGLISH_ASSIGNMENT",
                exclude_user_id=current_user.id,
            )

        try:
            self.db.commit()
            return self.repository.get_assignment_by_id(assignment.id)
        except Exception:
            self.db.rollback()
            raise

    def get_assignment(self, assignment_id: UUID, current_user):
        assignment = self.repository.get_assignment_by_id(assignment_id)
        if not assignment:
            raise ValueError("Assignment not found.")

        role = self._role(current_user)

        if role == "STUDENT":
            student = self._get_student(current_user)
            batch = self._get_batch(assignment.batch_id)
            self._validate_student_enrollment(student.id, batch)

            if assignment.status != "PUBLISHED":
                raise PermissionError("This assignment is not available.")

            return assignment

        if role == "SUPER_ADMIN":
            return assignment

        if role in {"ADMIN", "FACULTY"}:
            self._check_batch_access(
                assignment.batch_id,
                assignment.created_at.date(),
                current_user,
            )
            return assignment

        raise PermissionError("You cannot view this assignment.")

    def list_assignments(
        self,
        current_user,
        batch_id: UUID | None = None,
        status: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ):
        self._validate_pagination(page, page_size)
        role = self._role(current_user)

        if role not in {"ADMIN", "SUPER_ADMIN", "FACULTY", "STUDENT"}:
            raise PermissionError("You cannot view assignments.")

        if status:
            status = self._validate_assignment_status(status)

        if role == "STUDENT":
            student = self._get_student(current_user)
            today = date.today()

            enrollments = self.db.scalars(
                select(StudentEnrollment).where(
                    StudentEnrollment.student_id == student.id,
                    StudentEnrollment.status == "ACTIVE",
                    or_(
                        StudentEnrollment.start_date.is_(None),
                        StudentEnrollment.start_date <= today,
                    ),
                    or_(
                        StudentEnrollment.end_date.is_(None),
                        StudentEnrollment.end_date >= today,
                    ),
                )
            ).all()

            batch_ids = list({e.batch_id for e in enrollments})

            if batch_id and batch_id not in batch_ids:
                raise PermissionError("You are not enrolled in this batch.")

            if batch_id:
                batch_ids = [batch_id]

            if not batch_ids:
                return {
                    "items": [],
                    "pagination": {
                        "page": page,
                        "page_size": page_size,
                        "total": 0,
                        "total_pages": 0,
                    },
                }

            skip = (page - 1) * page_size

            items = self.repository.get_assignments(
                batch_ids=batch_ids,
                status="PUBLISHED",
                skip=skip,
                limit=page_size,
            )
            total = self.repository.count_assignments(
                batch_ids=batch_ids,
                status="PUBLISHED",
            )

            return {
                "items": items,
                "pagination": {
                    "page": page,
                    "page_size": page_size,
                    "total": total,
                    "total_pages": (total + page_size - 1) // page_size,
                },
            }

        if role in {"ADMIN", "FACULTY"} and batch_id:
            self._check_batch_access(batch_id, date.today(), current_user)

        skip = (page - 1) * page_size
        items = self.repository.get_assignments(
            batch_id=batch_id,
            status=status,
            skip=skip,
            limit=page_size,
        )
        total = self.repository.count_assignments(
            batch_id=batch_id,
            status=status,
        )

        return {
            "items": items,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (total + page_size - 1) // page_size,
            },
        }

    # =====================================================
    # STUDENT SUBMISSIONS
    # =====================================================

    def submit_assignment(
        self,
        assignment_id: UUID,
        data: dict,
        current_user,
    ):
        if self._role(current_user) != "STUDENT":
            raise PermissionError("Only students can submit practice work.")

        student = self._get_student(current_user)

        # Lock assignment while calculating attempt number.
        assignment = self.repository.get_assignment_for_update(assignment_id)

        if not assignment:
            raise ValueError("Assignment not found.")

        if assignment.status != "PUBLISHED":
            raise ValueError("Only published assignments accept submissions.")

        batch = self._get_batch(assignment.batch_id)
        self._validate_student_enrollment(student.id, batch)

        if assignment.due_at:
            due_at = self._normalize_datetime(assignment.due_at)
            if self._now() > due_at:
                raise ValueError("The submission deadline has passed.")

        data = dict(data)
        submission_text = (data.get("submission_text") or "").strip()

        file_values = {
            "original_filename": data.get("original_filename"),
            "stored_filename": data.get("stored_filename"),
            "storage_path": data.get("storage_path"),
            "content_type": data.get("content_type"),
            "file_size": data.get("file_size"),
        }

        has_file = bool(
            file_values["stored_filename"] and file_values["storage_path"]
        )

        if not submission_text and not has_file:
            raise ValueError("Provide submission text or an uploaded file.")

        if file_values["file_size"] is not None:
            if int(file_values["file_size"]) <= 0:
                raise ValueError("Invalid uploaded file size.")

        latest = self.repository.get_latest_submission(
            assignment.id, student.id
        )

        if latest and not assignment.allow_resubmissions:
            raise ValueError("Resubmissions are not allowed.")

        try:
            attempt_number = (
                self.repository.get_attempt_count(
                    assignment.id, student.id
                ) + 1
            )

            submission_data = {
                "assignment_id": assignment.id,
                "student_id": student.id,
                "attempt_number": attempt_number,
                "submission_text": submission_text or None,
                "submitted_at": self._now(),
                "status": "SUBMITTED",
                "marks_obtained": None,
                "feedback": None,
                "evaluated_by": None,
                "evaluated_at": None,
                **file_values,
            }

            submission = self.repository.create_submission(submission_data)
            self.db.commit()

            return self.repository.get_submission_by_id(submission.id)

        except IntegrityError:
            self.db.rollback()
            raise ValueError("Unable to submit practice work. Please try again.")
        except Exception:
            self.db.rollback()
            raise

    def get_submission(self, submission_id: UUID, current_user):
        submission = self.repository.get_submission_by_id(submission_id)

        if not submission:
            raise ValueError("Submission not found.")

        role = self._role(current_user)

        if role == "STUDENT":
            student = self._get_student(current_user)
            if submission.student_id != student.id:
                raise PermissionError("You can only view your own submissions.")
            return submission

        if role == "SUPER_ADMIN":
            return submission

        if role in {"ADMIN", "FACULTY"}:
            self._check_batch_access(
                submission.assignment.batch_id,
                submission.assignment.created_at.date(),
                current_user,
            )
            return submission

        raise PermissionError("You cannot view this submission.")

    def get_my_submissions(
        self,
        current_user,
        assignment_id: UUID | None = None,
        page: int = 1,
        page_size: int = 20,
    ):
        if self._role(current_user) != "STUDENT":
            raise PermissionError("Only students can view their submissions.")

        self._validate_pagination(page, page_size)
        student = self._get_student(current_user)

        if assignment_id:
            assignment = self.repository.get_assignment_by_id(assignment_id)
            if not assignment:
                raise ValueError("Assignment not found.")
            batch = self._get_batch(assignment.batch_id)
            self._validate_student_enrollment(student.id, batch)

        return self.repository.get_student_submissions(
            student_id=student.id,
            assignment_id=assignment_id,
            skip=(page - 1) * page_size,
            limit=page_size,
        )

    def list_submissions(
        self,
        current_user,
        assignment_id: UUID | None = None,
        batch_id: UUID | None = None,
        student_id: UUID | None = None,
        status: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ):
        self._validate_pagination(page, page_size)
        role = self._role(current_user)

        if role not in {"ADMIN", "SUPER_ADMIN", "FACULTY"}:
            raise PermissionError("You cannot view all submissions.")

        if status and status not in {"SUBMITTED", "EVALUATED", "RETURNED"}:
            raise ValueError("Invalid submission status.")

        if assignment_id:
            assignment = self.repository.get_assignment_by_id(assignment_id)
            if not assignment:
                raise ValueError("Assignment not found.")

            if batch_id and batch_id != assignment.batch_id:
                raise ValueError("Assignment does not belong to selected batch.")

            batch_id = assignment.batch_id

        if batch_id and role in {"ADMIN", "FACULTY"}:
            self._check_batch_access(batch_id, date.today(), current_user)

        skip = (page - 1) * page_size
        items = self.repository.get_submissions(
            assignment_id=assignment_id,
            batch_id=batch_id,
            student_id=student_id,
            status=status,
            skip=skip,
            limit=page_size,
        )
        total = self.repository.count_submissions(
            assignment_id=assignment_id,
            batch_id=batch_id,
            student_id=student_id,
            status=status,
        )

        return {
            "items": items,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (total + page_size - 1) // page_size,
            },
        }

    # =====================================================
    # EVALUATION
    # =====================================================

    def evaluate_submission(
        self,
        submission_id: UUID,
        data: dict,
        current_user,
    ):
        self._require_manager(current_user)

        submission = self.repository.get_submission_by_id(submission_id)
        if not submission:
            raise ValueError("Submission not found.")

        assignment = submission.assignment
        self._check_batch_access(
            assignment.batch_id,
            assignment.created_at.date(),
            current_user,
        )

        if submission.status not in {"SUBMITTED", "EVALUATED", "RETURNED"}:
            raise ValueError("This submission cannot be evaluated.")

        marks = Decimal(str(data["marks_obtained"])).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )

        if marks < 0:
            raise ValueError("Marks cannot be negative.")

        if marks > assignment.max_marks:
            raise ValueError(
                f"Marks cannot exceed {assignment.max_marks}."
            )

        try:
            # Lock the submission before creating a revision.
            locked = self.db.scalar(
                select(SpokenEnglishSubmission)
                .where(SpokenEnglishSubmission.id == submission.id)
                .with_for_update()
            )

            if not locked:
                raise ValueError("Submission not found.")

            revision = (
                self.repository.get_evaluation_count(submission.id) + 1
            )

            evaluation_data = {
                "submission_id": submission.id,
                "revision_number": revision,
                "marks_obtained": marks,
                "pronunciation_feedback": data.get("pronunciation_feedback"),
                "grammar_feedback": data.get("grammar_feedback"),
                "fluency_feedback": data.get("fluency_feedback"),
                "overall_feedback": data.get("overall_feedback"),
                "evaluated_by": current_user.id,
                "evaluated_at": self._now(),
            }

            evaluation = self.repository.create_evaluation(evaluation_data)

            locked.marks_obtained = marks
            locked.feedback = data.get("overall_feedback")
            locked.evaluated_by = current_user.id
            locked.evaluated_at = self._now()

            new_status = data.get("status", "EVALUATED")
            if new_status not in {"EVALUATED", "RETURNED"}:
                raise ValueError("Evaluation status must be EVALUATED or RETURNED.")

            locked.status = new_status

            StudentNotificationService.notify_student_ids(
                self.db,
                [locked.student_id],
                module_slug="spoken-english",
                notification_type="EVALUATION",
                title=f"Spoken English Feedback: {assignment.title}",
                message=data.get("overall_feedback") or f"Marks awarded: {marks}/{assignment.max_marks}",
                reference_id=evaluation.id,
                reference_type="SPOKEN_ENGLISH_EVALUATION",
                exclude_user_id=current_user.id,
            )

            self.db.commit()
            return self.repository.get_submission_by_id(submission.id)

        except IntegrityError:
            self.db.rollback()
            raise ValueError("Unable to save evaluation.")
        except Exception:
            self.db.rollback()
            raise

    def get_evaluation_history(
        self,
        submission_id: UUID,
        current_user,
    ):
        submission = self.get_submission(submission_id, current_user)
        return self.repository.get_evaluations(submission.id)
