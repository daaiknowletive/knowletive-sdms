
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.models.identity import User
from app.models.study_material import StudyMaterial
from app.repositories.study_material_repository import (
    StudyMaterialRepository,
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
    # RESPONSE FORMATTER
    # ---------------------------------------------------------

    @staticmethod
    def _material_response(material: StudyMaterial):
        uploader = material.uploader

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

        return {
            "items": [
                self._material_response(item)
                for item in items
            ],
            "total": total,
            "page": page,
            "page_size": page_size,
        }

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

            if material.status == "PUBLISHED" and batch_ids:
                StudentNotificationService.notify_students_for_batches(
                    self.db,
                    batch_ids,
                    module_slug="study-materials",
                    notification_type="UPLOAD",
                    title=f"New Study Material: {material.title}",
                    message=material.description or f"{material.title} is now available.",
                    reference_id=material.id,
                    reference_type="STUDY_MATERIAL",
                    exclude_user_id=current_user.id,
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
                StudentNotificationService.notify_students_for_batches(
                    self.db,
                    [batch.id for batch in material.batches],
                    module_slug="study-materials",
                    notification_type="UPLOAD",
                    title=f"New Study Material: {material.title}",
                    message=material.description or f"{material.title} has been published.",
                    reference_id=material.id,
                    reference_type="STUDY_MATERIAL",
                    exclude_user_id=current_user.id,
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

        try:
            self.repository.delete_material(material)
            self.db.commit()

            if file_path.is_file():
                file_path.unlink(missing_ok=True)

            return {
                "message": "Study material deleted successfully."
            }

        except Exception:
            self.db.rollback()
            raise
