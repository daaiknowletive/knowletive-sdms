from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import time
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.config import settings
from app.core.roles import RoleCode
from app.models.identity import User
from app.models.organization import Batch
from app.models.people import Faculty, FacultyBatchAssignment, Student, StudentEnrollment
from app.models.video_resource import VideoResource
from app.schemas.video_resource import (
    DEFAULT_VIDEO_CATEGORIES,
    VideoBatchTag,
    VideoPreviewParseResponse,
    VideoResourceCreate,
    VideoResourceListResponse,
    VideoResourceResponse,
    VideoResourceUpdate,
    VideoStudentTag,
    VideoStudentTargetOption,
    VideoTargetOptionsResponse,
)
from app.utils.image_upload import process_uploaded_image_to_webp
from app.utils.video_url import parse_video_url, validate_thumbnail_url


NEW_VIDEO_WINDOW_DAYS = 7


class VideoResourceService:
    """Service layer for faculty/admin video posting and student feed delivery."""

    def __init__(self, db: Session):
        self.db = db

    @staticmethod
    def _role(user: User) -> str:
        if user.role is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User role is not configured.",
            )
        return user.role.code.upper()

    @classmethod
    def _is_admin(cls, user: User) -> bool:
        return cls._role(user) in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }

    @classmethod
    def _require_writer(cls, user: User) -> str:
        role = cls._role(user)
        if role not in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
            RoleCode.FACULTY.value,
        }:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only faculty or administrators can manage video resources.",
            )
        return role

    def _get_faculty_assigned_batch_ids(self, user_id: UUID) -> set[UUID]:
        today = date.today()
        faculty = (
            self.db.query(Faculty)
            .filter(Faculty.user_id == user_id, Faculty.is_active.is_(True))
            .first()
        )
        if faculty is None:
            return set()

        rows = (
            self.db.query(FacultyBatchAssignment.batch_id)
            .join(Batch, Batch.id == FacultyBatchAssignment.batch_id)
            .filter(
                FacultyBatchAssignment.faculty_id == faculty.id,
                FacultyBatchAssignment.is_active.is_(True),
                Batch.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= today)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= today)
                ),
            )
            .all()
        )
        return {row[0] for row in rows}

    def _get_student_and_batch_ids(self, user: User) -> tuple[Student, set[UUID]]:
        if self._role(user) != RoleCode.STUDENT.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only active students can access student video resources.",
            )

        student = (
            self.db.query(Student)
            .filter(Student.user_id == user.id, Student.status == "ACTIVE")
            .first()
        )
        if student is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Active student profile not found.",
            )

        today = date.today()
        rows = (
            self.db.query(StudentEnrollment.batch_id)
            .join(Batch, Batch.id == StudentEnrollment.batch_id)
            .filter(
                StudentEnrollment.student_id == student.id,
                StudentEnrollment.status == "ACTIVE",
                Batch.is_active.is_(True),
                (
                    StudentEnrollment.start_date.is_(None)
                    | (StudentEnrollment.start_date <= today)
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (StudentEnrollment.end_date >= today)
                ),
            )
            .all()
        )
        return student, {row[0] for row in rows}

    def _validate_and_load_targets(
        self,
        *,
        current_user: User,
        role: str,
        target_scope: str,
        batch_ids: list[UUID],
        student_ids: list[UUID],
    ) -> tuple[list[Batch], list[Student]]:
        unique_batch_ids = list(dict.fromkeys(batch_ids))
        unique_student_ids = list(dict.fromkeys(student_ids))

        if target_scope == "ALL":
            return [], []

        faculty_batch_ids: set[UUID] | None = None
        if role == RoleCode.FACULTY.value:
            faculty_batch_ids = self._get_faculty_assigned_batch_ids(current_user.id)

        if target_scope == "BATCH":
            if not unique_batch_ids:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Select at least one batch when target scope is BATCH.",
                )

            batches = (
                self.db.query(Batch)
                .filter(Batch.id.in_(unique_batch_ids), Batch.is_active.is_(True))
                .all()
            )
            found_ids = {b.id for b in batches}
            if len(found_ids) != len(unique_batch_ids):
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="One or more selected batches were not found or are inactive.",
                )

            if faculty_batch_ids is not None and not found_ids.issubset(faculty_batch_ids):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You can only share videos with your assigned batches.",
                )
            return batches, []

        if target_scope == "STUDENT":
            if not unique_student_ids:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Select at least one student when target scope is STUDENT.",
                )

            students = (
                self.db.query(Student)
                .join(User, User.id == Student.user_id)
                .filter(
                    Student.id.in_(unique_student_ids),
                    Student.status == "ACTIVE",
                    User.is_active.is_(True),
                )
                .all()
            )
            found_ids = {s.id for s in students}
            if len(found_ids) != len(unique_student_ids):
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="One or more selected students were not found or are inactive.",
                )

            if faculty_batch_ids is not None:
                if not faculty_batch_ids:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="You do not have active batch assignments to target students.",
                    )
                today = date.today()
                enrolled_rows = (
                    self.db.query(StudentEnrollment.student_id)
                    .filter(
                        StudentEnrollment.student_id.in_(found_ids),
                        StudentEnrollment.batch_id.in_(faculty_batch_ids),
                        StudentEnrollment.status == "ACTIVE",
                        (
                            StudentEnrollment.start_date.is_(None)
                            | (StudentEnrollment.start_date <= today)
                        ),
                        (
                            StudentEnrollment.end_date.is_(None)
                            | (StudentEnrollment.end_date >= today)
                        ),
                    )
                    .all()
                )
                allowed_student_ids = {row[0] for row in enrolled_rows}
                if not found_ids.issubset(allowed_student_ids):
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="You can only share videos with students in your assigned batches.",
                    )

            return [], students

        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unsupported target scope.",
        )

    @staticmethod
    def _serialize(resource: VideoResource, now: datetime | None = None) -> VideoResourceResponse:
        ref_now = now or datetime.now(timezone.utc)
        ref_time = resource.published_at or resource.created_at
        if ref_time.tzinfo is None:
            ref_time = ref_time.replace(tzinfo=timezone.utc)
        is_new = (
            resource.status == "PUBLISHED"
            and (ref_now - ref_time) <= timedelta(days=NEW_VIDEO_WINDOW_DAYS)
        )

        author_name = resource.author.full_name if resource.author else "Faculty"
        author_role = (
            resource.author.role.code.upper()
            if resource.author and resource.author.role
            else None
        )

        sorted_batches = sorted(
            resource.batches or [],
            key=lambda b: (b.name or "").lower(),
        )
        sorted_students = sorted(
            resource.students or [],
            key=lambda s: ((s.user.full_name if s.user else "") or "").lower(),
        )

        return VideoResourceResponse(
            id=resource.id,
            title=resource.title,
            description=resource.description,
            video_url=resource.video_url,
            embed_url=resource.embed_url,
            thumbnail_url=resource.thumbnail_url,
            platform=resource.platform,
            category=resource.category,
            target_scope=resource.target_scope,
            status=resource.status,
            posted_by=resource.posted_by,
            faculty_name=author_name,
            posted_by_role=author_role,
            published_at=resource.published_at,
            created_at=resource.created_at,
            updated_at=resource.updated_at,
            is_new=is_new,
            batch_ids=[b.id for b in sorted_batches],
            student_ids=[s.id for s in sorted_students],
            batches=[VideoBatchTag(id=b.id, name=b.name, code=b.code) for b in sorted_batches],
            students=[
                VideoStudentTag(
                    id=s.id,
                    full_name=s.user.full_name if s.user else "Student",
                    student_code=s.student_code,
                )
                for s in sorted_students
            ],
        )

    def _base_query(self):
        return (
            self.db.query(VideoResource)
            .options(
                joinedload(VideoResource.author).joinedload(User.role),
                selectinload(VideoResource.batches),
                selectinload(VideoResource.students).joinedload(Student.user),
            )
            .filter(VideoResource.is_deleted.is_(False))
        )

    def _get_or_404(self, video_id: UUID) -> VideoResource:
        resource = self._base_query().filter(VideoResource.id == video_id).first()
        if resource is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Video resource not found.",
            )
        return resource

    def _ensure_manage_access(self, current_user: User, resource: VideoResource) -> str:
        role = self._require_writer(current_user)
        if role == RoleCode.FACULTY.value and resource.posted_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only modify or delete video resources you posted.",
            )
        return role

    def parse_preview(self, current_user: User, video_url: str) -> VideoPreviewParseResponse:
        self._require_writer(current_user)
        try:
            parsed = parse_video_url(video_url)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            ) from exc

        return VideoPreviewParseResponse(
            video_url=parsed.video_url,
            platform=parsed.platform,
            embed_url=parsed.embed_url,
            thumbnail_url=parsed.thumbnail_url,
        )

    def get_target_options(self, current_user: User) -> VideoTargetOptionsResponse:
        role = self._require_writer(current_user)
        today = date.today()

        batch_query = self.db.query(Batch).filter(Batch.is_active.is_(True))
        faculty_batch_ids: set[UUID] | None = None
        if role == RoleCode.FACULTY.value:
            faculty_batch_ids = self._get_faculty_assigned_batch_ids(current_user.id)
            if not faculty_batch_ids:
                return VideoTargetOptionsResponse(
                    batches=[],
                    students=[],
                    categories=list(DEFAULT_VIDEO_CATEGORIES),
                )
            batch_query = batch_query.filter(Batch.id.in_(faculty_batch_ids))

        batches = batch_query.order_by(Batch.name.asc()).all()

        enrollment_query = (
            self.db.query(Student, User, Batch)
            .join(User, User.id == Student.user_id)
            .join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
            .join(Batch, Batch.id == StudentEnrollment.batch_id)
            .filter(
                Student.status == "ACTIVE",
                User.is_active.is_(True),
                StudentEnrollment.status == "ACTIVE",
                Batch.is_active.is_(True),
                (
                    StudentEnrollment.start_date.is_(None)
                    | (StudentEnrollment.start_date <= today)
                ),
                (
                    StudentEnrollment.end_date.is_(None)
                    | (StudentEnrollment.end_date >= today)
                ),
            )
        )
        if faculty_batch_ids is not None:
            enrollment_query = enrollment_query.filter(
                StudentEnrollment.batch_id.in_(faculty_batch_ids)
            )

        rows = enrollment_query.order_by(User.full_name.asc(), Batch.name.asc()).all()
        seen_students: dict[UUID, VideoStudentTargetOption] = {}
        for student, user_obj, batch in rows:
            if student.id not in seen_students:
                seen_students[student.id] = VideoStudentTargetOption(
                    id=student.id,
                    full_name=user_obj.full_name,
                    student_code=student.student_code,
                    batch_id=batch.id,
                    batch_name=batch.name,
                )

        if faculty_batch_ids is None:
            # Also include active students without a current enrollment for Super Admin targeting.
            extra_students = (
                self.db.query(Student, User)
                .join(User, User.id == Student.user_id)
                .filter(Student.status == "ACTIVE", User.is_active.is_(True))
                .order_by(User.full_name.asc())
                .all()
            )
            for student, user_obj in extra_students:
                if student.id not in seen_students:
                    seen_students[student.id] = VideoStudentTargetOption(
                        id=student.id,
                        full_name=user_obj.full_name,
                        student_code=student.student_code,
                        batch_id=None,
                        batch_name=None,
                    )

        return VideoTargetOptionsResponse(
            batches=[VideoBatchTag(id=b.id, name=b.name, code=b.code) for b in batches],
            students=sorted(seen_students.values(), key=lambda s: s.full_name.lower()),
            categories=list(DEFAULT_VIDEO_CATEGORIES),
        )

    def create_video(
        self,
        current_user: User,
        payload: VideoResourceCreate,
    ) -> VideoResourceResponse:
        role = self._require_writer(current_user)

        try:
            parsed = parse_video_url(payload.video_url)
            custom_thumb = (
                validate_thumbnail_url(payload.thumbnail_url)
                if payload.thumbnail_url
                else None
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            ) from exc

        batches, students = self._validate_and_load_targets(
            current_user=current_user,
            role=role,
            target_scope=payload.target_scope,
            batch_ids=payload.batch_ids,
            student_ids=payload.student_ids,
        )

        now = datetime.now(timezone.utc)
        resource = VideoResource(
            title=payload.title,
            description=payload.description,
            video_url=parsed.video_url,
            embed_url=parsed.embed_url,
            thumbnail_url=custom_thumb or parsed.thumbnail_url,
            platform=parsed.platform,
            category=payload.category,
            target_scope=payload.target_scope,
            status=payload.status,
            posted_by=current_user.id,
            published_at=now if payload.status == "PUBLISHED" else None,
        )
        resource.batches = batches
        resource.students = students

        self.db.add(resource)
        self.db.commit()

        created = self._get_or_404(resource.id)
        return self._serialize(created, now=now)

    def list_manage_videos(
        self,
        current_user: User,
        *,
        category: str | None = None,
        status_filter: str | None = None,
        search: str | None = None,
    ) -> VideoResourceListResponse:
        role = self._require_writer(current_user)

        query = self._base_query()
        if role == RoleCode.FACULTY.value:
            query = query.filter(VideoResource.posted_by == current_user.id)

        all_items = query.order_by(
            func.coalesce(VideoResource.published_at, VideoResource.created_at).desc(),
            VideoResource.created_at.desc(),
        ).all()

        categories_set = list(
            dict.fromkeys(
                [item.category for item in all_items if item.category]
                + DEFAULT_VIDEO_CATEGORIES
            )
        )

        filtered = all_items
        if category and category.upper() != "ALL":
            cat_lower = category.strip().lower()
            filtered = [item for item in filtered if item.category.lower() == cat_lower]

        if status_filter and status_filter.upper() != "ALL":
            st_upper = status_filter.strip().upper()
            filtered = [item for item in filtered if item.status == st_upper]

        if search and search.strip():
            term = search.strip().lower()
            filtered = [
                item
                for item in filtered
                if term in (item.title or "").lower()
                or term in (item.description or "").lower()
                or term in (item.category or "").lower()
            ]

        now = datetime.now(timezone.utc)
        return VideoResourceListResponse(
            items=[self._serialize(item, now=now) for item in filtered],
            total=len(filtered),
            categories=categories_set,
        )

    def update_video(
        self,
        current_user: User,
        video_id: UUID,
        payload: VideoResourceUpdate,
    ) -> VideoResourceResponse:
        resource = self._get_or_404(video_id)
        role = self._ensure_manage_access(current_user, resource)
        fields_set = payload.model_fields_set

        if "title" in fields_set and payload.title is not None:
            resource.title = payload.title

        if "description" in fields_set:
            resource.description = payload.description

        if "category" in fields_set and payload.category is not None:
            resource.category = payload.category

        parsed_from_url = None
        if "video_url" in fields_set and payload.video_url is not None:
            try:
                parsed_from_url = parse_video_url(payload.video_url)
            except ValueError as exc:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=str(exc),
                ) from exc
            resource.video_url = parsed_from_url.video_url
            resource.embed_url = parsed_from_url.embed_url
            resource.platform = parsed_from_url.platform
            if "thumbnail_url" not in fields_set:
                resource.thumbnail_url = parsed_from_url.thumbnail_url

        if "thumbnail_url" in fields_set:
            if payload.thumbnail_url:
                try:
                    resource.thumbnail_url = validate_thumbnail_url(
                        payload.thumbnail_url,
                    )
                except ValueError as exc:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=str(exc),
                    ) from exc
            else:
                if parsed_from_url is not None:
                    resource.thumbnail_url = parsed_from_url.thumbnail_url
                else:
                    try:
                        resource.thumbnail_url = parse_video_url(resource.video_url).thumbnail_url
                    except ValueError:
                        resource.thumbnail_url = None

        if any(f in fields_set for f in {"target_scope", "batch_ids", "student_ids"}):
            next_scope = payload.target_scope or resource.target_scope
            next_batch_ids = (
                payload.batch_ids
                if payload.batch_ids is not None
                else [b.id for b in resource.batches]
            )
            next_student_ids = (
                payload.student_ids
                if payload.student_ids is not None
                else [s.id for s in resource.students]
            )
            batches, students = self._validate_and_load_targets(
                current_user=current_user,
                role=role,
                target_scope=next_scope,
                batch_ids=next_batch_ids,
                student_ids=next_student_ids,
            )
            resource.target_scope = next_scope
            resource.batches = batches
            resource.students = students

        now = datetime.now(timezone.utc)
        if "status" in fields_set and payload.status is not None:
            resource.status = payload.status
            if payload.status == "PUBLISHED" and resource.published_at is None:
                resource.published_at = now

        self.db.commit()
        updated = self._get_or_404(resource.id)
        return self._serialize(updated, now=now)

    def delete_video(self, current_user: User, video_id: UUID) -> dict:
        resource = self._get_or_404(video_id)
        self._ensure_manage_access(current_user, resource)
        resource.is_deleted = True
        resource.deleted_at = datetime.now(timezone.utc)
        self.db.commit()
        return {"message": "Video resource deleted successfully."}

    def _preload_faculty_batch_map(self, poster_user_ids: list[UUID]) -> dict[UUID, set[UUID]]:
        if not poster_user_ids:
            return {}
        today = date.today()
        rows = (
            self.db.query(Faculty.user_id, FacultyBatchAssignment.batch_id)
            .join(FacultyBatchAssignment, FacultyBatchAssignment.faculty_id == Faculty.id)
            .join(Batch, Batch.id == FacultyBatchAssignment.batch_id)
            .filter(
                Faculty.user_id.in_(poster_user_ids),
                Faculty.is_active.is_(True),
                FacultyBatchAssignment.is_active.is_(True),
                Batch.is_active.is_(True),
                (
                    FacultyBatchAssignment.assigned_from.is_(None)
                    | (FacultyBatchAssignment.assigned_from <= today)
                ),
                (
                    FacultyBatchAssignment.assigned_until.is_(None)
                    | (FacultyBatchAssignment.assigned_until >= today)
                ),
            )
            .all()
        )
        mapping: dict[UUID, set[UUID]] = {}
        for user_id, batch_id in rows:
            mapping.setdefault(user_id, set()).add(batch_id)
        return mapping

    @staticmethod
    def _is_visible_to_student(
        resource: VideoResource,
        *,
        student_id: UUID,
        student_batch_ids: set[UUID],
        faculty_batch_map: dict[UUID, set[UUID]],
    ) -> bool:
        if resource.is_deleted or resource.status != "PUBLISHED":
            return False

        if resource.target_scope == "STUDENT":
            return any(student.id == student_id for student in resource.students)

        if resource.target_scope == "BATCH":
            target_batch_ids = {batch.id for batch in resource.batches}
            return bool(target_batch_ids.intersection(student_batch_ids))

        if resource.target_scope == "ALL":
            poster_role = (
                resource.author.role.code.upper()
                if resource.author and resource.author.role
                else ""
            )
            if poster_role in {RoleCode.SUPER_ADMIN.value, RoleCode.ADMIN.value}:
                return True
            if poster_role == RoleCode.FACULTY.value:
                allowed_batches = faculty_batch_map.get(resource.posted_by, set())
                return bool(allowed_batches.intersection(student_batch_ids))

        return False

    def list_student_feed(
        self,
        current_user: User,
        *,
        category: str | None = None,
        search: str | None = None,
        limit: int | None = None,
    ) -> VideoResourceListResponse:
        student, student_batch_ids = self._get_student_and_batch_ids(current_user)

        candidates = (
            self._base_query()
            .filter(VideoResource.status == "PUBLISHED")
            .order_by(
                func.coalesce(VideoResource.published_at, VideoResource.created_at).desc(),
                VideoResource.created_at.desc(),
            )
            .all()
        )

        faculty_all_posters = list(
            {
                item.posted_by
                for item in candidates
                if item.target_scope == "ALL"
                and item.author
                and item.author.role
                and item.author.role.code.upper() == RoleCode.FACULTY.value
            }
        )
        faculty_batch_map = self._preload_faculty_batch_map(faculty_all_posters)

        visible = [
            item
            for item in candidates
            if self._is_visible_to_student(
                item,
                student_id=student.id,
                student_batch_ids=student_batch_ids,
                faculty_batch_map=faculty_batch_map,
            )
        ]

        available_categories = list(
            dict.fromkeys(item.category for item in visible if item.category)
        )

        filtered = visible
        if category and category.upper() != "ALL":
            cat_lower = category.strip().lower()
            filtered = [item for item in filtered if item.category.lower() == cat_lower]

        if search and search.strip():
            term = search.strip().lower()
            filtered = [
                item
                for item in filtered
                if term in (item.title or "").lower()
                or term in (item.description or "").lower()
                or term in (item.category or "").lower()
            ]

        total_count = len(filtered)
        if limit is not None and limit > 0:
            filtered = filtered[:limit]

        now = datetime.now(timezone.utc)
        return VideoResourceListResponse(
            items=[self._serialize(item, now=now) for item in filtered],
            total=total_count,
            categories=available_categories,
        )

    def get_student_video_detail(
        self,
        current_user: User,
        video_id: UUID,
    ) -> VideoResourceResponse:
        student, student_batch_ids = self._get_student_and_batch_ids(current_user)
        resource = self._get_or_404(video_id)

        faculty_batch_map: dict[UUID, set[UUID]] = {}
        if (
            resource.target_scope == "ALL"
            and resource.author
            and resource.author.role
            and resource.author.role.code.upper() == RoleCode.FACULTY.value
        ):
            faculty_batch_map = self._preload_faculty_batch_map([resource.posted_by])

        if not self._is_visible_to_student(
            resource,
            student_id=student.id,
            student_batch_ids=student_batch_ids,
            faculty_batch_map=faculty_batch_map,
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have access to this video resource.",
            )

        return self._serialize(resource)

    @staticmethod
    def _owner_thumbnail_dir(owner_id: UUID) -> Path:
        base_dir = settings.VIDEO_THUMBNAIL_UPLOAD_DIR.resolve()
        owner_dir = (base_dir / str(owner_id)).resolve()
        if not owner_dir.is_relative_to(base_dir):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid thumbnail storage path.",
            )
        return owner_dir

    def upload_thumbnail(self, upload_file: UploadFile, current_user: User) -> dict:
        self._require_writer(current_user)
        webp_bytes = process_uploaded_image_to_webp(
            upload_file,
            max_bytes=settings.VIDEO_THUMBNAIL_MAX_FILE_SIZE,
            max_dimensions=(1280, 1280),
            max_mb_label="5 MB",
        )

        owner_dir = self._owner_thumbnail_dir(current_user.id)
        owner_dir.mkdir(parents=True, exist_ok=True)

        filename = f"{uuid4().hex}_{int(time.time())}.webp"
        target_path = (owner_dir / filename).resolve()
        if not target_path.is_relative_to(owner_dir):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid target filename.",
            )

        tmp_path = (owner_dir / f".tmp_{filename}").resolve()
        try:
            tmp_path.write_bytes(webp_bytes)
            tmp_path.replace(target_path)
        except Exception:
            tmp_path.unlink(missing_ok=True)
            target_path.unlink(missing_ok=True)
            raise

        return {
            "message": "Thumbnail image uploaded successfully.",
            "thumbnail_url": f"/api/video-resources/thumbnail/file/{current_user.id}/{filename}",
        }

    def get_thumbnail_file(self, owner_id: UUID, filename: str, current_user: User) -> Path:
        if not current_user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Inactive accounts cannot access video thumbnails.",
            )

        clean_name = Path(filename).name
        if (
            clean_name != filename
            or "/" in filename
            or "\\" in filename
            or ".." in filename
            or not clean_name.lower().endswith(".webp")
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid thumbnail filename.",
            )

        owner_dir = self._owner_thumbnail_dir(owner_id)
        target_path = (owner_dir / clean_name).resolve()
        if not target_path.is_relative_to(owner_dir) or not target_path.is_file():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Thumbnail image not found.",
            )

        return target_path
