
from datetime import date, datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID

from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.organization import Batch
from app.models.people import (
    Faculty,
    FacultyBatchAssignment,
    Student,
    StudentEnrollment,
)
from app.models.work_submissions import (
    WorkAssignment,
    WorkAssignmentAttachment,
    WorkSubmission,
    WorkSubmissionAttachment,
    WorkSubmissionEvaluation,
)
from app.repositories.work_submission_repository import (
    WorkSubmissionRepository,
)
from app.services.student_notification_service import StudentNotificationService


class WorkSubmissionService:

    def __init__(self, db: Session):
        self.db = db
        self.repository = WorkSubmissionRepository(db)

    # =========================================================
    # COMMON HELPERS AND AUTHORIZATION
    # =========================================================

    @staticmethod
    def _role(current_user) -> str:
        return (
            current_user.role.code.upper()
            if current_user.role
            else ""
        )

    @staticmethod
    def _require_admin(current_user):
        if WorkSubmissionService._role(current_user) != "ADMIN":
            raise PermissionError(
                "Administrator access is required."
            )

    @staticmethod
    def _require_manager(current_user):
        if WorkSubmissionService._role(current_user) not in {
            "ADMIN",
            "FACULTY",
        }:
            raise PermissionError(
                "Only administrators and faculty can manage daily work."
            )

    def _get_faculty(self, current_user) -> Faculty:
        faculty = self.db.scalar(
            select(Faculty).where(
                Faculty.user_id == current_user.id,
                Faculty.is_active.is_(True),
            )
        )

        if not faculty:
            raise PermissionError(
                "Active faculty profile not found."
            )

        return faculty

    def _get_student(self, current_user) -> Student:
        student = self.db.scalar(
            select(Student).where(
                Student.user_id == current_user.id,
            )
        )

        if not student or student.status.upper() != "ACTIVE":
            raise PermissionError(
                "Active student profile not found."
            )

        return student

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
                "You are not authorized to manage this batch."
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

    def _get_batch(self, batch_id: UUID) -> Batch:
        batch = self.db.get(Batch, batch_id)

        if not batch:
            raise ValueError("Batch not found.")

        if not batch.is_active:
            raise ValueError("Selected batch is inactive.")

        return batch

    def _get_assignment(
        self,
        assignment_id: UUID,
        current_user,
    ) -> WorkAssignment:
        assignment = self.repository.get_assignment_by_id(
            assignment_id
        )

        if not assignment:
            raise ValueError("Daily work assignment not found.")

        self._check_batch_access(
            assignment.batch_id,
            assignment.created_at.date(),
            current_user,
        )

        return assignment

    def _validate_student_enrollment(
        self,
        student_id: UUID,
        batch: Batch,
    ) -> Student:
        student = self.db.get(Student, student_id)

        if not student or student.status.upper() != "ACTIVE":
            raise ValueError("Active student not found.")

        enrollment = self.db.scalar(
            select(StudentEnrollment).where(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.batch_id == batch.id,
                StudentEnrollment.academic_year_id == batch.academic_year_id,
                StudentEnrollment.status == "ACTIVE",
                or_(
                    StudentEnrollment.start_date.is_(None),
                    StudentEnrollment.start_date <= date.today(),
                ),
                or_(
                    StudentEnrollment.end_date.is_(None),
                    StudentEnrollment.end_date >= date.today(),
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
    def _normalize_datetime(value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)

        return value.astimezone(timezone.utc)

    # =========================================================
    # ASSIGNMENT VALIDATION
    # =========================================================

    @staticmethod
    def _validate_assignment_status(status: str) -> str:
        allowed = {
            "DRAFT",
            "PUBLISHED",
            "CLOSED",
            "ARCHIVED",
        }

        status = str(status).upper()

        if status not in allowed:
            raise ValueError("Invalid assignment status.")

        return status

    @staticmethod
    def _validate_assignment_data(data: dict):
        title = data.get("title")

        if title is not None:
            title = title.strip()

            if not title:
                raise ValueError("Assignment title is required.")

            data["title"] = title

        if "max_marks" in data:
            marks = Decimal(str(data["max_marks"]))

            if marks <= 0:
                raise ValueError(
                    "Maximum marks must be greater than zero."
                )

            data["max_marks"] = marks.quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP,
            )

        if "due_at" in data and data["due_at"] is None:
            raise ValueError("Assignment due date is required.")

        if "status" in data:
            data["status"] = (
                WorkSubmissionService._validate_assignment_status(
                    data["status"]
                )
            )

    # =========================================================
    # CREATE ASSIGNMENT
    # =========================================================

    def create_assignment(
        self,
        data: dict,
        current_user,
    ):
        self._require_manager(current_user)

        data = dict(data)

        batch_id = data.get("batch_id")

        if not batch_id:
            raise ValueError("Batch is required.")

        batch = self._get_batch(batch_id)

        self._check_batch_access(
            batch.id,
            date.today(),
            current_user,
        )

        self._validate_assignment_data(data)

        status = data.get("status", "DRAFT")

        if status == "PUBLISHED":
            data["published_at"] = self._now()
        else:
            data["published_at"] = None

        data["created_by"] = current_user.id
        data["status"] = status

        try:
            assignment = self.repository.create_assignment(data)

            if assignment.status == "PUBLISHED":
                StudentNotificationService.notify_students_for_batches(
                    self.db,
                    [assignment.batch_id],
                    module_slug="daily-work-submissions",
                    notification_type="ASSIGNMENT",
                    title=f"New Assignment: {assignment.title}",
                    message=assignment.description or "A new daily work assignment has been published.",
                    reference_id=assignment.id,
                    reference_type="WORK_ASSIGNMENT",
                    exclude_user_id=current_user.id,
                )

            self.db.commit()

            return self.repository.get_assignment_by_id(
                assignment.id
            )

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Unable to create assignment. Check the batch and entered values."
            )

        except Exception:
            self.db.rollback()
            raise

    # =========================================================
    # UPDATE ASSIGNMENT
    # =========================================================

    def update_assignment(
        self,
        assignment_id: UUID,
        data: dict,
        current_user,
    ):
        self._require_manager(current_user)

        assignment = self._get_assignment(
            assignment_id,
            current_user,
        )

        if assignment.status in {"CLOSED", "ARCHIVED"}:
            raise ValueError(
                "Closed or archived assignments cannot be modified."
            )

        data = dict(data)

        allowed_fields = {
            "title",
            "description",
            "instructions",
            "due_at",
            "max_marks",
            "allow_late_submissions",
            "allow_resubmissions",
        }

        data = {
            key: value
            for key, value in data.items()
            if key in allowed_fields
        }

        self._validate_assignment_data(data)

        if "max_marks" in data:
            maximum = data["max_marks"]

            highest_marks = self.db.scalar(
                select(WorkSubmission.marks_obtained).where(
                    WorkSubmission.assignment_id == assignment.id,
                    WorkSubmission.marks_obtained.is_not(None),
                ).order_by(
                    WorkSubmission.marks_obtained.desc()
                ).limit(1)
            )

            if highest_marks is not None and highest_marks > maximum:
                raise ValueError(
                    "Maximum marks cannot be lower than marks already awarded."
                )

        try:
            assignment = self.repository.update_assignment(
                assignment,
                data,
            )

            self.db.commit()

            return self.repository.get_assignment_by_id(
                assignment.id
            )

        except IntegrityError:
            self.db.rollback()
            raise ValueError("Assignment update failed.")

        except Exception:
            self.db.rollback()
            raise

    # =========================================================
    # CHANGE ASSIGNMENT STATUS
    # =========================================================

    def change_assignment_status(
        self,
        assignment_id: UUID,
        new_status: str,
        current_user,
    ):
        self._require_manager(current_user)

        assignment = self._get_assignment(
            assignment_id,
            current_user,
        )

        new_status = self._validate_assignment_status(
            new_status
        )

        transitions = {
            "DRAFT": {"PUBLISHED", "ARCHIVED"},
            "PUBLISHED": {"CLOSED", "ARCHIVED"},
            "CLOSED": {"ARCHIVED"},
            "ARCHIVED": set(),
        }

        if new_status not in transitions[assignment.status]:
            raise ValueError(
                f"Cannot change assignment status from "
                f"{assignment.status} to {new_status}."
            )

        if new_status == "PUBLISHED":
            assignment.published_at = self._now()

        assignment.status = new_status

        try:
            if new_status == "PUBLISHED":
                StudentNotificationService.notify_students_for_batches(
                    self.db,
                    [assignment.batch_id],
                    module_slug="daily-work-submissions",
                    notification_type="ASSIGNMENT",
                    title=f"New Assignment: {assignment.title}",
                    message=assignment.description or "A new daily work assignment has been published.",
                    reference_id=assignment.id,
                    reference_type="WORK_ASSIGNMENT",
                    exclude_user_id=current_user.id,
                )
            self.db.commit()
            return self.repository.get_assignment_by_id(
                assignment.id
            )

        except Exception:
            self.db.rollback()
            raise

    # =========================================================
    # LIST ASSIGNMENTS
    # =========================================================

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

        if role not in {
            "ADMIN",
            "SUPER_ADMIN",
            "FACULTY",
            "STUDENT",
        }:
            raise PermissionError(
                "You are not authorized to view daily work assignments."
            )

        if status:
            status = self._validate_assignment_status(status)

        if role == "SUPER_ADMIN":
            if status is None:
                status = None

        elif role in {"ADMIN", "FACULTY"}:
            if batch_id:
                self._check_batch_access(
                    batch_id,
                    date.today(),
                    current_user,
                )

        elif role == "STUDENT":
            student = self._get_student(current_user)

            enrollments = self.db.scalars(
                select(StudentEnrollment).where(
                    StudentEnrollment.student_id == student.id,
                    StudentEnrollment.status == "ACTIVE",
                    or_(
                        StudentEnrollment.start_date.is_(None),
                        StudentEnrollment.start_date <= date.today(),
                    ),
                    or_(
                        StudentEnrollment.end_date.is_(None),
                        StudentEnrollment.end_date >= date.today(),
                    ),
                )
            ).all()

            batch_ids = list({
                enrollment.batch_id
                for enrollment in enrollments
            })

            if batch_id and batch_id not in batch_ids:
                raise PermissionError(
                    "You are not enrolled in the selected batch."
                )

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

            # Students can only see published assignments.
            status = "PUBLISHED"
            skip = (page - 1) * page_size

            items = self.repository.get_assignments(
                batch_ids=batch_ids,
                status=status,
                skip=skip,
                limit=page_size,
            )

            total = self.repository.count_assignments(
                batch_ids=batch_ids,
                status=status,
            )

            return {
                "items": items,
                "pagination": {
                    "page": page,
                    "page_size": page_size,
                    "total": total,
                    "total_pages": (
                        total + page_size - 1
                    ) // page_size,
                },
            }

        skip = (page - 1) * page_size

        assignments = self.repository.get_assignments(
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
            "items": assignments,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (
                    total + page_size - 1
                ) // page_size,
            },
        }

    # =========================================================
    # GET ASSIGNMENT DETAILS
    # =========================================================

    def get_assignment(
        self,
        assignment_id: UUID,
        current_user,
    ):
        role = self._role(current_user)

        if role == "STUDENT":
            student = self._get_student(current_user)

            assignment = self.repository.get_assignment_by_id(
                assignment_id
            )

            if not assignment:
                raise ValueError("Assignment not found.")

            batch = self._get_batch(assignment.batch_id)

            self._validate_student_enrollment(
                student.id,
                batch,
            )

            if assignment.status != "PUBLISHED":
                raise PermissionError(
                    "This assignment is not available to students."
                )

            return assignment

        if role == "SUPER_ADMIN":
            assignment = self.repository.get_assignment_by_id(
                assignment_id
            )

            if not assignment:
                raise ValueError("Assignment not found.")

            return assignment

        if role in {"ADMIN", "FACULTY"}:
            return self._get_assignment(
                assignment_id,
                current_user,
            )

        raise PermissionError(
            "You are not authorized to view this assignment."
        )

    # =========================================================
    # ASSIGNMENT ATTACHMENTS
    # =========================================================

    def add_assignment_attachment(
        self,
        assignment_id: UUID,
        attachment_data: dict,
        current_user,
    ):
        self._require_manager(current_user)

        assignment = self._get_assignment(
            assignment_id,
            current_user,
        )

        if assignment.status in {"CLOSED", "ARCHIVED"}:
            raise ValueError(
                "Attachments cannot be added to closed or archived assignments."
            )

        attachment_data = dict(attachment_data)

        attachment_data["assignment_id"] = assignment.id
        attachment_data["uploaded_by"] = current_user.id

        try:
            attachment = self.repository.create_assignment_attachment(
                attachment_data
            )

            self.db.commit()
            return attachment

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Unable to save assignment attachment."
            )

        except Exception:
            self.db.rollback()
            raise

    # =========================================================
    # STUDENT SUBMISSION
    # =========================================================

    def submit_work(
        self,
        assignment_id: UUID,
        data: dict,
        current_user,
        attachments: list[dict] | None = None,
    ):
        if self._role(current_user) != "STUDENT":
            raise PermissionError(
                "Only students can submit daily work."
            )

        student = self._get_student(current_user)

        # Lock assignment while calculating the next attempt number.
        assignment = self.repository.get_assignment_for_update(
            assignment_id
        )

        if not assignment:
            raise ValueError("Assignment not found.")

        if assignment.status != "PUBLISHED":
            raise ValueError(
                "Only published assignments accept submissions."
            )

        batch = self._get_batch(assignment.batch_id)

        self._validate_student_enrollment(
            student.id,
            batch,
        )

        now = self._now()
        due_at = self._normalize_datetime(assignment.due_at)

        is_late = now > due_at

        if is_late and not assignment.allow_late_submissions:
            raise ValueError(
                "The submission deadline has passed."
            )

        attachments = attachments or []

        submission_text = (data.get("submission_text") or "").strip()

        if not submission_text and not attachments:
            raise ValueError(
                "Provide submission text or at least one attachment."
            )

        latest_submission = self.repository.get_latest_submission(
            assignment.id,
            student.id,
        )

        if latest_submission:
            if not assignment.allow_resubmissions:
                raise ValueError(
                    "Resubmissions are not allowed for this assignment."
                )

        try:
            attempt_number = (
                self.repository.get_attempt_count(
                    assignment.id,
                    student.id,
                ) + 1
            )

            submission_data = {
                "assignment_id": assignment.id,
                "student_id": student.id,
                "attempt_number": attempt_number,
                "submission_text": submission_text or None,
                "submitted_at": now,
                "is_late": is_late,
                "status": "SUBMITTED",
                "marks_obtained": None,
                "feedback": None,
                "evaluated_by": None,
                "evaluated_at": None,
            }

            submission = self.repository.create_submission(
                submission_data
            )

            for attachment in attachments:
                attachment_data = dict(attachment)
                attachment_data["submission_id"] = submission.id

                self.repository.create_submission_attachment(
                    attachment_data
                )

            self.db.commit()

            return self.repository.get_submission_by_id(
                submission.id
            )

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Unable to submit work. Please try again."
            )

        except Exception:
            self.db.rollback()
            raise

    # =========================================================
    # STUDENT SUBMISSION HISTORY
    # =========================================================

    def get_my_submissions(
        self,
        current_user,
        assignment_id: UUID | None = None,
        page: int = 1,
        page_size: int = 20,
    ):
        if self._role(current_user) != "STUDENT":
            raise PermissionError(
                "Only students can access their personal submission history."
            )

        self._validate_pagination(page, page_size)

        student = self._get_student(current_user)

        skip = (page - 1) * page_size

        submissions = self.repository.get_student_submissions(
            student_id=student.id,
            assignment_id=assignment_id,
            skip=skip,
            limit=page_size,
        )

        return submissions

    # =========================================================
    # FACULTY / ADMIN SUBMISSION LIST
    # =========================================================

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

        if role not in {
            "ADMIN",
            "SUPER_ADMIN",
            "FACULTY",
        }:
            raise PermissionError(
                "You are not authorized to view all submissions."
            )

        if status and status not in {
            "SUBMITTED",
            "EVALUATED",
            "RETURNED",
        }:
            raise ValueError("Invalid submission status.")

        if assignment_id:
            assignment = self.repository.get_assignment_by_id(
                assignment_id
            )

            if not assignment:
                raise ValueError("Assignment not found.")

            if role in {"ADMIN", "FACULTY"}:
                self._check_batch_access(
                    assignment.batch_id,
                    assignment.created_at.date(),
                    current_user,
                )

            if batch_id and batch_id != assignment.batch_id:
                raise ValueError(
                    "Assignment does not belong to the selected batch."
                )

            batch_id = assignment.batch_id

        if batch_id and role in {"ADMIN", "FACULTY"}:
            self._check_batch_access(
                batch_id,
                date.today(),
                current_user,
            )

        skip = (page - 1) * page_size

        submissions = self.repository.get_submissions(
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
            "items": submissions,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": (
                    total + page_size - 1
                ) // page_size,
            },
        }

    # =========================================================
    # GET SUBMISSION DETAILS
    # =========================================================

    def get_submission(
        self,
        submission_id: UUID,
        current_user,
    ):
        submission = self.repository.get_submission_by_id(
            submission_id
        )

        if not submission:
            raise ValueError("Submission not found.")

        role = self._role(current_user)

        if role == "STUDENT":
            student = self._get_student(current_user)

            if submission.student_id != student.id:
                raise PermissionError(
                    "You can only view your own submissions."
                )

            return submission

        if role == "SUPER_ADMIN":
            return submission

        if role in {"ADMIN", "FACULTY"}:
            assignment = submission.assignment

            self._check_batch_access(
                assignment.batch_id,
                assignment.created_at.date(),
                current_user,
            )

            return submission

        raise PermissionError(
            "You are not authorized to view this submission."
        )


        # =========================================================
    # ADD STUDENT SUBMISSION ATTACHMENT
    # =========================================================

    def add_submission_attachment(
        self,
        submission_id: UUID,
        attachment_data: dict,
        current_user,
    ):
        # Only the student who owns the submission can upload files.
        if self._role(current_user) != "STUDENT":
            raise PermissionError(
                "Only students can upload submission attachments."
            )

        submission = self.get_submission(
            submission_id,
            current_user,
        )

        if len(submission.attachments) >= 5:
            raise ValueError(
                "Maximum 5 files are allowed per submission."
            )

        attachment_data = dict(attachment_data)
        attachment_data["submission_id"] = submission.id

        try:
            attachment = self.repository.create_submission_attachment(
                attachment_data
            )

            self.db.commit()
            self.db.refresh(attachment)

            return attachment

        except Exception:
            self.db.rollback()
            raise

    # =========================================================
    # EVALUATE SUBMISSION
    # =========================================================

    def evaluate_submission(
        self,
        submission_id: UUID,
        data: dict,
        current_user,
    ):
        self._require_manager(current_user)

        submission = self.repository.get_submission_by_id(
            submission_id
        )

        if not submission:
            raise ValueError("Submission not found.")

        assignment = submission.assignment

        self._check_batch_access(
            assignment.batch_id,
            assignment.created_at.date(),
            current_user,
        )

        if submission.status not in {
            "SUBMITTED",
            "EVALUATED",
            "RETURNED",
        }:
            raise ValueError(
                "This submission cannot be evaluated."
            )

        marks = Decimal(
            str(data["marks_obtained"])
        ).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )

        if marks < 0:
            raise ValueError(
                "Marks cannot be negative."
            )

        if marks > assignment.max_marks:
            raise ValueError(
                f"Marks cannot exceed {assignment.max_marks}."
            )

        new_status = data.get("status", "EVALUATED")

        if new_status not in {"EVALUATED", "RETURNED"}:
            raise ValueError(
                "Evaluation status must be EVALUATED or RETURNED."
            )

        try:
            # Lock submission to avoid duplicate revision numbers.
            locked_submission = self.db.scalar(
                select(WorkSubmission)
                .where(WorkSubmission.id == submission.id)
                .with_for_update()
            )

            if not locked_submission:
                raise ValueError("Submission not found.")

            revision_number = (
                self.repository.get_evaluation_count(
                    submission.id
                ) + 1
            )

            evaluation_data = {
                "submission_id": submission.id,
                "revision_number": revision_number,
                "marks_obtained": marks,
                "feedback": data.get("feedback"),
                "evaluated_by": current_user.id,
                "evaluated_at": self._now(),
            }

            evaluation = self.repository.create_evaluation(
                evaluation_data
            )

            locked_submission.marks_obtained = marks
            locked_submission.feedback = data.get("feedback")
            locked_submission.evaluated_by = current_user.id
            locked_submission.evaluated_at = self._now()
            locked_submission.status = new_status

            StudentNotificationService.notify_student_ids(
                self.db,
                [locked_submission.student_id],
                module_slug="submissions",
                notification_type="EVALUATION",
                title=f"Submission Feedback: {assignment.title}",
                message=data.get("feedback") or f"Marks awarded: {marks}/{assignment.max_marks}",
                reference_id=evaluation.id,
                reference_type="WORK_EVALUATION",
                exclude_user_id=current_user.id,
            )

            self.db.commit()

            return self.repository.get_submission_by_id(
                submission.id
            )

        except IntegrityError:
            self.db.rollback()
            raise ValueError(
                "Unable to save evaluation. Please try again."
            )

        except Exception:
            self.db.rollback()
            raise

    # =========================================================
    # EVALUATION HISTORY
    # =========================================================

    def get_evaluation_history(
        self,
        submission_id: UUID,
        current_user,
    ):
        submission = self.get_submission(
            submission_id,
            current_user,
        )

        return submission.evaluations
