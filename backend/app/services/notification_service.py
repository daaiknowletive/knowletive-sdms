
from datetime import datetime, timezone
import logging
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.models.identity import User
from app.models.notification import Announcement, Notification
from app.models.organization import Batch, Course
from app.models.people import Student
from app.repositories.notification_repository import NotificationRepository
from app.services.email_notification_service import EmailNotificationService


logger = logging.getLogger(__name__)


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

    def _validate_audience(
        self,
        audience: str,
        batch_id=None,
        course_id=None,
        student_ids: list[UUID] | None = None,
    ):
        allowed = {"ALL", "FACULTY", "STUDENTS", "BATCH", "COURSE", "SELECTED_STUDENTS"}
        if audience not in allowed:
            raise HTTPException(422, "Invalid announcement audience.")

        if audience == "BATCH":
            if batch_id is None:
                raise HTTPException(422, "Select a batch for this announcement.")
            if course_id is not None or student_ids:
                raise HTTPException(422, "Only a batch can be selected for BATCH audience.")
            if self.db.query(Batch.id).filter(Batch.id == batch_id).first() is None:
                raise HTTPException(404, "Target batch not found.")
            return

        if audience == "COURSE":
            if course_id is None:
                raise HTTPException(422, "Select a course for this announcement.")
            if batch_id is not None or student_ids:
                raise HTTPException(422, "Only a course can be selected for COURSE audience.")
            if self.db.query(Course.id).filter(Course.id == course_id).first() is None:
                raise HTTPException(404, "Target course not found.")
            return

        if audience == "SELECTED_STUDENTS":
            if not student_ids:
                raise HTTPException(422, "Select at least one student for this announcement.")
            if batch_id is not None or course_id is not None:
                raise HTTPException(422, "Only students can be selected for SELECTED_STUDENTS audience.")
            return

        if batch_id is not None or course_id is not None or student_ids:
            raise HTTPException(
                422,
                "Targeted filters can only be set for BATCH, COURSE, or SELECTED_STUDENTS audiences.",
            )

    def _resolve_target_students(self, student_ids: list[UUID]) -> list[Student]:
        unique_ids = list(dict.fromkeys(student_ids))
        if not unique_ids:
            return []
        students = (
            self.db.query(Student)
            .filter(
                Student.id.in_(unique_ids),
                Student.status == "ACTIVE",
            )
            .all()
        )
        if len(students) != len(unique_ids):
            raise HTTPException(422, "One or more selected students are invalid or inactive.")
        return students

    def create_announcement(self, payload, current_user: User):
        self._ensure_manager(current_user)

        data = payload.model_dump(exclude={"status", "target_student_ids"})
        student_ids = list(payload.target_student_ids or [])
        self._validate_audience(
            data["audience"],
            data.get("target_batch_id"),
            data.get("target_course_id"),
            student_ids,
        )

        try:
            announcement = Announcement(
                **data,
                status="DRAFT",
                created_by=current_user.id,
            )
            if data["audience"] == "SELECTED_STUDENTS":
                announcement.target_students = self._resolve_target_students(student_ids)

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
        student_ids_provided = "target_student_ids" in changes
        raw_student_ids = changes.pop("target_student_ids", None)

        audience = changes.get("audience", announcement.audience)
        batch_id = changes.get(
            "target_batch_id",
            announcement.target_batch_id,
        )
        course_id = changes.get(
            "target_course_id",
            announcement.target_course_id,
        )
        student_ids = (
            raw_student_ids
            if student_ids_provided
            else announcement.target_student_ids
        )

        self._validate_audience(audience, batch_id, course_id, student_ids)

        try:
            for field, value in changes.items():
                setattr(announcement, field, value)

            if audience != "SELECTED_STUDENTS":
                announcement.target_students = []
            elif student_ids_provided:
                announcement.target_students = self._resolve_target_students(
                    raw_student_ids or []
                )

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
            batch_id=announcement.target_batch_id,
            course_id=announcement.target_course_id,
            student_ids=announcement.target_student_ids,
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

            email_queued_count = 0
            try:
                email_svc = EmailNotificationService(self.db)
                queued_ids = email_svc.enqueue_notice_emails(
                    announcement=announcement,
                    recipients=recipients,
                    triggered_by_user_id=current_user.id,
                )
                if queued_ids:
                    self.db.commit()
                    email_svc.trigger_async_dispatch(queued_ids)
                    email_queued_count = len(queued_ids)
            except Exception:
                logger.exception(
                    "Failed to queue notice emails for announcement %s",
                    announcement.id,
                )
                self.db.rollback()

            return {
                "message": "Announcement published successfully.",
                "announcement": announcement,
                "recipients_count": len(recipients),
                "email_queued_count": email_queued_count,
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
