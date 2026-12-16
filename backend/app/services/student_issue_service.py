
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.models.identity import User
from app.models.student_issues import StudentIssue, StudentIssueMessage
from app.repositories.student_issue_repository import (
    StudentIssueRepository,
)
from app.services.student_notification_service import StudentNotificationService


class StudentIssueService:
    def __init__(self, db: Session):
        self.db = db
        self.repository = StudentIssueRepository(db)

    # --------------------------------------------------
    # ROLE HELPERS
    # --------------------------------------------------

    @staticmethod
    def _role(user: User) -> str:
        return user.role.code.upper()

    @staticmethod
    def _is_admin(user: User) -> bool:
        return StudentIssueService._role(user) in {
            RoleCode.SUPER_ADMIN.value,
            RoleCode.ADMIN.value,
        }

    # --------------------------------------------------
    # RESPONSE FORMATTERS
    # --------------------------------------------------

    def _issue_response(
        self,
        issue,
        include_messages=False,
        faculty_names: list[str] | None = None,
    ):
        """
        Return issue information with student, batch and
        assigned faculty names.
        """

        if faculty_names is None:
            faculty_names = self.repository.get_faculty_names_for_batch(
                issue.batch_id
            )

        student_obj = issue.student
        student_pic = student_obj.profile_photo_url if student_obj else None
        student_user_id = student_obj.user_id if student_obj else None

        result = {
            "id": issue.id,
            "student_id": issue.student_id,
            "batch_id": issue.batch_id,

            "student_name": (
                student_obj.user.full_name
                if student_obj and student_obj.user
                else "Unknown Student"
            ),
            "student_profile_pic_url": student_pic,
            "profile_photo_url": student_pic,
            "profile_pic_url": student_pic,

            "batch_name": (
                issue.batch.name
                if issue.batch
                else "Unknown Batch"
            ),

            "faculty_name": (
                ", ".join(faculty_names)
                if faculty_names
                else "Not Assigned"
            ),

            "category": issue.category,
            "subject": issue.subject,
            "description": issue.description,
            "status": issue.status,
            "priority": issue.priority,
            "created_at": issue.created_at,
            "updated_at": issue.updated_at,
        }

        if include_messages:
            messages = self.repository.list_messages(issue.id)

            result["messages"] = [
                self._message_response(
                    message,
                    student_user_id=student_user_id,
                    student_profile_pic_url=student_pic,
                )
                for message in messages
            ]

        return result

    @staticmethod
    def _message_response(
        message,
        student_user_id: UUID | None = None,
        student_profile_pic_url: str | None = None,
    ):
        """
        Return conversation message with sender name and role.
        """

        sender = message.sender
        sender_pic = (
            student_profile_pic_url
            if student_user_id is not None and message.sender_id == student_user_id
            else None
        )

        return {
            "id": message.id,
            "issue_id": message.issue_id,
            "sender_id": message.sender_id,

            "sender_name": (
                sender.full_name
                if sender
                else "Unknown User"
            ),

            "sender_role": (
                sender.role.name
                if sender and sender.role
                else "Unknown Role"
            ),
            "sender_profile_pic_url": sender_pic,

            "message": message.message,
            "created_at": message.created_at,
        }

    # --------------------------------------------------
    # STUDENT VALIDATION
    # --------------------------------------------------

    def _get_student(self, user: User):
        if self._role(user) != RoleCode.STUDENT.value:
            raise HTTPException(
                status_code=403,
                detail="Only students can perform this action.",
            )

        student = self.repository.get_student(user.id)

        if student is None or student.status.upper() != "ACTIVE":
            raise HTTPException(
                status_code=403,
                detail="Active student profile not found.",
            )

        return student

    # --------------------------------------------------
    # FACULTY VALIDATION
    # --------------------------------------------------

    def _get_faculty(self, user: User):
        if self._role(user) != RoleCode.FACULTY.value:
            raise HTTPException(
                status_code=403,
                detail="Only faculty members can perform this action.",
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

    # --------------------------------------------------
    # ISSUE AUTHORIZATION
    # --------------------------------------------------

    def _get_authorized_issue(
        self,
        issue_id: UUID,
        current_user: User,
    ):
        issue = self.repository.get_issue_by_id(issue_id)

        if issue is None:
            raise HTTPException(
                status_code=404,
                detail="Issue not found.",
            )

        role = self._role(current_user)

        if role == RoleCode.STUDENT.value:
            student = self._get_student(current_user)

            if issue.student_id != student.id:
                raise HTTPException(
                    status_code=403,
                    detail="You can only access your own issues.",
                )

        elif role == RoleCode.FACULTY.value:
            faculty = self._get_faculty(current_user)

            if not self.repository.faculty_can_access_issue(
                faculty.id,
                issue,
            ):
                raise HTTPException(
                    status_code=403,
                    detail=(
                        "This issue does not belong to "
                        "your assigned students."
                    ),
                )

        elif not self._is_admin(current_user):
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to access this issue.",
            )

        return issue

    # --------------------------------------------------
    # CREATE ISSUE
    # --------------------------------------------------

    def create_issue(self, payload: dict, current_user: User):
        student = self._get_student(current_user)

        batch_id = self.repository.get_student_active_batch(student.id)

        if batch_id is None:
            raise HTTPException(
                status_code=400,
                detail="You do not have an active batch enrollment.",
            )

        issue = StudentIssue(
            student_id=student.id,
            batch_id=batch_id,
            category=payload["category"],
            subject=payload["subject"],
            description=payload["description"],
            status="OPEN",
            priority="NORMAL",
        )

        try:
            self.repository.create_issue(issue)
            self.db.commit()
            self.db.refresh(issue)

            return self._issue_response(issue)

        except Exception:
            self.db.rollback()
            raise

    # --------------------------------------------------
    # LIST ISSUES
    # --------------------------------------------------

    def list_issues(
        self,
        current_user: User,
        page: int = 1,
        page_size: int = 20,
        issue_status: str | None = None,
    ):
        offset = (page - 1) * page_size
        role = self._role(current_user)

        if issue_status:
            issue_status = issue_status.strip().upper()

            if issue_status not in {
                "OPEN",
                "IN_PROGRESS",
                "RESOLVED",
                "CLOSED",
            }:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid issue status.",
                )

        if role == RoleCode.STUDENT.value:
            student = self._get_student(current_user)

            items, total = self.repository.list_student_issues(
                student.id,
                offset,
                page_size,
                issue_status,
            )

        elif role == RoleCode.FACULTY.value:
            faculty = self._get_faculty(current_user)

            items, total = self.repository.list_faculty_issues(
                faculty.id,
                offset,
                page_size,
                issue_status,
            )

        elif self._is_admin(current_user):
            items, total = self.repository.list_all_issues(
                offset,
                page_size,
                issue_status,
            )

        else:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to view issues.",
            )

        batch_ids = list({issue.batch_id for issue in items})
        faculty_by_batch = self.repository.get_faculty_names_for_batches(
            batch_ids
        )

        return {
            "items": [
                self._issue_response(
                    issue,
                    faculty_names=faculty_by_batch.get(issue.batch_id, []),
                )
                for issue in items
            ],
            "total": total,
            "page": page,
            "page_size": page_size,
        }

    # --------------------------------------------------
    # GET ISSUE DETAILS AND CONVERSATION
    # --------------------------------------------------

    def get_issue(
        self,
        issue_id: UUID,
        current_user: User,
    ):
        issue = self._get_authorized_issue(
            issue_id,
            current_user,
        )

        return self._issue_response(
            issue,
            include_messages=True,
        )

    # --------------------------------------------------
    # ADD CONVERSATION MESSAGE
    # --------------------------------------------------

    def add_message(
        self,
        issue_id: UUID,
        message_text: str,
        current_user: User,
    ):
        issue = self._get_authorized_issue(
            issue_id,
            current_user,
        )

        if issue.status == "CLOSED":
            raise HTTPException(
                status_code=400,
                detail="Cannot reply to a closed issue.",
            )

        message = StudentIssueMessage(
            issue_id=issue.id,
            sender_id=current_user.id,
            message=message_text,
        )

        try:
            self.repository.add_message(message)
            self.db.flush()

            if self._role(current_user) == RoleCode.FACULTY.value:
                if issue.status == "OPEN":
                    issue.status = "IN_PROGRESS"

            if self._role(current_user) != RoleCode.STUDENT.value:
                StudentNotificationService.notify_student_ids(
                    self.db,
                    [issue.student_id],
                    module_slug="report-issue",
                    notification_type="REPLY",
                    title=f"Reply on issue: {issue.subject}",
                    message=message_text.strip()[:180],
                    reference_id=message.id,
                    reference_type="ISSUE_MESSAGE",
                    exclude_user_id=current_user.id,
                )

            self.db.commit()
            self.db.refresh(message)

            stu = issue.student
            return self._message_response(
                message,
                student_user_id=stu.user_id if stu else None,
                student_profile_pic_url=stu.profile_photo_url if stu else None,
            )

        except Exception:
            self.db.rollback()
            raise

    # --------------------------------------------------
    # UPDATE ISSUE STATUS
    # --------------------------------------------------

    def update_status(
        self,
        issue_id: UUID,
        new_status: str,
        current_user: User,
    ):
        if self._role(current_user) not in {
            RoleCode.FACULTY.value,
            RoleCode.ADMIN.value,
            RoleCode.SUPER_ADMIN.value,
        }:
            raise HTTPException(
                status_code=403,
                detail="Students cannot change issue status.",
            )

        issue = self._get_authorized_issue(
            issue_id,
            current_user,
        )

        try:
            previous_status = issue.status
            issue.status = new_status

            if previous_status != new_status:
                StudentNotificationService.notify_student_ids(
                    self.db,
                    [issue.student_id],
                    module_slug="report-issue",
                    notification_type="STATUS_UPDATE",
                    title=f"Issue status updated: {issue.subject}",
                    message=f"Issue status changed to {new_status}.",
                    reference_id=issue.id,
                    reference_type=f"ISSUE_STATUS:{new_status}",
                    exclude_user_id=current_user.id,
                )

            self.db.commit()
            self.db.refresh(issue)

            return self._issue_response(issue)

        except Exception:
            self.db.rollback()
            raise

    # --------------------------------------------------
    # UPDATE ISSUE PRIORITY
    # --------------------------------------------------

    def update_priority(
        self,
        issue_id: UUID,
        priority: str,
        current_user: User,
    ):
        if not self._is_admin(current_user):
            raise HTTPException(
                status_code=403,
                detail="Only administrators can change issue priority.",
            )

        issue = self._get_authorized_issue(
            issue_id,
            current_user,
        )

        try:
            issue.priority = priority

            self.db.commit()
            self.db.refresh(issue)

            return self._issue_response(issue)

        except Exception:
            self.db.rollback()
            raise

    # --------------------------------------------------
    # GLOBAL ISSUE SUMMARY
    # --------------------------------------------------

    def issue_summary(self, current_user: User):
        if not self._is_admin(current_user):
            raise HTTPException(
                status_code=403,
                detail=(
                    "Only administrators can view "
                    "the global issue summary."
                ),
            )

        counts = self.repository.count_by_status()

        summary = {
            "OPEN": 0,
            "IN_PROGRESS": 0,
            "RESOLVED": 0,
            "CLOSED": 0,
        }

        for issue_status, count in counts:
            summary[issue_status] = count

        summary["TOTAL"] = sum(summary.values())

        return summary
