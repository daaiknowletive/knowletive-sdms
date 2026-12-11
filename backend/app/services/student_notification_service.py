from datetime import date, datetime, timezone
from typing import Iterable
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.models.identity import User
from app.models.notification import Notification
from app.models.people import Student, StudentEnrollment


STUDENT_SIDEBAR_MODULES: tuple[str, ...] = (
    "study-materials",
    "spoken-english",
    "academic-scoring",
    "project-development",
    "report-issue",
    "faculty-communication",
    "submissions",
    "daily-work-submissions",
    "announcements",
    "community-feed",
)

_DEDUP_INDEX_WHERE = text("module_slug IS NOT NULL AND reference_id IS NOT NULL")


class StudentNotificationService:
    """Manage student-scoped unread notifications and sidebar badge counts."""

    def __init__(self, db: Session):
        self.db = db

    @staticmethod
    def _ensure_student(db: Session, current_user: User) -> Student:
        if not current_user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Inactive accounts cannot access student notifications.",
            )

        if current_user.role.code.upper() != RoleCode.STUDENT.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only students can access student sidebar notifications.",
            )

        student = db.scalar(
            select(Student).where(
                Student.user_id == current_user.id,
                Student.status == "ACTIVE",
            )
        )
        if student is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Active student profile not found.",
            )

        return student

    @classmethod
    def _insert_notifications(
        cls,
        db: Session,
        recipients: list[tuple[UUID, UUID]],
        *,
        module_slug: str,
        notification_type: str,
        title: str,
        message: str,
        reference_id: UUID,
        reference_type: str,
        announcement_id: UUID | None = None,
        community_post_id: UUID | None = None,
        exclude_user_id: UUID | None = None,
    ) -> int:
        if module_slug not in STUDENT_SIDEBAR_MODULES:
            raise ValueError(f"Unsupported notification module: {module_slug}")

        clean_title = (title or "Notification").strip()[:200]
        clean_message = (message or clean_title).strip()

        seen_users: set[UUID] = set()
        rows: list[dict] = []
        now = datetime.now(timezone.utc)

        for student_id, user_id in recipients:
            if exclude_user_id is not None and user_id == exclude_user_id:
                continue
            if user_id in seen_users:
                continue
            seen_users.add(user_id)
            rows.append(
                {
                    "id": uuid4(),
                    "user_id": user_id,
                    "student_id": student_id,
                    "announcement_id": announcement_id,
                    "community_post_id": community_post_id,
                    "module_slug": module_slug,
                    "notification_type": notification_type,
                    "title": clean_title,
                    "message": clean_message,
                    "reference_id": reference_id,
                    "reference_type": reference_type,
                    "is_read": False,
                    "created_at": now,
                    "read_at": None,
                }
            )

        if not rows:
            return 0

        stmt = (
            pg_insert(Notification)
            .values(rows)
            .on_conflict_do_nothing(
                index_elements=[
                    Notification.user_id,
                    Notification.module_slug,
                    Notification.notification_type,
                    Notification.reference_type,
                    Notification.reference_id,
                ],
                index_where=_DEDUP_INDEX_WHERE,
            )
        )
        result = db.execute(stmt)
        db.flush()
        return result.rowcount or 0

    @classmethod
    def notify_students_for_batches(
        cls,
        db: Session,
        batch_ids: Iterable[UUID],
        *,
        module_slug: str,
        notification_type: str,
        title: str,
        message: str,
        reference_id: UUID,
        reference_type: str,
        announcement_id: UUID | None = None,
        community_post_id: UUID | None = None,
        exclude_user_id: UUID | None = None,
    ) -> int:
        target_batches = list({bid for bid in batch_ids if bid is not None})
        if not target_batches:
            return 0

        today = date.today()
        rows = db.execute(
            select(Student.id, User.id)
            .join(User, User.id == Student.user_id)
            .join(StudentEnrollment, StudentEnrollment.student_id == Student.id)
            .where(
                User.is_active.is_(True),
                Student.status == "ACTIVE",
                StudentEnrollment.batch_id.in_(target_batches),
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
            .distinct()
        ).all()

        recipients = [(row[0], row[1]) for row in rows]
        return cls._insert_notifications(
            db,
            recipients,
            module_slug=module_slug,
            notification_type=notification_type,
            title=title,
            message=message,
            reference_id=reference_id,
            reference_type=reference_type,
            announcement_id=announcement_id,
            community_post_id=community_post_id,
            exclude_user_id=exclude_user_id,
        )

    @classmethod
    def notify_all_active_students(
        cls,
        db: Session,
        *,
        module_slug: str,
        notification_type: str,
        title: str,
        message: str,
        reference_id: UUID,
        reference_type: str,
        announcement_id: UUID | None = None,
        community_post_id: UUID | None = None,
        exclude_user_id: UUID | None = None,
    ) -> int:
        rows = db.execute(
            select(Student.id, User.id)
            .join(User, User.id == Student.user_id)
            .where(
                User.is_active.is_(True),
                Student.status == "ACTIVE",
            )
            .distinct()
        ).all()

        recipients = [(row[0], row[1]) for row in rows]
        return cls._insert_notifications(
            db,
            recipients,
            module_slug=module_slug,
            notification_type=notification_type,
            title=title,
            message=message,
            reference_id=reference_id,
            reference_type=reference_type,
            announcement_id=announcement_id,
            community_post_id=community_post_id,
            exclude_user_id=exclude_user_id,
        )

    @classmethod
    def notify_student_ids(
        cls,
        db: Session,
        student_ids: Iterable[UUID],
        *,
        module_slug: str,
        notification_type: str,
        title: str,
        message: str,
        reference_id: UUID,
        reference_type: str,
        exclude_user_id: UUID | None = None,
    ) -> int:
        target_students = list({sid for sid in student_ids if sid is not None})
        if not target_students:
            return 0

        rows = db.execute(
            select(Student.id, User.id)
            .join(User, User.id == Student.user_id)
            .where(
                User.is_active.is_(True),
                Student.status == "ACTIVE",
                Student.id.in_(target_students),
            )
            .distinct()
        ).all()

        recipients = [(row[0], row[1]) for row in rows]
        return cls._insert_notifications(
            db,
            recipients,
            module_slug=module_slug,
            notification_type=notification_type,
            title=title,
            message=message,
            reference_id=reference_id,
            reference_type=reference_type,
            exclude_user_id=exclude_user_id,
        )

    @classmethod
    def notify_user_ids(
        cls,
        db: Session,
        user_ids: Iterable[UUID],
        *,
        module_slug: str,
        notification_type: str,
        title: str,
        message: str,
        reference_id: UUID,
        reference_type: str,
        exclude_user_id: UUID | None = None,
    ) -> int:
        target_users = list({uid for uid in user_ids if uid is not None})
        if not target_users:
            return 0

        rows = db.execute(
            select(Student.id, User.id)
            .join(User, User.id == Student.user_id)
            .where(
                User.is_active.is_(True),
                Student.status == "ACTIVE",
                User.id.in_(target_users),
            )
            .distinct()
        ).all()

        recipients = [(row[0], row[1]) for row in rows]
        return cls._insert_notifications(
            db,
            recipients,
            module_slug=module_slug,
            notification_type=notification_type,
            title=title,
            message=message,
            reference_id=reference_id,
            reference_type=reference_type,
            exclude_user_id=exclude_user_id,
        )

    def _compute_badge_counts(self, user_id: UUID) -> tuple[dict[str, int], int]:
        counts: dict[str, int] = {slug: 0 for slug in STUDENT_SIDEBAR_MODULES}

        rows = self.db.execute(
            select(Notification.module_slug, func.count(Notification.id))
            .where(
                Notification.user_id == user_id,
                Notification.is_read.is_(False),
                Notification.module_slug.in_(STUDENT_SIDEBAR_MODULES),
            )
            .group_by(Notification.module_slug)
        ).all()

        for slug, total in rows:
            if slug in counts:
                counts[slug] = int(total or 0)

        return counts, sum(counts.values())

    def get_sidebar_badges(self, current_user: User) -> dict:
        self._ensure_student(self.db, current_user)
        counts, total_unread = self._compute_badge_counts(current_user.id)
        return {
            "success": True,
            "counts": counts,
            "total_unread": total_unread,
        }

    def mark_module_read(self, current_user: User, module_slug: str) -> dict:
        self._ensure_student(self.db, current_user)
        if module_slug not in STUDENT_SIDEBAR_MODULES:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid student sidebar module.",
            )

        now = datetime.now(timezone.utc)
        try:
            (
                self.db.query(Notification)
                .filter(
                    Notification.user_id == current_user.id,
                    Notification.module_slug == module_slug,
                    Notification.is_read.is_(False),
                )
                .update(
                    {
                        Notification.is_read: True,
                        Notification.read_at: now,
                    },
                    synchronize_session=False,
                )
            )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

        _, total_unread = self._compute_badge_counts(current_user.id)
        return {
            "success": True,
            "module": module_slug,
            "unread_count": 0,
            "total_unread": total_unread,
        }

    def list_notifications(
        self,
        current_user: User,
        *,
        page: int = 1,
        page_size: int = 20,
        module_slug: str | None = None,
    ) -> dict:
        self._ensure_student(self.db, current_user)
        if module_slug is not None and module_slug not in STUDENT_SIDEBAR_MODULES:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid student sidebar module.",
            )

        query = self.db.query(Notification).filter(
            Notification.user_id == current_user.id
        )
        if module_slug is not None:
            query = query.filter(Notification.module_slug == module_slug)

        total = query.count()
        items = (
            query.order_by(Notification.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )
        _, total_unread = self._compute_badge_counts(current_user.id)

        return {
            "success": True,
            "items": items,
            "total": total,
            "unread_count": total_unread,
            "page": page,
            "page_size": page_size,
        }

    def mark_single_notification_read(
        self,
        current_user: User,
        notification_id: UUID,
    ) -> Notification:
        self._ensure_student(self.db, current_user)
        notification = (
            self.db.query(Notification)
            .filter(
                Notification.id == notification_id,
                Notification.user_id == current_user.id,
            )
            .first()
        )
        if notification is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Notification not found.",
            )

        if not notification.is_read:
            try:
                notification.is_read = True
                notification.read_at = datetime.now(timezone.utc)
                self.db.commit()
                self.db.refresh(notification)
            except Exception:
                self.db.rollback()
                raise

        return notification

    def mark_all_read(self, current_user: User) -> dict:
        self._ensure_student(self.db, current_user)
        now = datetime.now(timezone.utc)
        try:
            updated_count = (
                self.db.query(Notification)
                .filter(
                    Notification.user_id == current_user.id,
                    Notification.is_read.is_(False),
                )
                .update(
                    {
                        Notification.is_read: True,
                        Notification.read_at: now,
                    },
                    synchronize_session=False,
                )
            )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

        return {
            "success": True,
            "message": "All notifications marked as read.",
            "updated_count": int(updated_count or 0),
            "total_unread": 0,
        }
