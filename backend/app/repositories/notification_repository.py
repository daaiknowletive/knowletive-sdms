
from datetime import date, datetime, timezone
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.models.identity import User, Role
from app.models.organization import Batch
from app.models.people import (
    Student,
    StudentEnrollment,
    Faculty,
    FacultyBatchAssignment,
)
from app.models.notification import Announcement, Notification


class NotificationRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_announcement(self, announcement_id: UUID):
        return (
            self.db.query(Announcement)
            .filter(Announcement.id == announcement_id)
            .first()
        )

    def create_announcement(self, announcement: Announcement):
        self.db.add(announcement)
        self.db.flush()
        return announcement

    def list_announcements(self):
        return (
            self.db.query(Announcement)
            .order_by(Announcement.created_at.desc())
            .all()
        )

    def get_active_recipients(
        self,
        audience: str,
        batch_id=None,
        course_id=None,
        student_ids: list[UUID] | None = None,
    ):
        query = self.db.query(User).filter(User.is_active.is_(True))

        if audience == "ALL":
            return query.all()

        if audience == "FACULTY":
            return (
                query.join(Role, User.role_id == Role.id)
                .filter(
                    Role.code.in_([
                        RoleCode.FACULTY.value,
                        RoleCode.COLLEGE_FACULTY.value,
                    ])
                )
                .all()
            )

        if audience == "STUDENTS":
            return (
                query.join(Student, Student.user_id == User.id)
                .filter(Student.status == "ACTIVE")
                .all()
            )

        if audience == "BATCH":
            if batch_id is None:
                return []

            today = date.today()

            student_users = (
                self.db.query(User)
                .join(Student, Student.user_id == User.id)
                .join(
                    StudentEnrollment,
                    StudentEnrollment.student_id == Student.id,
                )
                .filter(
                    User.is_active.is_(True),
                    Student.status == "ACTIVE",
                    StudentEnrollment.batch_id == batch_id,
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

            faculty_users = (
                self.db.query(User)
                .join(Faculty, Faculty.user_id == User.id)
                .join(
                    FacultyBatchAssignment,
                    FacultyBatchAssignment.faculty_id == Faculty.id,
                )
                .filter(
                    User.is_active.is_(True),
                    Faculty.is_active.is_(True),
                    FacultyBatchAssignment.batch_id == batch_id,
                    FacultyBatchAssignment.is_active.is_(True),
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

            recipients = {
                user.id: user
                for user in student_users + faculty_users
            }

            return list(recipients.values())

        if audience == "COURSE":
            if course_id is None:
                return []

            today = date.today()
            return (
                self.db.query(User)
                .join(Student, Student.user_id == User.id)
                .join(
                    StudentEnrollment,
                    StudentEnrollment.student_id == Student.id,
                )
                .join(Batch, Batch.id == StudentEnrollment.batch_id)
                .filter(
                    User.is_active.is_(True),
                    Student.status == "ACTIVE",
                    Batch.course_id == course_id,
                    Batch.is_active.is_(True),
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
                .all()
            )

        if audience == "SELECTED_STUDENTS":
            if not student_ids:
                return []

            return (
                self.db.query(User)
                .join(Student, Student.user_id == User.id)
                .filter(
                    User.is_active.is_(True),
                    Student.status == "ACTIVE",
                    Student.id.in_(student_ids),
                )
                .distinct()
                .all()
            )

        return []

    def create_notifications(self, notifications: list[Notification]):
        if notifications:
            self.db.add_all(notifications)
            self.db.flush()

        return notifications

    def list_user_notifications(
        self,
        user_id: UUID,
        page: int = 1,
        page_size: int = 20,
    ):
        query = self.db.query(Notification).filter(
            Notification.user_id == user_id
        )

        total = query.count()

        items = (
            query.order_by(Notification.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )

        unread_count = query.filter(
            Notification.is_read.is_(False)
        ).count()

        return {
            "items": items,
            "total": total,
            "unread_count": unread_count,
        }

    def get_user_notification(
        self,
        notification_id: UUID,
        user_id: UUID,
    ):
        return (
            self.db.query(Notification)
            .filter(
                Notification.id == notification_id,
                Notification.user_id == user_id,
            )
            .first()
        )

    def mark_notification_read(self, notification: Notification):
        notification.is_read = True
        notification.read_at = datetime.now(timezone.utc)
        self.db.flush()
        return notification

    def mark_all_notifications_read(self, user_id: UUID):
        now = datetime.now(timezone.utc)

        return (
            self.db.query(Notification)
            .filter(
                Notification.user_id == user_id,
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
