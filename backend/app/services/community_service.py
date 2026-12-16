from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import case, func
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.community import CommunityPostAttachment
from app.models.identity import User
from app.models.people import (
    Student,
    StudentEnrollment,
    Faculty,
    FacultyBatchAssignment,
)
from app.models.organization import Batch
from app.models.community import (
    CommunityPost,
    CommunityPostBatch,
    CommunityComment,
    CommunityPostLike,
)
from app.models.notification import Notification
from app.services.student_notification_service import StudentNotificationService


ALLOWED_ROLES = {"SUPER_ADMIN", "FACULTY", "STUDENT"}
MANAGER_ROLES = {"SUPER_ADMIN", "FACULTY"}


class CommunityService:
    def __init__(self, db: Session):
        self.db = db

    # -----------------------------------------------------
    # COMMON HELPERS
    # -----------------------------------------------------

    @staticmethod
    def _role(user: User) -> str:
        return (user.role.code if user.role else "").upper()

    def _require_role(self, user: User, allowed: set[str]):
        role = self._role(user)

        if role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is inactive.",
            )

    def _get_post(self, post_id: UUID) -> CommunityPost:
        post = (
            self.db.query(CommunityPost)
            .filter(CommunityPost.id == post_id)
            .first()
        )

        if not post:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Community post not found.",
            )

        return post

    def _get_faculty(self, user: User) -> Faculty:
        faculty = (
            self.db.query(Faculty)
            .filter(
                Faculty.user_id == user.id,
                Faculty.is_active.is_(True),
            )
            .first()
        )

        if not faculty:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Active faculty profile not found.",
            )

        return faculty

    def _get_student(self, user: User) -> Student:
        student = (
            self.db.query(Student)
            .filter(
                Student.user_id == user.id,
                Student.status == "ACTIVE",
            )
            .first()
        )

        if not student:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Active student profile not found.",
            )

        return student

    def _active_faculty_batch_ids(self, user: User) -> set[UUID]:
        faculty = self._get_faculty(user)
        today = date.today()

        rows = (
            self.db.query(FacultyBatchAssignment.batch_id)
            .join(
                Batch,
                Batch.id == FacultyBatchAssignment.batch_id,
            )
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

    def _active_student_batch_ids(self, user: User) -> set[UUID]:
        student = self._get_student(user)
        today = date.today()

        rows = (
            self.db.query(StudentEnrollment.batch_id)
            .join(
                Batch,
                Batch.id == StudentEnrollment.batch_id,
            )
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

        return {row[0] for row in rows}

    def _validate_batch_ids(
        self,
        batch_ids: list[UUID],
        user: User,
    ):
        if not batch_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Select at least one batch.",
            )

        active_batches = {
            row[0]
            for row in self.db.query(Batch.id)
            .filter(
                Batch.id.in_(batch_ids),
                Batch.is_active.is_(True),
            )
            .all()
        }

        if active_batches != set(batch_ids):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="One or more selected batches are invalid or inactive.",
            )

        if self._role(user) == "FACULTY":
            assigned = self._active_faculty_batch_ids(user)

            if not set(batch_ids).issubset(assigned):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You can only select batches assigned to you.",
                )

    def _can_manage(self, post: CommunityPost, user: User):
        role = self._role(user)

        if role == "SUPER_ADMIN":
            return

        if role == "FACULTY":
            self._get_faculty(user)

            if post.author_id == user.id:
                return

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot manage this post.",
        )

    def _can_view(self, post: CommunityPost, user: User) -> bool:
        role = self._role(user)

        if role == "SUPER_ADMIN":
            return True

        if role == "FACULTY":
            self._get_faculty(user)

            if post.author_id == user.id:
                return True

            if post.status != "PUBLISHED":
                return False

            if post.visibility == "ALL":
                return True

            assigned = self._active_faculty_batch_ids(user)
            post_batches = {item.batch_id for item in post.batches}
            return bool(assigned.intersection(post_batches))

        if role == "STUDENT":
            if post.status != "PUBLISHED":
                return False

            self._get_student(user)

            if post.visibility == "ALL":
                return True

            enrolled = self._active_student_batch_ids(user)
            post_batches = {item.batch_id for item in post.batches}
            return bool(enrolled.intersection(post_batches))

        return False

    # -----------------------------------------------------
    # NOTIFICATION RECIPIENTS
    # -----------------------------------------------------

    def _get_notification_recipients(
        self,
        post: CommunityPost,
    ) -> list[User]:
        today = date.today()

        query = (
            self.db.query(User)
            .join(Student, Student.user_id == User.id)
            .filter(
                User.is_active.is_(True),
                Student.status == "ACTIVE",
            )
        )

        if post.visibility == "BATCHES":
            batch_ids = [
                item.batch_id for item in post.batches
            ]

            if not batch_ids:
                return []

            query = (
                query.join(
                    StudentEnrollment,
                    StudentEnrollment.student_id == Student.id,
                )
                .join(
                    Batch,
                    Batch.id == StudentEnrollment.batch_id,
                )
                .filter(
                    StudentEnrollment.batch_id.in_(batch_ids),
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

        return query.distinct().all()

    def _create_post_notifications(self, post: CommunityPost):
        recipients = self._get_notification_recipients(post)
        recipient_ids = [r.id for r in recipients]
        student_by_user = {}
        if recipient_ids:
            rows = (
                self.db.query(Student.user_id, Student.id)
                .filter(
                    Student.user_id.in_(recipient_ids),
                    Student.status == "ACTIVE",
                )
                .all()
            )
            student_by_user = {uid: sid for uid, sid in rows}

        notifications = [
            Notification(
                user_id=recipient.id,
                student_id=student_by_user.get(recipient.id),
                community_post_id=post.id,
                module_slug="community-feed",
                notification_type="POST",
                reference_id=post.id,
                reference_type="COMMUNITY_POST",
                title="New Community Post",
                message=f"{post.title} has been published.",
                is_read=False,
            )
            for recipient in recipients
        ]

        if notifications:
            self.db.add_all(notifications)
            self.db.flush()

    # -----------------------------------------------------
    # RESPONSE SERIALIZATION
    # -----------------------------------------------------

    def _student_photos_for_user_ids(self, user_ids: set[UUID]) -> dict[UUID, str]:
        if not user_ids:
            return {}
        rows = (
            self.db.query(Student.user_id, Student.profile_photo_url)
            .filter(
                Student.user_id.in_(list(user_ids)),
                Student.profile_photo_url.is_not(None),
            )
            .all()
        )
        return {uid: url for uid, url in rows if url}

    def _post_response(
        self,
        post: CommunityPost,
        current_user: User,
        like_count: int | None = None,
        comment_count: int | None = None,
        is_liked: bool | None = None,
        author_profile_pic_url: str | None = None,
    ) -> dict:
        batch_ids = [
            item.batch_id for item in post.batches
        ]

        if like_count is None:
            like_count = (
                self.db.query(func.count(CommunityPostLike.id))
                .filter(CommunityPostLike.post_id == post.id)
                .scalar()
                or 0
            )

        if comment_count is None:
            comment_count = (
                self.db.query(func.count(CommunityComment.id))
                .filter(
                    CommunityComment.post_id == post.id,
                    CommunityComment.is_deleted.is_(False),
                )
                .scalar()
                or 0
            )

        if is_liked is None:
            is_liked = (
                self.db.query(CommunityPostLike.id)
                .filter(
                    CommunityPostLike.post_id == post.id,
                    CommunityPostLike.user_id == current_user.id,
                )
                .first()
                is not None
            )

        return {
            "id": post.id,
            "author_id": post.author_id,
            "author_name": (
                post.author.full_name if post.author else "Unknown"
            ),
            "author_profile_pic_url": author_profile_pic_url,
            "title": post.title,
            "description": post.description,
            "category": post.category,
            "visibility": post.visibility,
            "status": post.status,
            "published_at": post.published_at,
            "created_at": post.created_at,
            "updated_at": post.updated_at,
            "batch_ids": batch_ids,
            "attachments": post.attachments,
            "like_count": like_count,
            "comment_count": comment_count,
            "is_liked": is_liked,
        }

    def _comment_response(
        self,
        comment: CommunityComment,
        user_profile_pic_url: str | None = None,
    ) -> dict:
        return {
            "id": comment.id,
            "post_id": comment.post_id,
            "user_id": comment.user_id,
            "user_name": (
                comment.user.full_name if comment.user else "Unknown"
            ),
            "user_profile_pic_url": user_profile_pic_url,
            "parent_comment_id": comment.parent_comment_id,
            "content": comment.content,
            "is_deleted": comment.is_deleted,
            "created_at": comment.created_at,
            "updated_at": comment.updated_at,
        }

        # -----------------------------------------------------
    # CREATE POST
    # -----------------------------------------------------

    def create_post(self, payload, current_user: User):
        self._require_role(current_user, MANAGER_ROLES)

        batch_ids = list(payload.batch_ids or [])

        if payload.visibility == "ALL" and batch_ids:
            raise HTTPException(
                status_code=400,
                detail="Batch IDs are not allowed for ALL visibility.",
            )

        if payload.visibility == "BATCHES":
            self._validate_batch_ids(batch_ids, current_user)

        post = CommunityPost(
            author_id=current_user.id,
            title=payload.title.strip(),
            description=payload.description.strip(),
            category=payload.category,
            visibility=payload.visibility,
            status="DRAFT",
        )

        try:
            self.db.add(post)
            self.db.flush()

            for batch_id in batch_ids:
                self.db.add(
                    CommunityPostBatch(
                        post_id=post.id,
                        batch_id=batch_id,
                    )
                )

            if payload.status == "PUBLISHED":
                post.status = "PUBLISHED"
                post.published_at = datetime.now(timezone.utc)
                self.db.flush()
                self._create_post_notifications(post)

            self.db.commit()
            self.db.refresh(post)

            return self._post_response(post, current_user)

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # LIST POSTS
    # -----------------------------------------------------

    def list_posts(
        self,
        current_user: User,
        page: int = 1,
        page_size: int = 20,
        category: str | None = None,
        status_filter: str | None = None,
    ):
        self._require_role(current_user, ALLOWED_ROLES)

        query = self.db.query(CommunityPost)

        role = self._role(current_user)

        if role == "STUDENT":
            student = self._get_student(current_user)
            enrolled_batch_ids = self._active_student_batch_ids(current_user)

            query = query.filter(
                CommunityPost.status == "PUBLISHED"
            )

            query = query.filter(
                (CommunityPost.visibility == "ALL")
                | (
                    CommunityPost.id.in_(
                        self.db.query(CommunityPostBatch.post_id)
                        .filter(
                            CommunityPostBatch.batch_id.in_(
                                enrolled_batch_ids or [UUID(int=0)]
                            )
                        )
                    )
                )
            )

        elif role == "FACULTY":
            self._get_faculty(current_user)

            assigned_batch_ids = self._active_faculty_batch_ids(
                current_user
            )

            query = query.filter(
                (CommunityPost.author_id == current_user.id)
                | (
                    (CommunityPost.status == "PUBLISHED")
                    & (
                        (CommunityPost.visibility == "ALL")
                        | (
                            CommunityPost.id.in_(
                                self.db.query(
                                    CommunityPostBatch.post_id
                                ).filter(
                                    CommunityPostBatch.batch_id.in_(
                                        assigned_batch_ids or [UUID(int=0)]
                                    )
                                )
                            )
                        )
                    )
                )
            )

        if category:
            query = query.filter(
                CommunityPost.category == category
            )

        if status_filter and role in MANAGER_ROLES:
            query = query.filter(
                CommunityPost.status == status_filter
            )
        elif role == "STUDENT":
            query = query.filter(
                CommunityPost.status == "PUBLISHED"
            )

        total = query.count()

        posts = (
            query.options(
                joinedload(CommunityPost.author),
                selectinload(CommunityPost.batches),
                selectinload(CommunityPost.attachments),
            )
            .order_by(
                CommunityPost.published_at.desc().nullslast(),
                CommunityPost.created_at.desc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )

        post_ids = [post.id for post in posts]
        author_ids = {post.author_id for post in posts if post.author_id}
        author_photos = self._student_photos_for_user_ids(author_ids)
        like_counts: dict[UUID, int] = {}
        comment_counts: dict[UUID, int] = {}
        liked_post_ids: set[UUID] = set()

        if post_ids:
            like_rows = (
                self.db.query(
                    CommunityPostLike.post_id,
                    func.count(CommunityPostLike.id),
                    func.max(
                        case(
                            (CommunityPostLike.user_id == current_user.id, 1),
                            else_=0,
                        )
                    ),
                )
                .filter(CommunityPostLike.post_id.in_(post_ids))
                .group_by(CommunityPostLike.post_id)
                .all()
            )
            like_counts = {post_id: count for post_id, count, _ in like_rows}
            liked_post_ids = {post_id for post_id, _, liked in like_rows if liked}
            comment_counts = dict(
                self.db.query(
                    CommunityComment.post_id,
                    func.count(CommunityComment.id),
                )
                .filter(
                    CommunityComment.post_id.in_(post_ids),
                    CommunityComment.is_deleted.is_(False),
                )
                .group_by(CommunityComment.post_id)
                .all()
            )

        return {
            "items": [
                self._post_response(
                    post,
                    current_user,
                    like_count=like_counts.get(post.id, 0),
                    comment_count=comment_counts.get(post.id, 0),
                    is_liked=post.id in liked_post_ids,
                    author_profile_pic_url=author_photos.get(post.author_id),
                )
                for post in posts
            ],
            "total": total,
            "page": page,
            "page_size": page_size,
        }

    # -----------------------------------------------------
    # GET SINGLE POST
    # -----------------------------------------------------

    def get_post(self, post_id: UUID, current_user: User):
        self._require_role(current_user, ALLOWED_ROLES)

        post = self._get_post(post_id)

        if not self._can_view(post, current_user):
            raise HTTPException(
                status_code=404,
                detail="Community post not found.",
            )

        return self._post_response(post, current_user)

    # -----------------------------------------------------
    # UPDATE POST
    # -----------------------------------------------------

    def update_post(
        self,
        post_id: UUID,
        payload,
        current_user: User,
    ):
        self._require_role(current_user, MANAGER_ROLES)

        post = self._get_post(post_id)
        self._can_manage(post, current_user)

        if post.status == "ARCHIVED":
            raise HTTPException(
                status_code=400,
                detail="Archived posts cannot be edited.",
            )

        updates = payload.model_dump(exclude_unset=True)
        batch_ids = updates.pop("batch_ids", None)

        new_visibility = updates.get("visibility", post.visibility)

        if new_visibility == "ALL":
            if batch_ids:
                raise HTTPException(
                    status_code=400,
                    detail="Batch IDs are not allowed for ALL visibility.",
                )
            batch_ids = []

        elif new_visibility == "BATCHES":
            if batch_ids is None:
                batch_ids = [
                    item.batch_id for item in post.batches
                ]

            self._validate_batch_ids(batch_ids, current_user)

        try:
            for field, value in updates.items():
                if value is not None:
                    setattr(
                        post,
                        field,
                        value.strip()
                        if isinstance(value, str)
                        else value,
                    )

            if batch_ids is not None:
                post.batches.clear()

                for batch_id in batch_ids:
                    post.batches.append(
                        CommunityPostBatch(batch_id=batch_id)
                    )

            self.db.commit()
            self.db.refresh(post)

            return self._post_response(post, current_user)

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # PUBLISH POST
    # -----------------------------------------------------

    def publish_post(self, post_id: UUID, current_user: User):
        self._require_role(current_user, MANAGER_ROLES)

        post = self._get_post(post_id)
        self._can_manage(post, current_user)

        if post.status == "ARCHIVED":
            raise HTTPException(
                status_code=400,
                detail="Archived posts cannot be published.",
            )

        if post.status == "PUBLISHED":
            return self._post_response(post, current_user)

        if post.visibility == "BATCHES" and not post.batches:
            raise HTTPException(
                status_code=400,
                detail="Select at least one batch before publishing.",
            )

        try:
            post.status = "PUBLISHED"
            post.published_at = datetime.now(timezone.utc)

            self.db.flush()
            self._create_post_notifications(post)

            self.db.commit()
            self.db.refresh(post)

            return self._post_response(post, current_user)

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # ARCHIVE POST
    # -----------------------------------------------------

    def archive_post(self, post_id: UUID, current_user: User):
        self._require_role(current_user, MANAGER_ROLES)

        post = self._get_post(post_id)
        self._can_manage(post, current_user)

        post.status = "ARCHIVED"

        try:
            self.db.commit()
            self.db.refresh(post)
            return self._post_response(post, current_user)

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # DELETE POST
    # -----------------------------------------------------

    def delete_post(self, post_id: UUID, current_user: User):
        self._require_role(current_user, MANAGER_ROLES)

        post = self._get_post(post_id)
        self._can_manage(post, current_user)

        try:
            self.db.delete(post)
            self.db.commit()

            return {
                "message": "Community post deleted successfully."
            }

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # LIKE / UNLIKE
    # -----------------------------------------------------

    def toggle_like(self, post_id: UUID, current_user: User):
        self._require_role(current_user, ALLOWED_ROLES)

        post = self._get_post(post_id)

        if not self._can_view(post, current_user):
            raise HTTPException(
                status_code=404,
                detail="Community post not found.",
            )

        if post.status != "PUBLISHED":
            raise HTTPException(
                status_code=400,
                detail="Only published posts can be liked.",
            )

        existing = (
            self.db.query(CommunityPostLike)
            .filter(
                CommunityPostLike.post_id == post.id,
                CommunityPostLike.user_id == current_user.id,
            )
            .first()
        )

        try:
            if existing:
                self.db.delete(existing)
                liked = False
            else:
                self.db.add(
                    CommunityPostLike(
                        post_id=post.id,
                        user_id=current_user.id,
                    )
                )
                liked = True

            self.db.commit()

            like_count = (
                self.db.query(func.count(CommunityPostLike.id))
                .filter(CommunityPostLike.post_id == post.id)
                .scalar()
                or 0
            )

            return {
                "post_id": post.id,
                "is_liked": liked,
                "like_count": like_count,
            }

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # CREATE COMMENT / REPLY
    # -----------------------------------------------------

    def create_comment(
        self,
        post_id: UUID,
        payload,
        current_user: User,
    ):
        self._require_role(current_user, ALLOWED_ROLES)

        post = self._get_post(post_id)

        if post.status != "PUBLISHED" or not self._can_view(
            post, current_user
        ):
            raise HTTPException(
                status_code=404,
                detail="Community post not found.",
            )

        parent_id = payload.parent_comment_id

        if parent_id:
            parent = (
                self.db.query(CommunityComment)
                .filter(
                    CommunityComment.id == parent_id,
                    CommunityComment.post_id == post.id,
                    CommunityComment.is_deleted.is_(False),
                )
                .first()
            )

            if not parent:
                raise HTTPException(
                    status_code=404,
                    detail="Parent comment not found for this post.",
                )

        comment = CommunityComment(
            post_id=post.id,
            user_id=current_user.id,
            parent_comment_id=parent_id,
            content=payload.content.strip(),
        )

        try:
            self.db.add(comment)
            self.db.commit()
            self.db.refresh(comment)

            photos = self._student_photos_for_user_ids({comment.user_id})
            return self._comment_response(
                comment,
                user_profile_pic_url=photos.get(comment.user_id),
            )

        except Exception:
            self.db.rollback()
            raise


            # -----------------------------------------------------
    # CREATE POST
    # -----------------------------------------------------

    def create_post(self, payload, current_user: User):
        self._require_role(current_user, MANAGER_ROLES)

        batch_ids = list(payload.batch_ids or [])

        if payload.visibility == "ALL" and batch_ids:
            raise HTTPException(
                status_code=400,
                detail="Batch IDs are not allowed for ALL visibility.",
            )

        if payload.visibility == "BATCHES":
            self._validate_batch_ids(batch_ids, current_user)

        post = CommunityPost(
            author_id=current_user.id,
            title=payload.title.strip(),
            description=payload.description.strip(),
            category=payload.category,
            visibility=payload.visibility,
            status="DRAFT",
        )

        try:
            self.db.add(post)
            self.db.flush()

            for batch_id in batch_ids:
                self.db.add(
                    CommunityPostBatch(
                        post_id=post.id,
                        batch_id=batch_id,
                    )
                )

            if payload.status == "PUBLISHED":
                post.status = "PUBLISHED"
                post.published_at = datetime.now(timezone.utc)
                self.db.flush()
                self._create_post_notifications(post)

            self.db.commit()
            self.db.refresh(post)

            return self._post_response(post, current_user)

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # LIST POSTS
    # -----------------------------------------------------

    def list_posts(
        self,
        current_user: User,
        page: int = 1,
        page_size: int = 20,
        category: str | None = None,
        status_filter: str | None = None,
    ):
        self._require_role(current_user, ALLOWED_ROLES)

        query = self.db.query(CommunityPost)

        role = self._role(current_user)

        if role == "STUDENT":
            student = self._get_student(current_user)
            enrolled_batch_ids = self._active_student_batch_ids(current_user)

            query = query.filter(
                CommunityPost.status == "PUBLISHED"
            )

            query = query.filter(
                (CommunityPost.visibility == "ALL")
                | (
                    CommunityPost.id.in_(
                        self.db.query(CommunityPostBatch.post_id)
                        .filter(
                            CommunityPostBatch.batch_id.in_(
                                enrolled_batch_ids or [UUID(int=0)]
                            )
                        )
                    )
                )
            )

        elif role == "FACULTY":
            self._get_faculty(current_user)

            assigned_batch_ids = self._active_faculty_batch_ids(
                current_user
            )

            query = query.filter(
                (CommunityPost.author_id == current_user.id)
                | (
                    (CommunityPost.status == "PUBLISHED")
                    & (
                        (CommunityPost.visibility == "ALL")
                        | (
                            CommunityPost.id.in_(
                                self.db.query(
                                    CommunityPostBatch.post_id
                                ).filter(
                                    CommunityPostBatch.batch_id.in_(
                                        assigned_batch_ids or [UUID(int=0)]
                                    )
                                )
                            )
                        )
                    )
                )
            )

        if category:
            query = query.filter(
                CommunityPost.category == category
            )

        if status_filter and role in MANAGER_ROLES:
            query = query.filter(
                CommunityPost.status == status_filter
            )
        elif role == "STUDENT":
            query = query.filter(
                CommunityPost.status == "PUBLISHED"
            )

        total = query.count()

        posts = (
            query.options(
                joinedload(CommunityPost.author),
                selectinload(CommunityPost.batches),
                selectinload(CommunityPost.attachments),
            )
            .order_by(
                CommunityPost.published_at.desc().nullslast(),
                CommunityPost.created_at.desc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )

        post_ids = [post.id for post in posts]
        author_ids = {post.author_id for post in posts if post.author_id}
        author_photos = self._student_photos_for_user_ids(author_ids)
        like_counts: dict[UUID, int] = {}
        comment_counts: dict[UUID, int] = {}
        liked_post_ids: set[UUID] = set()

        if post_ids:
            like_rows = (
                self.db.query(
                    CommunityPostLike.post_id,
                    func.count(CommunityPostLike.id),
                    func.max(
                        case(
                            (CommunityPostLike.user_id == current_user.id, 1),
                            else_=0,
                        )
                    ),
                )
                .filter(CommunityPostLike.post_id.in_(post_ids))
                .group_by(CommunityPostLike.post_id)
                .all()
            )
            like_counts = {post_id: count for post_id, count, _ in like_rows}
            liked_post_ids = {post_id for post_id, _, liked in like_rows if liked}
            comment_counts = dict(
                self.db.query(
                    CommunityComment.post_id,
                    func.count(CommunityComment.id),
                )
                .filter(
                    CommunityComment.post_id.in_(post_ids),
                    CommunityComment.is_deleted.is_(False),
                )
                .group_by(CommunityComment.post_id)
                .all()
            )

        return {
            "items": [
                self._post_response(
                    post,
                    current_user,
                    like_count=like_counts.get(post.id, 0),
                    comment_count=comment_counts.get(post.id, 0),
                    is_liked=post.id in liked_post_ids,
                    author_profile_pic_url=author_photos.get(post.author_id),
                )
                for post in posts
            ],
            "total": total,
            "page": page,
            "page_size": page_size,
        }

    # -----------------------------------------------------
    # GET SINGLE POST
    # -----------------------------------------------------

    def get_post(self, post_id: UUID, current_user: User):
        self._require_role(current_user, ALLOWED_ROLES)

        post = self._get_post(post_id)

        if not self._can_view(post, current_user):
            raise HTTPException(
                status_code=404,
                detail="Community post not found.",
            )

        return self._post_response(post, current_user)

    # -----------------------------------------------------
    # UPDATE POST
    # -----------------------------------------------------

    def update_post(
        self,
        post_id: UUID,
        payload,
        current_user: User,
    ):
        self._require_role(current_user, MANAGER_ROLES)

        post = self._get_post(post_id)
        self._can_manage(post, current_user)

        if post.status == "ARCHIVED":
            raise HTTPException(
                status_code=400,
                detail="Archived posts cannot be edited.",
            )

        updates = payload.model_dump(exclude_unset=True)
        batch_ids = updates.pop("batch_ids", None)

        new_visibility = updates.get("visibility", post.visibility)

        if new_visibility == "ALL":
            if batch_ids:
                raise HTTPException(
                    status_code=400,
                    detail="Batch IDs are not allowed for ALL visibility.",
                )
            batch_ids = []

        elif new_visibility == "BATCHES":
            if batch_ids is None:
                batch_ids = [
                    item.batch_id for item in post.batches
                ]

            self._validate_batch_ids(batch_ids, current_user)

        try:
            for field, value in updates.items():
                if value is not None:
                    setattr(
                        post,
                        field,
                        value.strip()
                        if isinstance(value, str)
                        else value,
                    )

            if batch_ids is not None:
                post.batches.clear()

                for batch_id in batch_ids:
                    post.batches.append(
                        CommunityPostBatch(batch_id=batch_id)
                    )

            self.db.commit()
            self.db.refresh(post)

            return self._post_response(post, current_user)

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # PUBLISH POST
    # -----------------------------------------------------

    def publish_post(self, post_id: UUID, current_user: User):
        self._require_role(current_user, MANAGER_ROLES)

        post = self._get_post(post_id)
        self._can_manage(post, current_user)

        if post.status == "ARCHIVED":
            raise HTTPException(
                status_code=400,
                detail="Archived posts cannot be published.",
            )

        if post.status == "PUBLISHED":
            return self._post_response(post, current_user)

        if post.visibility == "BATCHES" and not post.batches:
            raise HTTPException(
                status_code=400,
                detail="Select at least one batch before publishing.",
            )

        try:
            post.status = "PUBLISHED"
            post.published_at = datetime.now(timezone.utc)

            self.db.flush()
            self._create_post_notifications(post)

            self.db.commit()
            self.db.refresh(post)

            return self._post_response(post, current_user)

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # ARCHIVE POST
    # -----------------------------------------------------

    def archive_post(self, post_id: UUID, current_user: User):
        self._require_role(current_user, MANAGER_ROLES)

        post = self._get_post(post_id)
        self._can_manage(post, current_user)

        post.status = "ARCHIVED"

        try:
            self.db.commit()
            self.db.refresh(post)
            return self._post_response(post, current_user)

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # DELETE POST
    # -----------------------------------------------------

    def delete_post(self, post_id: UUID, current_user: User):
        self._require_role(current_user, MANAGER_ROLES)

        post = self._get_post(post_id)
        self._can_manage(post, current_user)

        try:
            self.db.delete(post)
            self.db.commit()

            return {
                "message": "Community post deleted successfully."
            }

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # LIKE / UNLIKE
    # -----------------------------------------------------

    def toggle_like(self, post_id: UUID, current_user: User):
        self._require_role(current_user, ALLOWED_ROLES)

        post = self._get_post(post_id)

        if not self._can_view(post, current_user):
            raise HTTPException(
                status_code=404,
                detail="Community post not found.",
            )

        if post.status != "PUBLISHED":
            raise HTTPException(
                status_code=400,
                detail="Only published posts can be liked.",
            )

        existing = (
            self.db.query(CommunityPostLike)
            .filter(
                CommunityPostLike.post_id == post.id,
                CommunityPostLike.user_id == current_user.id,
            )
            .first()
        )

        try:
            if existing:
                self.db.delete(existing)
                liked = False
            else:
                self.db.add(
                    CommunityPostLike(
                        post_id=post.id,
                        user_id=current_user.id,
                    )
                )
                liked = True

            self.db.commit()

            like_count = (
                self.db.query(func.count(CommunityPostLike.id))
                .filter(CommunityPostLike.post_id == post.id)
                .scalar()
                or 0
            )

            return {
                "post_id": post.id,
                "is_liked": liked,
                "like_count": like_count,
            }

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # CREATE COMMENT / REPLY
    # -----------------------------------------------------

    def create_comment(
        self,
        post_id: UUID,
        payload,
        current_user: User,
    ):
        self._require_role(current_user, ALLOWED_ROLES)

        post = self._get_post(post_id)

        if post.status != "PUBLISHED" or not self._can_view(
            post, current_user
        ):
            raise HTTPException(
                status_code=404,
                detail="Community post not found.",
            )

        parent_id = payload.parent_comment_id

        if parent_id:
            parent = (
                self.db.query(CommunityComment)
                .filter(
                    CommunityComment.id == parent_id,
                    CommunityComment.post_id == post.id,
                    CommunityComment.is_deleted.is_(False),
                )
                .first()
            )

            if not parent:
                raise HTTPException(
                    status_code=404,
                    detail="Parent comment not found for this post.",
                )

        comment = CommunityComment(
            post_id=post.id,
            user_id=current_user.id,
            parent_comment_id=parent_id,
            content=payload.content.strip(),
        )

        try:
            self.db.add(comment)
            self.db.flush()

            participant_user_ids = {
                row[0]
                for row in (
                    self.db.query(CommunityComment.user_id)
                    .filter(
                        CommunityComment.post_id == post.id,
                        CommunityComment.is_deleted.is_(False),
                        CommunityComment.user_id != current_user.id,
                    )
                    .distinct()
                    .all()
                )
            }
            if parent_id:
                parent_uid = (
                    self.db.query(CommunityComment.user_id)
                    .filter(CommunityComment.id == parent_id)
                    .scalar()
                )
                if parent_uid and parent_uid != current_user.id:
                    participant_user_ids.add(parent_uid)

            if participant_user_ids:
                StudentNotificationService.notify_user_ids(
                    self.db,
                    participant_user_ids,
                    module_slug="community-feed",
                    notification_type="REPLY" if parent_id else "COMMENT",
                    title=f"New reply on {post.title}",
                    message=comment.content[:180],
                    reference_id=comment.id,
                    reference_type="COMMUNITY_COMMENT",
                    exclude_user_id=current_user.id,
                )

            self.db.commit()
            self.db.refresh(comment)

            photos = self._student_photos_for_user_ids({comment.user_id})
            return self._comment_response(
                comment,
                user_profile_pic_url=photos.get(comment.user_id),
            )

        except Exception:
            self.db.rollback()
            raise


            # -----------------------------------------------------
    # LIST COMMENTS
    # -----------------------------------------------------

    def list_comments(
        self,
        post_id: UUID,
        current_user: User,
        page: int = 1,
        page_size: int = 50,
    ):
        self._require_role(current_user, ALLOWED_ROLES)

        post = self._get_post(post_id)

        if not self._can_view(post, current_user):
            raise HTTPException(
                status_code=404,
                detail="Community post not found.",
            )

        query = self.db.query(CommunityComment).filter(
            CommunityComment.post_id == post.id,
            CommunityComment.is_deleted.is_(False),
            CommunityComment.parent_comment_id.is_(None),
        )

        total = query.count()

        comments = (
            query.options(joinedload(CommunityComment.user))
            .order_by(CommunityComment.created_at.asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )

        comment_ids = [comment.id for comment in comments]
        replies_by_parent: dict[UUID, list[CommunityComment]] = {}

        if comment_ids:
            all_replies = (
                self.db.query(CommunityComment)
                .options(joinedload(CommunityComment.user))
                .filter(
                    CommunityComment.parent_comment_id.in_(comment_ids),
                    CommunityComment.is_deleted.is_(False),
                )
                .order_by(CommunityComment.created_at.asc())
                .all()
            )
            for reply in all_replies:
                replies_by_parent.setdefault(
                    reply.parent_comment_id, []
                ).append(reply)

        items = []
        commenter_ids: set[UUID] = {c.user_id for c in comments if c.user_id}
        for comment in comments:
            for reply in replies_by_parent.get(comment.id, []):
                if reply.user_id:
                    commenter_ids.add(reply.user_id)
        user_photos = self._student_photos_for_user_ids(commenter_ids)

        for comment in comments:
            item = self._comment_response(
                comment,
                user_profile_pic_url=user_photos.get(comment.user_id),
            )
            item["replies"] = [
                self._comment_response(
                    reply,
                    user_profile_pic_url=user_photos.get(reply.user_id),
                )
                for reply in replies_by_parent.get(comment.id, [])
            ]
            items.append(item)

        return {
            "items": items,
            "total": total,
        }

    # -----------------------------------------------------
    # UPDATE COMMENT
    # -----------------------------------------------------

    def update_comment(
        self,
        comment_id: UUID,
        payload,
        current_user: User,
    ):
        self._require_role(current_user, ALLOWED_ROLES)

        comment = (
            self.db.query(CommunityComment)
            .filter(
                CommunityComment.id == comment_id,
                CommunityComment.is_deleted.is_(False),
            )
            .first()
        )

        if not comment:
            raise HTTPException(
                status_code=404,
                detail="Comment not found.",
            )

        post = self._get_post(comment.post_id)

        if not self._can_view(post, current_user):
            raise HTTPException(
                status_code=404,
                detail="Comment not found.",
            )

        if comment.user_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="You can only edit your own comments.",
            )

        comment.content = payload.content.strip()

        try:
            self.db.commit()
            self.db.refresh(comment)
            photos = self._student_photos_for_user_ids({comment.user_id})
            return self._comment_response(
                comment,
                user_profile_pic_url=photos.get(comment.user_id),
            )

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # DELETE COMMENT
    # -----------------------------------------------------

    def delete_comment(
        self,
        comment_id: UUID,
        current_user: User,
    ):
        self._require_role(current_user, ALLOWED_ROLES)

        comment = (
            self.db.query(CommunityComment)
            .filter(
                CommunityComment.id == comment_id,
                CommunityComment.is_deleted.is_(False),
            )
            .first()
        )

        if not comment:
            raise HTTPException(
                status_code=404,
                detail="Comment not found.",
            )

        post = self._get_post(comment.post_id)
        role = self._role(current_user)

        if not self._can_view(post, current_user):
            raise HTTPException(
                status_code=404,
                detail="Comment not found.",
            )

        if (
            comment.user_id != current_user.id
            and role != "SUPER_ADMIN"
            and not (
                role == "FACULTY"
                and post.author_id == current_user.id
            )
        ):
            raise HTTPException(
                status_code=403,
                detail="You cannot delete this comment.",
            )

        try:
            comment.is_deleted = True
            comment.content = "This comment was deleted."

            self.db.commit()

            return {
                "message": "Comment deleted successfully."
            }

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # ATTACHMENT MANAGEMENT
    # -----------------------------------------------------

    def add_attachment(
        self,
        post_id: UUID,
        file_data: dict,
        current_user: User,
    ):
        self._require_role(current_user, MANAGER_ROLES)

        post = self._get_post(post_id)
        self._can_manage(post, current_user)

        if post.status == "ARCHIVED":
            raise HTTPException(
                status_code=400,
                detail="Cannot add attachments to an archived post.",
            )

        from app.core.config import settings

        current_count = (
            self.db.query(func.count(CommunityPostAttachment.id))
            .filter(CommunityPostAttachment.post_id == post.id)
            .scalar()
            or 0
        )

        if current_count >= settings.COMMUNITY_MAX_FILES_PER_POST:
            raise HTTPException(
                status_code=400,
                detail="Maximum 5 attachments are allowed per post.",
            )

        required_fields = (
            "attachment_type",
            "original_filename",
            "stored_filename",
            "storage_path",
            "content_type",
            "file_size",
        )

        if any(not file_data.get(field) for field in required_fields):
            raise HTTPException(
                status_code=400,
                detail="Attachment information is incomplete.",
            )

        attachment = CommunityPostAttachment(
            post_id=post.id,
            uploaded_by=current_user.id,
            attachment_type=file_data["attachment_type"],
            original_filename=file_data["original_filename"],
            stored_filename=file_data["stored_filename"],
            storage_path=file_data["storage_path"],
            content_type=file_data["content_type"],
            file_size=file_data["file_size"],
        )

        try:
            self.db.add(attachment)
            self.db.flush()
            self.db.refresh(attachment)
            return attachment

        except Exception:
            self.db.rollback()
            raise

    # -----------------------------------------------------
    # COMMIT / ROLLBACK ATTACHMENT UPLOAD
    # -----------------------------------------------------

    def commit_attachment_upload(self, attachments: list):
        """
        Commit all attachment records from one upload request together.
        """
        try:
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

    def rollback_attachment_upload(self):
        """
        Roll back all pending attachment records from the upload request.
        """
        self.db.rollback()

    # -----------------------------------------------------
    # DOWNLOAD ATTACHMENT
    # -----------------------------------------------------

    def get_attachment_download(
        self,
        attachment_id: UUID,
        current_user: User,
    ):
        self._require_role(current_user, ALLOWED_ROLES)

        attachment = (
            self.db.query(CommunityPostAttachment)
            .filter(CommunityPostAttachment.id == attachment_id)
            .first()
        )

        if not attachment:
            raise HTTPException(
                status_code=404,
                detail="Community attachment not found.",
            )

        post = self._get_post(attachment.post_id)

        if not self._can_view(post, current_user):
            raise HTTPException(
                status_code=404,
                detail="Community attachment not found.",
            )

        return attachment, attachment.storage_path

    # -----------------------------------------------------
    # DELETE ATTACHMENT
    # -----------------------------------------------------

    def delete_attachment(
        self,
        attachment_id: UUID,
        current_user: User,
    ):
        self._require_role(current_user, MANAGER_ROLES)

        attachment = (
            self.db.query(CommunityPostAttachment)
            .filter(CommunityPostAttachment.id == attachment_id)
            .first()
        )

        if not attachment:
            raise HTTPException(
                status_code=404,
                detail="Community attachment not found.",
            )

        post = self._get_post(attachment.post_id)
        self._can_manage(post, current_user)

        if post.status == "ARCHIVED":
            raise HTTPException(
                status_code=400,
                detail="Cannot delete attachments from an archived post.",
            )

        storage_path = attachment.storage_path

        try:
            self.db.delete(attachment)
            self.db.commit()

            return {
                "message": "Attachment deleted successfully.",
                "storage_path": storage_path,
            }

        except Exception:
            self.db.rollback()
            raise