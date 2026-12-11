
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.models.identity import User
from app.models.notification import Announcement, Notification
from app.models.people import Student
from app.repositories.notification_repository import NotificationRepository


class NotificationService:
    def __init__(self, db: Session):
        self.db = db
        self.repository = NotificationRepository(db)

    @staticmethod
    def _role(user: User) -> str:
        return user.role.code.upper()

    def _ensure_manager(self, user: User):
        if not user.is_active:
            raise HTTPException(403, "Inactive accounts cannot manage announcements.")

        if self._role(user) not in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }:
            raise HTTPException(403, "You cannot manage announcements.")

    def _validate_audience(self, audience: str, batch_id):
        if audience not in {"ALL", "FACULTY", "STUDENTS", "BATCH"}:
            raise HTTPException(422, "Invalid announcement audience.")

        if audience == "BATCH" and batch_id is None:
            raise HTTPException(422, "Select a batch for this announcement.")

        if audience != "BATCH" and batch_id is not None:
            raise HTTPException(
                422,
                "A batch can only be selected for BATCH audience.",
            )

    def create_announcement(self, payload, current_user: User):
        self._ensure_manager(current_user)

        data = payload.model_dump(exclude={"status"})
        self._validate_audience(
            data["audience"],
            data.get("target_batch_id"),
        )

        try:
            announcement = Announcement(
                **data,
                status="DRAFT",
                created_by=current_user.id,
            )

            self.repository.create_announcement(announcement)
            self.db.commit()
            self.db.refresh(announcement)

            return announcement

        except Exception:
            self.db.rollback()
            raise

    def update_announcement(
        self,
        announcement_id: UUID,
        payload,
        current_user: User,
    ):
        self._ensure_manager(current_user)

        announcement = self.repository.get_announcement(announcement_id)

        if announcement is None:
            raise HTTPException(404, "Announcement not found.")

        if announcement.status != "DRAFT":
            raise HTTPException(
                400,
                "Only draft announcements can be edited.",
            )

        changes = payload.model_dump(exclude_unset=True)

        audience = changes.get("audience", announcement.audience)
        batch_id = changes.get(
            "target_batch_id",
            announcement.target_batch_id,
        )

        self._validate_audience(audience, batch_id)

        try:
            for field, value in changes.items():
                setattr(announcement, field, value)

            announcement.updated_at = datetime.now(timezone.utc)

            self.db.commit()
            self.db.refresh(announcement)

            return announcement

        except Exception:
            self.db.rollback()
            raise

    def publish_announcement(
        self,
        announcement_id: UUID,
        current_user: User,
    ):
        self._ensure_manager(current_user)

        announcement = self.repository.get_announcement(announcement_id)

        if announcement is None:
            raise HTTPException(404, "Announcement not found.")

        if announcement.status != "DRAFT":
            raise HTTPException(
                400,
                "Only draft announcements can be published.",
            )

        recipients = self.repository.get_active_recipients(
            announcement.audience,
            announcement.target_batch_id,
        )

        try:
            announcement.status = "PUBLISHED"
            announcement.published_at = datetime.now(timezone.utc)
            announcement.updated_at = datetime.now(timezone.utc)

            self.db.flush()

            recipient_ids = [user.id for user in recipients]
            student_by_user = {}
            if recipient_ids:
                student_rows = (
                    self.db.query(Student.user_id, Student.id)
                    .filter(
                        Student.user_id.in_(recipient_ids),
                        Student.status == "ACTIVE",
                    )
                    .all()
                )
                student_by_user = {uid: sid for uid, sid in student_rows}

            notifications = [
                Notification(
                    user_id=user.id,
                    student_id=student_by_user.get(user.id),
                    announcement_id=announcement.id,
                    module_slug=(
                        "announcements"
                        if user.id in student_by_user
                        else None
                    ),
                    notification_type=(
                        "ANNOUNCEMENT"
                        if user.id in student_by_user
                        else None
                    ),
                    reference_id=(
                        announcement.id
                        if user.id in student_by_user
                        else None
                    ),
                    reference_type=(
                        "ANNOUNCEMENT"
                        if user.id in student_by_user
                        else None
                    ),
                    title=announcement.title,
                    message=announcement.message,
                    is_read=False,
                )
                for user in recipients
            ]

            self.repository.create_notifications(notifications)

            self.db.commit()
            self.db.refresh(announcement)

            return {
                "message": "Announcement published successfully.",
                "announcement": announcement,
                "recipients_count": len(recipients),
            }

        except Exception:
            self.db.rollback()
            raise

    def archive_announcement(
        self,
        announcement_id: UUID,
        current_user: User,
    ):
        self._ensure_manager(current_user)

        announcement = self.repository.get_announcement(announcement_id)

        if announcement is None:
            raise HTTPException(404, "Announcement not found.")

        if announcement.status == "ARCHIVED":
            raise HTTPException(400, "Announcement is already archived.")

        try:
            announcement.status = "ARCHIVED"
            announcement.updated_at = datetime.now(timezone.utc)

            self.db.commit()
            self.db.refresh(announcement)

            return announcement

        except Exception:
            self.db.rollback()
            raise

    def list_announcements(self, current_user: User):
        self._ensure_manager(current_user)
        items = self.repository.list_announcements()

        return {
            "items": items,
            "total": len(items),
        }

    def list_my_notifications(
        self,
        current_user: User,
        page: int = 1,
        page_size: int = 20,
    ):
        if not current_user.is_active:
            raise HTTPException(403, "Inactive accounts cannot view notifications.")

        if page < 1 or page_size < 1 or page_size > 100:
            raise HTTPException(422, "Invalid pagination values.")

        return self.repository.list_user_notifications(
            current_user.id,
            page,
            page_size,
        )

    def mark_notification_read(
        self,
        notification_id: UUID,
        current_user: User,
    ):
        if not current_user.is_active:
            raise HTTPException(403, "Inactive accounts cannot access notifications.")

        notification = self.repository.get_user_notification(
            notification_id,
            current_user.id,
        )

        if notification is None:
            raise HTTPException(404, "Notification not found.")

        if not notification.is_read:
            try:
                self.repository.mark_notification_read(notification)
                self.db.commit()
                self.db.refresh(notification)

            except Exception:
                self.db.rollback()
                raise

        return notification

    def mark_all_notifications_read(self, current_user: User):
        if not current_user.is_active:
            raise HTTPException(403, "Inactive accounts cannot access notifications.")

        try:
            updated_count = self.repository.mark_all_notifications_read(
                current_user.id
            )
            self.db.commit()

            return {
                "message": "All notifications marked as read.",
                "updated_count": updated_count,
            }

        except Exception:
            self.db.rollback()
            raise
