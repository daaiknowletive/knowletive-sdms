
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.roles import RoleCode
from app.models.identity import User, Role
from app.models.notification import Notification
from app.models.suggestions import Suggestion
from app.repositories.suggestions_repository import SuggestionsRepository


class SuggestionsService:

    def __init__(self, db: Session):
        self.db = db
        self.repository = SuggestionsRepository(db)

    @staticmethod
    def _role(user: User) -> str:
        return user.role.code.upper()

    @staticmethod
    def _response(suggestion: Suggestion):
        return {
            "id": suggestion.id,
            "submitted_by_id": suggestion.submitted_by_id,
            "category": suggestion.category,
            "subject": suggestion.subject,
            "description": suggestion.description,
            "created_at": suggestion.created_at,
            "submitted_by_name": (
                suggestion.submitted_by.full_name
                if suggestion.submitted_by
                else "Unknown User"
            ),

            # Super Admin reply details
            "admin_reply": suggestion.admin_reply,
            "replied_by_id": suggestion.replied_by_id,
            "replied_at": suggestion.replied_at,
            "replied_by_name": (
                suggestion.replied_by.full_name
                if suggestion.replied_by
                else None
            ),
        }

    # ==========================================
    # CREATE SUGGESTION
    # ==========================================

    def create(self, payload: dict, current_user: User):

        if self._role(current_user) != RoleCode.COLLEGE_FACULTY.value:
            raise HTTPException(
                status_code=403,
                detail="Only College Faculty can submit suggestions.",
            )

        suggestion = Suggestion(
            submitted_by_id=current_user.id,
            category=payload["category"],
            subject=payload["subject"],
            description=payload["description"],
        )

        try:
            self.repository.create(suggestion)
            self.db.flush()
            self.db.refresh(suggestion)

            # Notify active Super Admin and Faculty accounts.
            recipients = (
                self.db.query(User)
                .join(Role, User.role_id == Role.id)
                .filter(
                    User.is_active.is_(True),
                    Role.code.in_([
                        RoleCode.SUPER_ADMIN.value,
                        RoleCode.FACULTY.value,
                    ]),
                )
                .all()
            )

            notifications = [
                Notification(
                    user_id=user.id,
                    title="New Suggestion Received",
                    message=(
                        f"{current_user.full_name} submitted a new suggestion.\n"
                        f"Category: {suggestion.category}\n"
                        f"Subject: {suggestion.subject}"
                    ),
                    is_read=False,
                )
                for user in recipients
            ]

            if notifications:
                self.db.add_all(notifications)

            self.db.commit()
            self.db.refresh(suggestion)

            return self._response(suggestion)

        except Exception:
            self.db.rollback()
            raise

    # ==========================================
    # SUPER ADMIN REPLY TO SUGGESTION
    # ==========================================

    def reply_to_suggestion(
        self,
        suggestion_id: UUID,
        payload: dict,
        current_user: User,
    ):

        # Only Super Admin can reply.
        if self._role(current_user) != RoleCode.SUPER_ADMIN.value:
            raise HTTPException(
                status_code=403,
                detail="Only Super Admin can reply to suggestions.",
            )

        suggestion = self.repository.get_by_id(suggestion_id)

        if suggestion is None:
            raise HTTPException(
                status_code=404,
                detail="Suggestion not found.",
            )

        admin_reply = payload["admin_reply"].strip()

        if not admin_reply:
            raise HTTPException(
                status_code=400,
                detail="Reply cannot be empty.",
            )

        try:
            # Save or update the Super Admin reply.
            suggestion.admin_reply = admin_reply
            suggestion.replied_by_id = current_user.id
            suggestion.replied_at = datetime.now(timezone.utc)

            self.db.flush()

            # Notify the College Faculty member who submitted it.
            notification = Notification(
                user_id=suggestion.submitted_by_id,
                title="Suggestion Reply Received",
                message=(
                    f"Your suggestion has received a Super Admin reply.\n"
                    f"Category: {suggestion.category}\n"
                    f"Subject: {suggestion.subject}\n"
                    f"Reply: {admin_reply}"
                ),
                is_read=False,
            )

            self.db.add(notification)

            self.db.commit()
            self.db.refresh(suggestion)

            return self._response(suggestion)

        except Exception:
            self.db.rollback()
            raise

    # ==========================================
    # LIST SUGGESTIONS
    # ==========================================

    def list_suggestions(
        self,
        current_user: User,
        page: int = 1,
        page_size: int = 20,
    ):

        offset = (page - 1) * page_size
        role = self._role(current_user)

        if role == RoleCode.COLLEGE_FACULTY.value:
            items, total = self.repository.list_by_submitter(
                submitter_id=current_user.id,
                offset=offset,
                limit=page_size,
            )

        elif role in {
            RoleCode.FACULTY.value,
            RoleCode.SUPER_ADMIN.value,
        }:
            items, total = self.repository.list_all(
                offset=offset,
                limit=page_size,
            )

        else:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to view suggestions.",
            )

        return {
            "items": [
                self._response(item)
                for item in items
            ],
            "total": total,
            "page": page,
            "page_size": page_size,
        }

    # ==========================================
    # GET SINGLE SUGGESTION
    # ==========================================

    def get_suggestion(
        self,
        suggestion_id: UUID,
        current_user: User,
    ):

        suggestion = self.repository.get_by_id(suggestion_id)

        if suggestion is None:
            raise HTTPException(
                status_code=404,
                detail="Suggestion not found.",
            )

        role = self._role(current_user)

        if role == RoleCode.COLLEGE_FACULTY.value:
            if suggestion.submitted_by_id != current_user.id:
                raise HTTPException(
                    status_code=403,
                    detail="You can only access your own suggestions.",
                )

        elif role not in {
            RoleCode.FACULTY.value,
            RoleCode.SUPER_ADMIN.value,
        }:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to access this suggestion.",
            )

        return self._response(suggestion)
