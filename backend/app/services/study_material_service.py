
from datetime import datetime, timezone
from pathlib import Path
from uuid import NAMESPACE_DNS, UUID, uuid4, uuid5

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.models.identity import User
from app.models.study_material import (
    AssignmentSubmission,
    AssignmentSubmissionFile,
    StudyMaterial,
)
from app.repositories.study_material_repository import (
    StudyMaterialRepository,
)
from app.schemas.study_material import (
    ALLOWED_SUBMISSION_EXTENSIONS,
    DEFAULT_ASSIGNMENT_ALLOWED_FILE_TYPES,
    EVALUATION_ACTIONS,
    STUDY_MATERIAL_CATEGORIES,
)
from app.services.student_notification_service import StudentNotificationService


ALLOWED_CATEGORIES = {
    "NOTES",
    "ASSIGNMENTS",
    "PRESENTATIONS",
    "PRACTICALS",
    "REFERENCE",
    "QUESTION_PAPERS",
    "OTHER",
}

ALLOWED_STATUSES = {
    "DRAFT",
    "PUBLISHED",
    "ARCHIVED",
}


class StudyMaterialService:
    def __init__(self, db: Session):
        self.db = db
        self.repository = StudyMaterialRepository(db)

    # ---------------------------------------------------------
    # PAYLOAD NORMALIZATION
    # ---------------------------------------------------------

    @staticmethod
    def _payload_to_dict(payload) -> dict:
        """
        Accept both Pydantic models and normal dictionaries.
        This prevents dictionary/model access errors in API calls.
        """
        if isinstance(payload, dict):
            return payload

        if hasattr(payload, "model_dump"):
            return payload.model_dump(exclude_unset=True)

        raise HTTPException(
            status_code=400,
            detail="Invalid study material request data.",
        )

    # ---------------------------------------------------------
    # ROLE HELPERS
    # ---------------------------------------------------------

    @staticmethod
    def _role(user: User) -> str:
        if user.role is None:
            raise HTTPException(
                status_code=403,
                detail="User role is not configured.",
            )

        return user.role.code.upper()

    @staticmethod
    def _is_admin(user: User) -> bool:
        return StudyMaterialService._role(user) in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }

    # ---------------------------------------------------------
    # PROFILE VALIDATION
    # ---------------------------------------------------------

    def _get_student(self, user: User):
        if self._role(user) != RoleCode.STUDENT.value:
            raise HTTPException(
                status_code=403,
                detail="Only students can access this action.",
            )

        student = self.repository.get_student(user.id)

        if student is None or student.status.upper() != "ACTIVE":
            raise HTTPException(
                status_code=403,
                detail="Active student profile not found.",
            )

        return student

    def _get_faculty(self, user: User):
        if self._role(user) != RoleCode.FACULTY.value:
            raise HTTPException(
                status_code=403,
                detail="Only faculty members can access this action.",
            )

        faculty = self.repository.get_faculty(user.id)

        if faculty is None or faculty.user is None:
            raise HTTPException(
                status_code=403,
                detail="Active faculty profile not found.",
            )

        if not faculty.user.is_active:
            raise HTTPException(
                status_code=403,
                detail="Faculty account is inactive.",
            )

        return faculty

    # ---------------------------------------------------------
    # INPUT VALIDATION
    # ---------------------------------------------------------

    @staticmethod
    def _validate_category(category: str):
        if not isinstance(category, str):
            raise HTTPException(
                status_code=400,
                detail="Invalid study material category.",
            )

        category = category.strip().upper()

        if category not in ALLOWED_CATEGORIES:
            raise HTTPException(
                status_code=400,
                detail="Invalid study material category.",
            )

        return category

    @staticmethod
    def _validate_status(status_value: str):
        if not isinstance(status_value, str):
            raise HTTPException(
                status_code=400,
                detail="Invalid study material status.",
            )

        status_value = status_value.strip().upper()

        if status_value not in ALLOWED_STATUSES:
            raise HTTPException(
                status_code=400,
                detail="Invalid study material status.",
            )

        return status_value

    def _validate_batch_access(
        self,
        batch_ids: list[UUID],
        current_user: User,
    ):
        if not batch_ids:
            raise HTTPException(
                status_code=400,
                detail="Select at least one batch.",
            )

        if len(batch_ids) != len(set(batch_ids)):
            raise HTTPException(
                status_code=400,
                detail="Duplicate batch IDs are not allowed.",
            )

        if not self.repository.validate_batches(batch_ids):
            raise HTTPException(
                status_code=400,
                detail="One or more selected batches do not exist.",
            )

        if self._is_admin(current_user):
            return

        faculty = self._get_faculty(current_user)

        if not self.repository.faculty_can_access_batches(
            faculty.id,
            batch_ids,
        ):
            raise HTTPException(
                status_code=403,
                detail="You can upload materials only to your assigned batches.",
            )

    # ---------------------------------------------------------
    # ASSIGNMENT CONFIG & SUBMISSION HELPERS
    # ---------------------------------------------------------

    @staticmethod
    def _ensure_tz_aware(value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value

    @staticmethod
    def _normalize_allowed_file_types(
        raw_types: list[str] | str | None,
        *,
        use_default_if_empty: bool = False,
    ) -> list[str]:
        if raw_types is None:
            return (
                list(DEFAULT_ASSIGNMENT_ALLOWED_FILE_TYPES)
                if use_default_if_empty
                else []
            )

        if isinstance(raw_types, str):
            candidates = [part.strip() for part in raw_types.split(",") if part.strip()]
        else:
            candidates = [str(part).strip() for part in raw_types if str(part).strip()]

        if not candidates:
            return (
                list(DEFAULT_ASSIGNMENT_ALLOWED_FILE_TYPES)
                if use_default_if_empty
                else []
            )

        normalized: list[str] = []
        seen: set[str] = set()
        for item in candidates:
            ext = item.lower()
            if not ext.startswith("."):
                ext = f".{ext}"
            if ext not in ALLOWED_SUBMISSION_EXTENSIONS:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unsupported submission file type: {item}",
                )
            if ext not in seen:
                seen.add(ext)
                normalized.append(ext)
        return normalized

    @staticmethod
    def _parse_stored_allowed_file_types(raw: str | None) -> list[str]:
        if not raw:
            return []
        return [
            part.strip().lower()
            for part in raw.split(",")
            if part.strip()
        ]

    @staticmethod
    def _format_display_status(status_value: str, is_late: bool) -> str:
        if status_value == "NOT_SUBMITTED":
            return "Not Submitted"
        if status_value == "RESUBMISSION_REQUIRED":
            return "Resubmission Required"
        if status_value == "EVALUATED":
            return "Checked"
        if status_value == "UNDER_REVIEW":
            return "Under Review"
        if status_value == "SUBMITTED":
            return "Late Submission" if is_late else "Submitted"
        return status_value.replace("_", " ").title()

    @classmethod
    def _evaluate_submit_eligibility(
        cls,
        material: StudyMaterial,
        latest: AssignmentSubmission | None,
        now: datetime | None = None,
    ) -> tuple[bool, str | None]:
        if material.category != "ASSIGNMENTS" or material.status != "PUBLISHED":
            return False, "This assignment is not currently accepting submissions."

        current_time = now or datetime.now(timezone.utc)
        deadline = cls._ensure_tz_aware(material.submission_deadline)

        if (
            deadline is not None
            and current_time > deadline
            and not bool(material.allow_late_submission)
        ):
            return (
                False,
                "Submission deadline has passed and late submissions are disabled.",
            )

        if latest is None:
            return True, None

        if latest.submission_status == "RESUBMISSION_REQUIRED":
            return True, None

        if bool(material.allow_resubmission):
            return True, None

        return (
            False,
            "You have already submitted this assignment and resubmission is not enabled.",
        )

    def _apply_assignment_fields(
        self,
        material: StudyMaterial,
        payload_data: dict,
        category: str,
        *,
        is_create: bool,
    ) -> None:
        if category != "ASSIGNMENTS":
            return

        if "issue_date" in payload_data:
            material.issue_date = self._ensure_tz_aware(payload_data.get("issue_date"))

        if "submission_deadline" in payload_data:
            material.submission_deadline = self._ensure_tz_aware(
                payload_data.get("submission_deadline")
            )

        issue_dt = self._ensure_tz_aware(material.issue_date)
        deadline_dt = self._ensure_tz_aware(material.submission_deadline)
        if issue_dt and deadline_dt and deadline_dt < issue_dt:
            raise HTTPException(
                status_code=400,
                detail="Submission deadline cannot be earlier than the issue date.",
            )

        if "max_marks" in payload_data:
            max_marks = payload_data.get("max_marks")
            if max_marks is not None and float(max_marks) <= 0:
                raise HTTPException(
                    status_code=400,
                    detail="Maximum marks must be greater than zero.",
                )
            material.max_marks = max_marks

        if "allowed_file_types" in payload_data or is_create:
            allowed_list = self._normalize_allowed_file_types(
                payload_data.get("allowed_file_types"),
                use_default_if_empty=True,
            )
            material.allowed_file_types = ",".join(allowed_list)

        if "max_submission_file_size_mb" in payload_data or is_create:
            max_mb = payload_data.get("max_submission_file_size_mb")
            if max_mb is None and is_create:
                max_mb = 10
            if max_mb is not None and (int(max_mb) < 1 or int(max_mb) > 25):
                raise HTTPException(
                    status_code=400,
                    detail="Maximum submission file size must be between 1 MB and 25 MB.",
                )
            material.max_submission_file_size_mb = int(max_mb) if max_mb is not None else None

        if "allow_late_submission" in payload_data and payload_data["allow_late_submission"] is not None:
            material.allow_late_submission = bool(payload_data["allow_late_submission"])

        if "allow_resubmission" in payload_data and payload_data["allow_resubmission"] is not None:
            material.allow_resubmission = bool(payload_data["allow_resubmission"])

    # ---------------------------------------------------------
    # STUDY MATERIAL NOTIFICATION DISPATCHERS
    # ---------------------------------------------------------

    def _build_sm_notification_row(
        self,
        *,
        recipient_user_id: UUID,
        recipient_role: str,
        material: StudyMaterial,
        submission_id: UUID | None,
        event_type: str,
        title: str,
        message: str,
        batch_id: UUID | None,
        actor_user_id: UUID | None,
        dedup_key: str,
        created_at: datetime,
    ) -> dict:
        return {
            "id": uuid4(),
            "recipient_user_id": recipient_user_id,
            "recipient_role": recipient_role,
            "material_id": material.id,
            "submission_id": submission_id,
            "category": material.category,
            "event_type": event_type,
            "title": (title or "Notification").strip()[:200],
            "message": (message or title).strip(),
            "material_title": (material.title or "Study Material").strip()[:255],
            "subject": material.subject,
            "topic": material.topic,
            "batch_id": batch_id,
            "actor_user_id": actor_user_id,
            "dedup_key": dedup_key[:160],
            "is_read": False,
            "read_at": None,
            "created_at": created_at,
        }

    def _notify_students_sm(
        self,
        material: StudyMaterial,
        batch_ids: list[UUID],
        *,
        event_type: str,
        title: str,
        message: str,
        dedup_prefix: str,
        actor_user_id: UUID | None,
    ) -> int:
        recipients = self.repository.get_student_user_ids_for_batches(batch_ids)
        if not recipients:
            return 0
        now = datetime.now(timezone.utc)
        seen: set[UUID] = set()
        rows: list[dict] = []
        for user_id, batch_id in recipients:
            if actor_user_id is not None and user_id == actor_user_id:
                continue
            if user_id in seen:
                continue
            seen.add(user_id)
            rows.append(
                self._build_sm_notification_row(
                    recipient_user_id=user_id,
                    recipient_role="STUDENT",
                    material=material,
                    submission_id=None,
                    event_type=event_type,
                    title=title,
                    message=message,
                    batch_id=batch_id,
                    actor_user_id=actor_user_id,
                    dedup_key=dedup_prefix,
                    created_at=now,
                )
            )
        return self.repository.bulk_insert_study_material_notifications(rows)

    def _notify_single_student_sm(
        self,
        material: StudyMaterial,
        submission: AssignmentSubmission,
        student_user_id: UUID,
        *,
        event_type: str,
        title: str,
        message: str,
        dedup_key: str,
        actor_user_id: UUID | None,
    ) -> int:
        if actor_user_id is not None and student_user_id == actor_user_id:
            return 0
        now = datetime.now(timezone.utc)
        row = self._build_sm_notification_row(
            recipient_user_id=student_user_id,
            recipient_role="STUDENT",
            material=material,
            submission_id=submission.id,
            event_type=event_type,
            title=title,
            message=message,
            batch_id=None,
            actor_user_id=actor_user_id,
            dedup_key=dedup_key,
            created_at=now,
        )
        return self.repository.bulk_insert_study_material_notifications([row])

    def _notify_faculty_sm(
        self,
        material: StudyMaterial,
        student_id: UUID,
        submission: AssignmentSubmission,
        *,
        event_type: str,
        title: str,
        message: str,
        dedup_key: str,
        actor_user_id: UUID | None,
    ) -> int:
        material_batches = [b.id for b in material.batches]
        student_batches = self.repository.get_active_student_batch_ids(student_id)
        shared_batches = [
            bid for bid in material_batches if bid in set(student_batches)
        ] or material_batches

        recipients = self.repository.get_faculty_user_ids_for_batches(shared_batches)
        now = datetime.now(timezone.utc)
        seen: set[UUID] = set()
        rows: list[dict] = []
        for user_id, batch_id in recipients:
            if actor_user_id is not None and user_id == actor_user_id:
                continue
            if user_id in seen:
                continue
            seen.add(user_id)
            rows.append(
                self._build_sm_notification_row(
                    recipient_user_id=user_id,
                    recipient_role="FACULTY",
                    material=material,
                    submission_id=submission.id,
                    event_type=event_type,
                    title=title,
                    message=message,
                    batch_id=batch_id,
                    actor_user_id=actor_user_id,
                    dedup_key=dedup_key,
                    created_at=now,
                )
            )
        return self.repository.bulk_insert_study_material_notifications(rows)

    # ---------------------------------------------------------
    # RESPONSE FORMATTER
    # ---------------------------------------------------------

    @classmethod
    def _submission_file_response(cls, file_obj: AssignmentSubmissionFile) -> dict:
        return {
            "id": file_obj.id,
            "original_filename": file_obj.original_filename,
            "file_extension": file_obj.file_extension,
            "file_size": file_obj.file_size,
            "mime_type": file_obj.mime_type,
            "uploaded_at": file_obj.uploaded_at,
        }

    @classmethod
    def _submission_response(
        cls,
        submission: AssignmentSubmission,
        *,
        include_draft: bool = False,
    ) -> dict:
        student_pic = (
            submission.student.profile_photo_url
            if getattr(submission, "student", None) is not None
            else None
        )
        payload = {
            "id": submission.id,
            "assignment_id": submission.assignment_id,
            "student_id": submission.student_id,
            "student_profile_pic_url": student_pic,
            "profile_pic_url": student_pic,
            "attempt_number": submission.attempt_number,
            "submission_comments": submission.submission_comments,
            "submission_status": submission.submission_status,
            "display_status": cls._format_display_status(
                submission.submission_status,
                bool(submission.is_late),
            ),
            "submitted_at": submission.submitted_at,
            "is_late": bool(submission.is_late),
            "marks_obtained": (
                float(submission.marks_obtained)
                if submission.marks_obtained is not None
                else None
            ),
            "faculty_feedback": submission.faculty_feedback,
            "evaluated_by": submission.evaluated_by,
            "evaluator_name": (
                submission.evaluator.full_name
                if submission.evaluator
                else None
            ),
            "evaluated_at": submission.evaluated_at,
            "resubmission_requested": bool(submission.resubmission_requested),
            "files": [
                cls._submission_file_response(file_obj)
                for file_obj in (submission.files or [])
            ],
        }
        if include_draft:
            payload["is_evaluation_draft"] = bool(submission.is_evaluation_draft)
            payload["draft_marks_obtained"] = (
                float(submission.draft_marks_obtained)
                if submission.draft_marks_obtained is not None
                else None
            )
            payload["draft_faculty_feedback"] = submission.draft_faculty_feedback
        return payload

    @classmethod
    def _material_response(
        cls,
        material: StudyMaterial,
        *,
        student_attempts: list[AssignmentSubmission] | None = None,
        is_student: bool = False,
        submission_count: int = 0,
    ):
        uploader = material.uploader
        allowed_types = cls._parse_stored_allowed_file_types(
            material.allowed_file_types
        )
        if material.category == "ASSIGNMENTS" and not allowed_types:
            allowed_types = list(DEFAULT_ASSIGNMENT_ALLOWED_FILE_TYPES)

        student_submission_summary = None
        can_submit: bool | None = None
        submission_block_reason: str | None = None

        if is_student and material.category == "ASSIGNMENTS":
            attempts = student_attempts or []
            latest = attempts[0] if attempts else None
            can_submit, submission_block_reason = cls._evaluate_submit_eligibility(
                material,
                latest,
            )
            if latest is not None:
                student_submission_summary = {
                    "submission_id": latest.id,
                    "attempt_number": latest.attempt_number,
                    "submission_status": latest.submission_status,
                    "display_status": cls._format_display_status(
                        latest.submission_status,
                        bool(latest.is_late),
                    ),
                    "submitted_at": latest.submitted_at,
                    "is_late": bool(latest.is_late),
                    "marks_obtained": (
                        float(latest.marks_obtained)
                        if latest.marks_obtained is not None
                        else None
                    ),
                    "faculty_feedback": latest.faculty_feedback,
                    "evaluated_at": latest.evaluated_at,
                    "resubmission_requested": bool(latest.resubmission_requested),
                    "can_submit": can_submit,
                    "total_attempts": len(attempts),
                    "files": [
                        cls._submission_file_response(file_obj)
                        for file_obj in (latest.files or [])
                    ],
                }

        return {
            "id": material.id,
            "title": material.title,
            "description": material.description,
            "subject": material.subject,
            "topic": material.topic,
            "category": material.category,
            "status": material.status,
            "original_filename": material.original_filename,
            "content_type": material.content_type,
            "file_extension": material.file_extension,
            "file_size": material.file_size,
            "download_count": material.download_count,
            "uploaded_by": material.uploaded_by,
            "created_at": material.created_at,
            "updated_at": material.updated_at,
            "published_at": material.published_at,
            "batch_ids": [
                batch.id for batch in material.batches
            ],
            "batch_names": [
                batch.name for batch in material.batches
            ],
            "uploader_name": (
                uploader.full_name if uploader else None
            ),
            "issue_date": material.issue_date,
            "submission_deadline": material.submission_deadline,
            "max_marks": (
                float(material.max_marks)
                if material.max_marks is not None
                else None
            ),
            "allowed_file_types": allowed_types,
            "max_submission_file_size_mb": material.max_submission_file_size_mb,
            "allow_late_submission": bool(material.allow_late_submission),
            "allow_resubmission": bool(material.allow_resubmission),
            "student_submission": student_submission_summary,
            "can_submit": can_submit,
            "submission_block_reason": submission_block_reason,
            "submission_count": submission_count,
        }

    # ---------------------------------------------------------
    # CREATE MATERIAL
    # ---------------------------------------------------------

    def create_material(
        self,
        payload,
        file_data: dict,
        current_user: User,
    ):
        payload_data = self._payload_to_dict(payload)

        batch_ids = payload_data.get("batch_ids", [])

        self._validate_batch_access(
            batch_ids,
            current_user,
        )

        category = self._validate_category(
            payload_data.get("category") or "NOTES"
        )

        title = payload_data.get("title")

        if not isinstance(title, str) or not title.strip():
            raise HTTPException(
                status_code=400,
                detail="Study material title is required.",
            )

        required_file_fields = (
            "original_filename",
            "stored_filename",
            "storage_path",
            "file_extension",
            "file_size",
        )

        missing_fields = [
            field
            for field in required_file_fields
            if not file_data.get(field)
        ]

        if missing_fields:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file information is incomplete.",
            )

        material = StudyMaterial(
            title=title.strip(),
            description=payload_data.get("description"),
            subject=payload_data.get("subject"),
            topic=payload_data.get("topic"),
            category=category,
            status="DRAFT",
            original_filename=file_data["original_filename"],
            stored_filename=file_data["stored_filename"],
            storage_path=file_data["storage_path"],
            content_type=file_data.get("content_type"),
            file_extension=file_data["file_extension"],
            file_size=file_data["file_size"],
            uploaded_by=current_user.id,
        )

        self._apply_assignment_fields(
            material,
            payload_data,
            category,
            is_create=True,
        )

        try:
            self.repository.create_material(material)

            self.repository.set_material_batches(
                material,
                batch_ids,
            )

            self.db.commit()
            self.db.refresh(material)

            material = self.repository.get_material_by_id(
                material.id
            )

            if material is None:
                raise HTTPException(
                    status_code=500,
                    detail="Study material was saved but could not be retrieved.",
                )

            return self._material_response(material)

        except Exception:
            self.db.rollback()
            raise

    # ---------------------------------------------------------
    # LIST MATERIALS
    # ---------------------------------------------------------

    def list_materials(
        self,
        current_user: User,
        page: int = 1,
        page_size: int = 20,
        search: str | None = None,
        category: str | None = None,
        status_value: str | None = None,
    ):
        if page < 1 or page_size < 1 or page_size > 100:
            raise HTTPException(
                status_code=400,
                detail="Invalid pagination values.",
            )

        offset = (page - 1) * page_size
        role = self._role(current_user)

        if category:
            category = self._validate_category(category)

        if status_value:
            status_value = self._validate_status(status_value)

        if role == RoleCode.STUDENT.value:
            student = self._get_student(current_user)

            items, total = self.repository.list_student_materials(
                student_id=student.id,
                offset=offset,
                limit=page_size,
                search=search,
                category=category,
            )

        elif role == RoleCode.FACULTY.value:
            faculty = self._get_faculty(current_user)

            batch_ids = (
                self.repository.get_assigned_faculty_batch_ids(
                    faculty.id
                )
            )

            items, total = self.repository.list_materials(
                offset=offset,
                limit=page_size,
                search=search,
                category=category,
                status=status_value,
                batch_ids=batch_ids,
            )

        elif self._is_admin(current_user):
            items, total = self.repository.list_materials(
                offset=offset,
                limit=page_size,
                search=search,
                category=category,
                status=status_value,
            )

        elif role == RoleCode.COLLEGE_FACULTY.value:
            items, total = self.repository.list_materials(
                offset=offset,
                limit=page_size,
                search=search,
                category=category,
                status="PUBLISHED",
            )

        else:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to view study materials.",
            )

        student_submissions_map: dict[UUID, list[AssignmentSubmission]] = {}
        submission_counts_map: dict[UUID, int] = {}
        is_student = role == RoleCode.STUDENT.value

        assignment_ids = [
            item.id for item in items if item.category == "ASSIGNMENTS"
        ]

        if is_student:
            student = self._get_student(current_user)
            if assignment_ids:
                student_submissions_map = (
                    self.repository.get_student_submissions_map(
                        student.id,
                        assignment_ids,
                    )
                )
        elif assignment_ids:
            submission_counts_map = (
                self.repository.get_assignment_submission_counts_map(
                    assignment_ids
                )
            )

        return {
            "items": [
                self._material_response(
                    item,
                    student_attempts=student_submissions_map.get(item.id),
                    is_student=is_student,
                    submission_count=submission_counts_map.get(item.id, 0),
                )
                for item in items
            ],
            "total": total,
            "page": page,
            "page_size": page_size,
        }

    def get_material_detail(
        self,
        material_id: UUID,
        current_user: User,
    ):
        material = self.get_material(material_id, current_user)
        role = self._role(current_user)
        is_student = role == RoleCode.STUDENT.value
        student_attempts = None
        submission_count = 0

        if material.category == "ASSIGNMENTS":
            if is_student:
                student = self._get_student(current_user)
                student_attempts = (
                    self.repository.get_student_assignment_submissions(
                        material.id,
                        student.id,
                    )
                )
            else:
                submission_count = (
                    self.repository.get_assignment_submission_counts_map(
                        [material.id]
                    ).get(material.id, 0)
                )

        return self._material_response(
            material,
            student_attempts=student_attempts,
            is_student=is_student,
            submission_count=submission_count,
        )

    # ---------------------------------------------------------
    # GET MATERIAL
    # ---------------------------------------------------------

    def get_material(
        self,
        material_id: UUID,
        current_user: User,
    ):
        material = self.repository.get_material_by_id(
            material_id
        )

        if material is None:
            raise HTTPException(
                status_code=404,
                detail="Study material not found.",
            )

        role = self._role(current_user)

        if self._is_admin(current_user):
            return material

        if role == RoleCode.FACULTY.value:
            faculty = self._get_faculty(current_user)

            accessible = self.repository.get_material_for_faculty(
                material_id,
                faculty.id,
            )

            if accessible is None:
                raise HTTPException(
                    status_code=403,
                    detail="This material is not in your assigned batches.",
                )

            return accessible

        if role == RoleCode.STUDENT.value:
            student = self._get_student(current_user)

            student_batches = set(
                self.repository.get_active_student_batch_ids(
                    student.id
                )
            )

            material_batches = {
                batch.id for batch in material.batches
            }

            if (
                material.status != "PUBLISHED"
                or not student_batches.intersection(material_batches)
            ):
                raise HTTPException(
                    status_code=403,
                    detail="You cannot access this study material.",
                )

            return material

        if role == RoleCode.COLLEGE_FACULTY.value:
            if material.status != "PUBLISHED":
                raise HTTPException(
                    status_code=403,
                    detail="Only published materials are available.",
                )

            return material

        raise HTTPException(
            status_code=403,
            detail="You are not authorized to access this material.",
        )

    # ---------------------------------------------------------
    # UPDATE MATERIAL
    # ---------------------------------------------------------

    def update_material(
        self,
        material_id: UUID,
        payload,
        current_user: User,
    ):
        payload_data = self._payload_to_dict(payload)

        material = self.repository.get_material_by_id(
            material_id
        )

        if material is None:
            raise HTTPException(
                status_code=404,
                detail="Study material not found.",
            )

        role = self._role(current_user)

        if self._is_admin(current_user):
            pass

        elif role == RoleCode.FACULTY.value:
            faculty = self._get_faculty(current_user)

            material = self.repository.get_material_for_faculty(
                material_id,
                faculty.id,
            )

            if (
                material is None
                or material.uploaded_by != current_user.id
            ):
                raise HTTPException(
                    status_code=403,
                    detail="You can update only your own materials in assigned batches.",
                )

        else:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to update study materials.",
            )

        try:
            old_title = material.title
            old_description = material.description
            old_subject = material.subject
            old_topic = material.topic
            old_category = material.category
            old_deadline = self._ensure_tz_aware(material.submission_deadline)
            old_batch_ids = {b.id for b in material.batches}

            if payload_data.get("title") is not None:
                title = payload_data["title"]

                if not isinstance(title, str) or not title.strip():
                    raise HTTPException(
                        status_code=400,
                        detail="Study material title cannot be empty.",
                    )

                material.title = title.strip()

            if "description" in payload_data:
                material.description = payload_data["description"]

            if "subject" in payload_data:
                material.subject = payload_data["subject"]

            if "topic" in payload_data:
                material.topic = payload_data["topic"]

            if payload_data.get("category") is not None:
                material.category = self._validate_category(
                    payload_data["category"]
                )

            self._apply_assignment_fields(
                material,
                payload_data,
                material.category,
                is_create=False,
            )

            batch_ids = payload_data.get("batch_ids")

            if batch_ids is not None:
                self._validate_batch_access(
                    batch_ids,
                    current_user,
                )

                self.repository.set_material_batches(
                    material,
                    batch_ids,
                )

            self.repository.update_material(material)
            self.db.flush()

            if material.status == "PUBLISHED":
                target_batches = (
                    list(batch_ids)
                    if batch_ids is not None
                    else [b.id for b in material.batches]
                )
                is_assignment = material.category == "ASSIGNMENTS"
                new_deadline = self._ensure_tz_aware(material.submission_deadline)
                stamp = int(datetime.now(timezone.utc).timestamp())

                content_changed = (
                    material.title != old_title
                    or material.description != old_description
                    or material.subject != old_subject
                    or material.topic != old_topic
                    or material.category != old_category
                )
                deadline_changed = is_assignment and new_deadline != old_deadline

                if deadline_changed:
                    deadline_str = (
                        new_deadline.strftime("%d %b %Y, %I:%M %p UTC")
                        if new_deadline
                        else "Removed"
                    )
                    self._notify_students_sm(
                        material,
                        target_batches,
                        event_type="DEADLINE_CHANGED",
                        title=f"Assignment Deadline Updated: {material.title}",
                        message=f"New deadline: {deadline_str}",
                        dedup_prefix=f"deadline:{material.id}:{stamp}",
                        actor_user_id=current_user.id,
                    )

                if content_changed:
                    self._notify_students_sm(
                        material,
                        target_batches,
                        event_type="MATERIAL_UPDATED",
                        title=(
                            f"Assignment Updated: {material.title}"
                            if is_assignment
                            else f"Study Material Updated: {material.title}"
                        ),
                        message=material.description or f"{material.title} details have been updated.",
                        dedup_prefix=f"upd:{material.id}:{stamp}",
                        actor_user_id=current_user.id,
                    )

                added_batches = (
                    [bid for bid in batch_ids if bid not in old_batch_ids]
                    if batch_ids
                    else []
                )
                if added_batches:
                    StudentNotificationService.notify_students_for_batches(
                        self.db,
                        added_batches,
                        module_slug="study-materials",
                        notification_type="ASSIGNMENT" if is_assignment else "UPLOAD",
                        title=(
                            f"New Assignment: {material.title}"
                            if is_assignment
                            else f"New Study Material: {material.title}"
                        ),
                        message=material.description or f"{material.title} is now available.",
                        reference_id=material.id,
                        reference_type="STUDY_MATERIAL",
                        exclude_user_id=current_user.id,
                    )
                    self._notify_students_sm(
                        material,
                        added_batches,
                        event_type="ASSIGNMENT_PUBLISHED" if is_assignment else "MATERIAL_PUBLISHED",
                        title=(
                            f"New Assignment: {material.title}"
                            if is_assignment
                            else f"New Study Material: {material.title}"
                        ),
                        message=material.description or f"{material.title} is now available.",
                        dedup_prefix=f"pub:{material.id}:{int((material.published_at or datetime.now(timezone.utc)).timestamp())}",
                        actor_user_id=current_user.id,
                    )

            self.db.commit()
            self.db.refresh(material)

            material = self.repository.get_material_by_id(
                material.id
            )

            return self._material_response(material)

        except Exception:
            self.db.rollback()
            raise

    def replace_material_file(
        self,
        material_id: UUID,
        file_data: dict,
        current_user: User,
    ):
        material = self.repository.get_material_by_id(material_id)
        if material is None:
            raise HTTPException(
                status_code=404,
                detail="Study material not found.",
            )

        role = self._role(current_user)
        if self._is_admin(current_user):
            pass
        elif role == RoleCode.FACULTY.value:
            faculty = self._get_faculty(current_user)
            accessible = self.repository.get_material_for_faculty(
                material_id,
                faculty.id,
            )
            if accessible is None or material.uploaded_by != current_user.id:
                raise HTTPException(
                    status_code=403,
                    detail="You can update only your own materials in assigned batches.",
                )
        else:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to replace material files.",
            )

        old_path = Path(material.storage_path).resolve()

        try:
            material.original_filename = file_data["original_filename"]
            material.stored_filename = file_data["stored_filename"]
            material.storage_path = file_data["storage_path"]
            material.content_type = file_data.get("content_type")
            material.file_extension = file_data["file_extension"]
            material.file_size = file_data["file_size"]

            self.repository.update_material(material)
            self.db.flush()

            if material.status == "PUBLISHED":
                is_assignment = material.category == "ASSIGNMENTS"
                stamp = int(datetime.now(timezone.utc).timestamp())
                self._notify_students_sm(
                    material,
                    [b.id for b in material.batches],
                    event_type="MATERIAL_UPDATED",
                    title=(
                        f"Assignment File Replaced: {material.title}"
                        if is_assignment
                        else f"Study Material Replaced: {material.title}"
                    ),
                    message=f"Updated file uploaded: {material.original_filename}",
                    dedup_prefix=f"file:{material.id}:{stamp}",
                    actor_user_id=current_user.id,
                )

            self.db.commit()
            if old_path.is_file() and old_path != Path(file_data["storage_path"]).resolve():
                old_path.unlink(missing_ok=True)

            updated = self.repository.get_material_by_id(material.id)
            return self._material_response(updated)
        except Exception:
            self.db.rollback()
            raise

    # ---------------------------------------------------------
    # UPDATE STATUS / PUBLISH / ARCHIVE
    # ---------------------------------------------------------

    def update_status(
        self,
        material_id: UUID,
        new_status: str,
        current_user: User,
    ):
        material = self.repository.get_material_by_id(
            material_id
        )

        if material is None:
            raise HTTPException(
                status_code=404,
                detail="Study material not found.",
            )

        role = self._role(current_user)

        if self._is_admin(current_user):
            pass

        elif role == RoleCode.FACULTY.value:
            faculty = self._get_faculty(current_user)

            material = self.repository.get_material_for_faculty(
                material_id,
                faculty.id,
            )

            if (
                material is None
                or material.uploaded_by != current_user.id
            ):
                raise HTTPException(
                    status_code=403,
                    detail="You can manage only your own materials.",
                )

        else:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to change material status.",
            )

        new_status = self._validate_status(new_status)

        try:
            material.status = new_status

            if new_status == "PUBLISHED":
                material.published_at = datetime.now(timezone.utc)
                self.db.flush()
                is_assignment = material.category == "ASSIGNMENTS"
                target_batches = [batch.id for batch in material.batches]
                notif_title = (
                    f"New Assignment: {material.title}"
                    if is_assignment
                    else f"New Study Material: {material.title}"
                )
                notif_msg = material.description or f"{material.title} has been published."

                StudentNotificationService.notify_students_for_batches(
                    self.db,
                    target_batches,
                    module_slug="study-materials",
                    notification_type="ASSIGNMENT" if is_assignment else "UPLOAD",
                    title=notif_title,
                    message=notif_msg,
                    reference_id=material.id,
                    reference_type="STUDY_MATERIAL",
                    exclude_user_id=current_user.id,
                )
                self._notify_students_sm(
                    material,
                    target_batches,
                    event_type=(
                        "ASSIGNMENT_PUBLISHED"
                        if is_assignment
                        else "MATERIAL_PUBLISHED"
                    ),
                    title=notif_title,
                    message=notif_msg,
                    dedup_prefix=f"pub:{material.id}:{int(material.published_at.timestamp())}",
                    actor_user_id=current_user.id,
                )

            self.db.commit()
            self.db.refresh(material)

            updated_material = self.repository.get_material_by_id(
                material.id
            )

            return self._material_response(updated_material)

        except Exception:
            self.db.rollback()
            raise

    # ---------------------------------------------------------
    # DOWNLOAD AUTHORIZATION
    # ---------------------------------------------------------

    def get_download_material(
        self,
        material_id: UUID,
        current_user: User,
    ):
        material = self.get_material(
            material_id,
            current_user,
        )

        file_path = Path(material.storage_path).resolve()

        if not file_path.is_file():
            raise HTTPException(
                status_code=404,
                detail="Study material file is missing.",
            )

        try:
            self.repository.increment_download_count(material)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

        return material, file_path

    # ---------------------------------------------------------
    # DELETE MATERIAL
    # ---------------------------------------------------------

    def delete_material(
        self,
        material_id: UUID,
        current_user: User,
    ):
        material = self.repository.get_material_by_id(
            material_id
        )

        if material is None:
            raise HTTPException(
                status_code=404,
                detail="Study material not found.",
            )

        role = self._role(current_user)

        if self._is_admin(current_user):
            pass

        elif role == RoleCode.FACULTY.value:
            faculty = self._get_faculty(current_user)

            accessible = self.repository.get_material_for_faculty(
                material_id,
                faculty.id,
            )

            if (
                accessible is None
                or material.uploaded_by != current_user.id
            ):
                raise HTTPException(
                    status_code=403,
                    detail="You can delete only your own materials.",
                )

        else:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to delete study materials.",
            )

        file_path = Path(material.storage_path).resolve()
        submission_file_paths: list[Path] = []
        if material.category == "ASSIGNMENTS":
            submissions = self.repository.get_all_submissions_for_material(material.id)
            for sub in submissions:
                for sub_file in (sub.files or []):
                    submission_file_paths.append(Path(sub_file.storage_path).resolve())

        try:
            self.repository.delete_material(material)
            self.db.commit()

            if file_path.is_file():
                file_path.unlink(missing_ok=True)
            for sub_path in submission_file_paths:
                if sub_path.is_file():
                    sub_path.unlink(missing_ok=True)

            return {
                "message": "Study material deleted successfully."
            }

        except Exception:
            self.db.rollback()
            raise

    # ---------------------------------------------------------
    # ASSIGNMENT SUBMISSIONS (STUDENT)
    # ---------------------------------------------------------

    def _get_student_accessible_assignment(
        self,
        material_id: UUID,
        current_user: User,
    ):
        student = self._get_student(current_user)
        material = self.get_material(material_id, current_user)

        if material.category != "ASSIGNMENTS":
            raise HTTPException(
                status_code=400,
                detail="Submissions are only supported for assignment materials.",
            )

        return student, material

    def validate_student_submission_eligibility(
        self,
        material_id: UUID,
        current_user: User,
    ):
        student, material = self._get_student_accessible_assignment(
            material_id,
            current_user,
        )
        latest = self.repository.get_latest_student_assignment_submission(
            material.id,
            student.id,
        )
        now = datetime.now(timezone.utc)
        can_submit, reason = self._evaluate_submit_eligibility(
            material,
            latest,
            now,
        )
        if not can_submit:
            raise HTTPException(
                status_code=400,
                detail=reason or "Cannot submit this assignment.",
            )
        return student, material, latest, now

    def create_student_submission(
        self,
        material_id: UUID,
        files_data: list[dict],
        comments: str | None,
        current_user: User,
    ) -> dict:
        if not files_data:
            raise HTTPException(
                status_code=400,
                detail="Please attach at least one file to submit your assignment.",
            )

        student, material, latest, now = self.validate_student_submission_eligibility(
            material_id,
            current_user,
        )

        deadline = self._ensure_tz_aware(material.submission_deadline)
        is_late = bool(deadline is not None and now > deadline)
        attempt_number = (latest.attempt_number + 1) if latest is not None else 1

        submission = AssignmentSubmission(
            assignment_id=material.id,
            student_id=student.id,
            attempt_number=attempt_number,
            submission_comments=(comments.strip() if comments and comments.strip() else None),
            submission_status="SUBMITTED",
            submitted_at=now,
            is_late=is_late,
        )

        for file_data in files_data:
            submission.files.append(
                AssignmentSubmissionFile(
                    original_filename=file_data["original_filename"],
                    stored_filename=file_data["stored_filename"],
                    storage_path=file_data["storage_path"],
                    file_extension=file_data["file_extension"],
                    file_size=file_data["file_size"],
                    mime_type=file_data.get("mime_type"),
                )
            )

        try:
            self.repository.create_submission(submission)
            student_name = current_user.full_name or "Student"
            file_count = len(files_data)
            is_resubmission = attempt_number > 1
            sub_event = (
                "STUDENT_RESUBMITTED" if is_resubmission else "STUDENT_SUBMITTED"
            )
            sub_title = (
                f"Assignment Resubmitted: {material.title}"
                if is_resubmission
                else f"New Submission: {material.title}"
            )
            sub_msg = (
                f"{student_name} submitted Attempt #{attempt_number} ({file_count} file(s))"
                + (f" — \"{comments.strip()[:120]}\"" if comments and comments.strip() else "")
            )
            self._notify_faculty_sm(
                material,
                student.id,
                submission,
                event_type=sub_event,
                title=sub_title,
                message=sub_msg,
                dedup_key=f"sub:{submission.id}",
                actor_user_id=current_user.id,
            )

            self.db.commit()
            self.db.refresh(submission)
            created = self.repository.get_submission_by_id(submission.id)
            if created is None:
                raise HTTPException(
                    status_code=500,
                    detail="Submission was saved but could not be retrieved.",
                )
            return self._submission_response(created, include_draft=False)
        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=409,
                detail="Duplicate submission detected. Please refresh and check your submission status.",
            )
        except Exception:
            self.db.rollback()
            raise

    def validate_add_files_eligibility(
        self,
        material_id: UUID,
        submission_id: UUID,
        current_user: User,
    ):
        student, material = self._get_student_accessible_assignment(
            material_id,
            current_user,
        )
        submission = self.repository.get_submission_by_id(submission_id)
        if (
            submission is None
            or submission.assignment_id != material.id
            or submission.student_id != student.id
        ):
            raise HTTPException(
                status_code=404,
                detail="Assignment submission not found.",
            )
        if submission.submission_status not in ("SUBMITTED", "UNDER_REVIEW"):
            raise HTTPException(
                status_code=400,
                detail="Additional files can only be added while the submission is awaiting checking.",
            )
        deadline = self._ensure_tz_aware(material.submission_deadline)
        now = datetime.now(timezone.utc)
        if deadline is not None and now > deadline and not bool(material.allow_late_submission):
            raise HTTPException(
                status_code=400,
                detail="Submission deadline has passed and late submissions are disabled.",
            )
        return student, material, submission

    def add_submission_files(
        self,
        material_id: UUID,
        submission_id: UUID,
        files_data: list[dict],
        current_user: User,
    ) -> dict:
        if not files_data:
            raise HTTPException(
                status_code=400,
                detail="Please attach at least one file.",
            )
        student, material, submission = self.validate_add_files_eligibility(
            material_id,
            submission_id,
            current_user,
        )
        existing_count = len(submission.files or [])
        if existing_count + len(files_data) > 10:
            raise HTTPException(
                status_code=400,
                detail="A submission attempt can have at most 10 files.",
            )
        for file_data in files_data:
            submission.files.append(
                AssignmentSubmissionFile(
                    original_filename=file_data["original_filename"],
                    stored_filename=file_data["stored_filename"],
                    storage_path=file_data["storage_path"],
                    file_extension=file_data["file_extension"],
                    file_size=file_data["file_size"],
                    mime_type=file_data.get("mime_type"),
                )
            )
        try:
            self.db.add(submission)
            self.db.flush()
            stamp = int(datetime.now(timezone.utc).timestamp())
            self._notify_faculty_sm(
                material,
                student.id,
                submission,
                event_type="STUDENT_FILES_ADDED",
                title=f"Additional File Uploaded: {material.title}",
                message=f"{current_user.full_name or 'Student'} uploaded {len(files_data)} more file(s) to Attempt #{submission.attempt_number}.",
                dedup_key=f"addfiles:{submission.id}:{stamp}",
                actor_user_id=current_user.id,
            )
            self.db.commit()
            updated = self.repository.get_submission_by_id(submission.id)
            return self._submission_response(updated, include_draft=False)
        except Exception:
            self.db.rollback()
            raise

    def add_submission_comment(
        self,
        material_id: UUID,
        submission_id: UUID,
        comment: str,
        current_user: User,
    ) -> dict:
        student, material = self._get_student_accessible_assignment(
            material_id,
            current_user,
        )
        submission = self.repository.get_submission_by_id(submission_id)
        if (
            submission is None
            or submission.assignment_id != material.id
            or submission.student_id != student.id
        ):
            raise HTTPException(
                status_code=404,
                detail="Assignment submission not found.",
            )
        clean_comment = comment.strip()
        if not clean_comment:
            raise HTTPException(
                status_code=400,
                detail="Comment cannot be empty.",
            )
        submission.submission_comments = (
            f"{submission.submission_comments}\n\n[Clarification]: {clean_comment}"
            if submission.submission_comments
            else clean_comment
        )
        try:
            self.db.add(submission)
            self.db.flush()
            stamp = int(datetime.now(timezone.utc).timestamp())
            self._notify_faculty_sm(
                material,
                student.id,
                submission,
                event_type="STUDENT_COMMENTED",
                title=f"Student Clarification: {material.title}",
                message=f"{current_user.full_name or 'Student'} commented on Attempt #{submission.attempt_number}: \"{clean_comment[:160]}\"",
                dedup_key=f"comment:{submission.id}:{stamp}",
                actor_user_id=current_user.id,
            )
            self.db.commit()
            updated = self.repository.get_submission_by_id(submission.id)
            return self._submission_response(updated, include_draft=False)
        except Exception:
            self.db.rollback()
            raise

    def get_student_submission_history(
        self,
        material_id: UUID,
        current_user: User,
    ) -> dict:
        student, material = self._get_student_accessible_assignment(
            material_id,
            current_user,
        )
        attempts = self.repository.get_student_assignment_submissions(
            material.id,
            student.id,
        )
        latest = attempts[0] if attempts else None
        can_submit, block_reason = self._evaluate_submit_eligibility(
            material,
            latest,
        )
        return {
            "assignment": self._material_response(
                material,
                student_attempts=attempts,
                is_student=True,
            ),
            "can_submit": can_submit,
            "submission_block_reason": block_reason,
            "attempts": [
                self._submission_response(sub, include_draft=False)
                for sub in attempts
            ],
        }

    # ---------------------------------------------------------
    # ASSIGNMENT SUBMISSIONS (FACULTY / ADMIN)
    # ---------------------------------------------------------

    def _authorize_faculty_or_admin_for_material(
        self,
        material_id: UUID,
        current_user: User,
    ) -> tuple[StudyMaterial, list[UUID]]:
        material = self.repository.get_material_by_id(material_id)
        if material is None:
            raise HTTPException(
                status_code=404,
                detail="Study material not found.",
            )
        if material.category != "ASSIGNMENTS":
            raise HTTPException(
                status_code=400,
                detail="This resource is not an assignment.",
            )

        material_batch_ids = [batch.id for batch in material.batches]

        if self._is_admin(current_user):
            return material, material_batch_ids

        role = self._role(current_user)
        if role != RoleCode.FACULTY.value:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to manage assignment submissions.",
            )

        faculty = self._get_faculty(current_user)
        faculty_batch_ids = set(
            self.repository.get_assigned_faculty_batch_ids(faculty.id)
        )
        authorized_batches = [
            bid for bid in material_batch_ids if bid in faculty_batch_ids
        ]
        if not authorized_batches:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to view submissions for this assignment.",
            )

        return material, authorized_batches

    def get_faculty_submissions_overview(
        self,
        material_id: UUID,
        current_user: User,
        search: str | None = None,
        status_filter: str | None = None,
        batch_id: UUID | None = None,
        submitted_date: str | None = None,
    ) -> dict:
        material, authorized_batch_ids = (
            self._authorize_faculty_or_admin_for_material(
                material_id,
                current_user,
            )
        )

        if batch_id is not None and batch_id not in set(authorized_batch_ids):
            raise HTTPException(
                status_code=403,
                detail="You cannot filter submissions for an unauthorized batch.",
            )

        roster_batch_ids = [batch_id] if batch_id is not None else authorized_batch_ids
        assigned_rows = self.repository.get_assigned_students_for_batches(
            roster_batch_ids
        )
        all_submissions = self.repository.get_all_submissions_for_material(
            material.id
        )

        submissions_by_student: dict[UUID, list[AssignmentSubmission]] = {}
        for sub in all_submissions:
            submissions_by_student.setdefault(sub.student_id, []).append(sub)

        # Deduplicate students who may have multiple enrollments across selected batches
        roster_entries: list[tuple[UUID, str | None, str, str | None, str | None, UUID, str]] = []
        seen_students: set[UUID] = set()
        for student, user, batch in assigned_rows:
            if student.id in seen_students:
                continue
            seen_students.add(student.id)
            roster_entries.append(
                (
                    student.id,
                    student.student_code,
                    user.full_name,
                    user.email,
                    student.profile_photo_url,
                    batch.id,
                    batch.name,
                )
            )

        total_assigned = len(roster_entries)
        total_submitted = 0
        not_submitted = 0
        under_review = 0
        evaluated = 0
        late_submissions = 0
        resubmission_required = 0

        full_items: list[dict] = []
        for student_id, student_code, student_name, student_email, student_pic, b_id, b_name in roster_entries:
            attempts = submissions_by_student.get(student_id, [])
            latest = attempts[0] if attempts else None

            if latest is None:
                not_submitted += 1
                item_status = "NOT_SUBMITTED"
                display_status = "Not Submitted"
                item = {
                    "student_id": student_id,
                    "student_code": student_code,
                    "student_name": student_name,
                    "student_email": student_email,
                    "student_profile_pic_url": student_pic,
                    "profile_photo_url": student_pic,
                    "profile_pic_url": student_pic,
                    "batch_id": b_id,
                    "batch_name": b_name,
                    "latest_submission_id": None,
                    "attempt_number": None,
                    "total_attempts": 0,
                    "status": item_status,
                    "display_status": display_status,
                    "submitted_at": None,
                    "is_late": False,
                    "marks_obtained": None,
                    "faculty_feedback": None,
                    "is_evaluation_draft": False,
                    "draft_marks_obtained": None,
                    "draft_faculty_feedback": None,
                    "evaluated_at": None,
                    "submission_comments": None,
                    "files": [],
                    "attempts": [],
                }
            else:
                total_submitted += 1
                if latest.is_late:
                    late_submissions += 1
                if latest.submission_status == "UNDER_REVIEW":
                    under_review += 1
                elif latest.submission_status == "EVALUATED":
                    evaluated += 1
                elif latest.submission_status == "RESUBMISSION_REQUIRED":
                    resubmission_required += 1

                item = {
                    "student_id": student_id,
                    "student_code": student_code,
                    "student_name": student_name,
                    "student_email": student_email,
                    "student_profile_pic_url": student_pic,
                    "profile_photo_url": student_pic,
                    "profile_pic_url": student_pic,
                    "batch_id": b_id,
                    "batch_name": b_name,
                    "latest_submission_id": latest.id,
                    "attempt_number": latest.attempt_number,
                    "total_attempts": len(attempts),
                    "status": latest.submission_status,
                    "display_status": self._format_display_status(
                        latest.submission_status,
                        bool(latest.is_late),
                    ),
                    "submitted_at": latest.submitted_at,
                    "is_late": bool(latest.is_late),
                    "marks_obtained": (
                        float(latest.marks_obtained)
                        if latest.marks_obtained is not None
                        else None
                    ),
                    "faculty_feedback": latest.faculty_feedback,
                    "is_evaluation_draft": bool(latest.is_evaluation_draft),
                    "draft_marks_obtained": (
                        float(latest.draft_marks_obtained)
                        if latest.draft_marks_obtained is not None
                        else None
                    ),
                    "draft_faculty_feedback": latest.draft_faculty_feedback,
                    "evaluated_at": latest.evaluated_at,
                    "submission_comments": latest.submission_comments,
                    "files": [
                        self._submission_file_response(file_obj)
                        for file_obj in (latest.files or [])
                    ],
                    "attempts": [
                        self._submission_response(att, include_draft=True)
                        for att in attempts
                    ],
                }
            full_items.append(item)

        filtered_items = full_items
        if search and search.strip():
            term = search.strip().lower()
            filtered_items = [
                item
                for item in filtered_items
                if term in (item["student_name"] or "").lower()
                or term in (item["student_code"] or "").lower()
                or term in (item["student_email"] or "").lower()
            ]

        if status_filter and status_filter.strip() and status_filter.upper() != "ALL":
            normalized_status = status_filter.strip().upper()
            if normalized_status == "LATE":
                filtered_items = [
                    item for item in filtered_items if item["is_late"]
                ]
            else:
                filtered_items = [
                    item for item in filtered_items if item["status"] == normalized_status
                ]

        if submitted_date and submitted_date.strip():
            target_date = submitted_date.strip()
            filtered_items = [
                item
                for item in filtered_items
                if item["submitted_at"] is not None
                and item["submitted_at"].date().isoformat() == target_date
            ]

        authorized_batch_set = set(authorized_batch_ids)
        batch_options = [
            {"id": batch.id, "name": batch.name}
            for batch in material.batches
            if batch.id in authorized_batch_set
        ]

        return {
            "assignment": self._material_response(
                material,
                submission_count=total_submitted,
            ),
            "summary": {
                "total_assigned": total_assigned,
                "total_submitted": total_submitted,
                "not_submitted": not_submitted,
                "under_review": under_review,
                "evaluated": evaluated,
                "late_submissions": late_submissions,
                "resubmission_required": resubmission_required,
            },
            "batches": batch_options,
            "items": filtered_items,
        }

    def evaluate_submission(
        self,
        material_id: UUID,
        submission_id: UUID,
        payload,
        current_user: User,
    ) -> dict:
        material, authorized_batch_ids = (
            self._authorize_faculty_or_admin_for_material(
                material_id,
                current_user,
            )
        )
        submission = self.repository.get_submission_by_id(submission_id)
        if submission is None or submission.assignment_id != material.id:
            raise HTTPException(
                status_code=404,
                detail="Assignment submission not found.",
            )

        if not self._is_admin(current_user):
            student_batches = set(
                self.repository.get_active_student_batch_ids(submission.student_id)
            )
            if not student_batches.intersection(set(authorized_batch_ids)):
                raise HTTPException(
                    status_code=403,
                    detail="You are not authorized to evaluate this student's submission.",
                )

        action = (payload.action or "").strip().upper()
        if action not in EVALUATION_ACTIONS:
            raise HTTPException(
                status_code=400,
                detail="Invalid evaluation action.",
            )

        marks = payload.marks_obtained
        feedback = (
            payload.faculty_feedback.strip()
            if payload.faculty_feedback and payload.faculty_feedback.strip()
            else None
        )

        if (
            marks is not None
            and material.max_marks is not None
            and float(marks) > float(material.max_marks)
        ):
            raise HTTPException(
                status_code=400,
                detail=f"Marks obtained cannot exceed maximum marks ({material.max_marks}).",
            )

        now = datetime.now(timezone.utc)
        notify_payload: tuple[str, str, str, UUID, str] | None = None

        if action == "SAVE_DRAFT":
            submission.is_evaluation_draft = True
            submission.draft_marks_obtained = marks
            submission.draft_faculty_feedback = feedback
            if submission.submission_status == "SUBMITTED":
                submission.submission_status = "UNDER_REVIEW"

        elif action == "UNDER_REVIEW":
            submission.submission_status = "UNDER_REVIEW"
            if marks is not None or feedback is not None:
                submission.is_evaluation_draft = True
                submission.draft_marks_obtained = marks
                submission.draft_faculty_feedback = feedback

        elif action == "PUBLISH_EVALUATION":
            final_marks = (
                marks
                if marks is not None
                else (
                    float(submission.draft_marks_obtained)
                    if submission.draft_marks_obtained is not None
                    else None
                )
            )
            final_feedback = (
                feedback
                if feedback is not None
                else submission.draft_faculty_feedback
            )
            if final_marks is None:
                raise HTTPException(
                    status_code=400,
                    detail="Marks obtained are required when publishing evaluation.",
                )
            if (
                material.max_marks is not None
                and float(final_marks) > float(material.max_marks)
            ):
                raise HTTPException(
                    status_code=400,
                    detail=f"Marks obtained cannot exceed maximum marks ({material.max_marks}).",
                )

            was_already_checked = submission.submission_status == "EVALUATED"
            submission.submission_status = "EVALUATED"
            submission.marks_obtained = final_marks
            submission.faculty_feedback = final_feedback
            submission.is_evaluation_draft = False
            submission.draft_marks_obtained = None
            submission.draft_faculty_feedback = None
            submission.evaluated_by = current_user.id
            submission.evaluated_at = now
            submission.resubmission_requested = False

            max_label = (
                f"/{int(material.max_marks) if float(material.max_marks).is_integer() else material.max_marks}"
                if material.max_marks is not None
                else ""
            )
            notify_payload = (
                "FEEDBACK_ADDED" if was_already_checked else "EVALUATION",
                (
                    f"Feedback Updated: {material.title}"
                    if was_already_checked
                    else f"Assignment Checked: {material.title}"
                ),
                f"Score: {final_marks}{max_label}"
                + (f" — {final_feedback}" if final_feedback else ""),
                submission.id,
                "ASSIGNMENT_SUBMISSION",
            )

        elif action == "REQUEST_RESUBMISSION":
            final_feedback = (
                feedback
                if feedback is not None
                else submission.draft_faculty_feedback
            )
            if not final_feedback:
                raise HTTPException(
                    status_code=400,
                    detail="Please provide feedback explaining what needs to be resubmitted.",
                )
            submission.submission_status = "RESUBMISSION_REQUIRED"
            submission.faculty_feedback = final_feedback
            submission.marks_obtained = marks
            submission.is_evaluation_draft = False
            submission.draft_marks_obtained = None
            submission.draft_faculty_feedback = None
            submission.evaluated_by = current_user.id
            submission.evaluated_at = now
            submission.resubmission_requested = True

            notify_payload = (
                "RESUBMISSION_REQUEST",
                f"Resubmission Requested: {material.title}",
                final_feedback,
                uuid5(NAMESPACE_DNS, f"resubmit:{submission.id}"),
                "ASSIGNMENT_SUBMISSION",
            )

        try:
            self.db.add(submission)
            self.db.flush()

            if notify_payload is not None:
                n_type, n_title, n_message, n_ref_id, n_ref_type = notify_payload
                StudentNotificationService.notify_student_ids(
                    self.db,
                    [submission.student_id],
                    module_slug="study-materials",
                    notification_type=n_type,
                    title=n_title,
                    message=n_message,
                    reference_id=n_ref_id,
                    reference_type=n_ref_type,
                    exclude_user_id=current_user.id,
                )
                if submission.student and submission.student.user_id:
                    sm_event = (
                        "FEEDBACK_ADDED"
                        if n_type == "FEEDBACK_ADDED"
                        else (
                            "SUBMISSION_CHECKED"
                            if action == "PUBLISH_EVALUATION"
                            else "RESUBMISSION_REQUESTED"
                        )
                    )
                    self._notify_single_student_sm(
                        material,
                        submission,
                        submission.student.user_id,
                        event_type=sm_event,
                        title=n_title,
                        message=n_message,
                        dedup_key=f"{sm_event.lower()}:{submission.id}:{int(now.timestamp())}",
                        actor_user_id=current_user.id,
                    )

            self.db.commit()
            self.db.refresh(submission)
            updated = self.repository.get_submission_by_id(submission.id)
            return self._submission_response(updated, include_draft=True)
        except Exception:
            self.db.rollback()
            raise

    def get_submission_file_download(
        self,
        submission_id: UUID,
        file_id: UUID,
        current_user: User,
    ):
        submission = self.repository.get_submission_by_id(submission_id)
        if submission is None:
            raise HTTPException(
                status_code=404,
                detail="Assignment submission not found.",
            )

        file_obj = self.repository.get_submission_file_by_id(
            submission_id,
            file_id,
        )
        if file_obj is None:
            raise HTTPException(
                status_code=404,
                detail="Submission file not found.",
            )

        material = submission.assignment
        role = self._role(current_user)

        if self._is_admin(current_user):
            pass
        elif role == RoleCode.STUDENT.value:
            student = self._get_student(current_user)
            if submission.student_id != student.id or material.status != "PUBLISHED":
                raise HTTPException(
                    status_code=403,
                    detail="You are not authorized to download this submission file.",
                )
        elif role == RoleCode.FACULTY.value:
            faculty = self._get_faculty(current_user)
            faculty_batch_ids = set(
                self.repository.get_assigned_faculty_batch_ids(faculty.id)
            )
            material_batch_ids = {batch.id for batch in material.batches}
            if not faculty_batch_ids.intersection(material_batch_ids):
                raise HTTPException(
                    status_code=403,
                    detail="You are not authorized to download this submission file.",
                )
        else:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to download this submission file.",
            )

        file_path = Path(file_obj.storage_path).resolve()
        if not file_path.is_file():
            raise HTTPException(
                status_code=404,
                detail="Submission file is missing on storage.",
            )

        return file_obj, file_path

    # ---------------------------------------------------------
    # STUDY MATERIAL NOTIFICATIONS API
    # ---------------------------------------------------------

    def get_notification_summary(self, current_user: User) -> dict:
        counts, total_unread = self.repository.get_notification_counts_by_category(
            current_user.id
        )
        return {
            "counts": counts,
            "total_unread": total_unread,
        }

    def list_notifications(
        self,
        current_user: User,
        *,
        category: str | None = None,
        unread_only: bool = False,
        limit: int = 50,
    ) -> dict:
        normalized_cat = None
        if category and category.strip():
            normalized_cat = category.strip().upper()
            if normalized_cat not in STUDY_MATERIAL_CATEGORIES:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid study material category.",
                )

        items = self.repository.list_user_notifications(
            current_user.id,
            category=normalized_cat,
            unread_only=unread_only,
            limit=max(1, min(limit, 100)),
        )
        counts, total_unread = self.repository.get_notification_counts_by_category(
            current_user.id
        )
        return {
            "items": items,
            "counts": counts,
            "total_unread": total_unread,
        }

    def mark_notifications_read(
        self,
        current_user: User,
        *,
        notification_id: UUID | None = None,
        material_id: UUID | None = None,
        category: str | None = None,
        mark_all: bool = False,
    ) -> dict:
        normalized_cat = None
        if category and category.strip():
            normalized_cat = category.strip().upper()
            if normalized_cat not in STUDY_MATERIAL_CATEGORIES:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid study material category.",
                )

        try:
            self.repository.mark_user_notifications_read(
                current_user.id,
                notification_id=notification_id,
                material_id=material_id,
                category=normalized_cat,
                mark_all=mark_all,
            )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

        return self.get_notification_summary(current_user)

    def get_student_assignment_progress(self, current_user: User) -> dict:
        self._get_student(current_user)
        return self.repository.get_student_assignment_progress(current_user.id)
