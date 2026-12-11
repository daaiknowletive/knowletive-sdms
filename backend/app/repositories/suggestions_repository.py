from uuid import UUID

from sqlalchemy.orm import Session, joinedload

from app.models.suggestions import Suggestion


class SuggestionsRepository:

    def __init__(self, db: Session):
        self.db = db

    # -----------------------------------------
    # CREATE SUGGESTION
    # -----------------------------------------
    def create(self, suggestion: Suggestion):
        self.db.add(suggestion)
        self.db.flush()
        return suggestion

    # -----------------------------------------
    # GET SUGGESTION BY ID
    # -----------------------------------------
    def get_by_id(self, suggestion_id: UUID):
        return (
            self.db.query(Suggestion)
            .filter(Suggestion.id == suggestion_id)
            .first()
        )

    # -----------------------------------------
    # GET ALL SUGGESTIONS
    # Faculty and Super Admin
    # -----------------------------------------
    def list_all(
        self,
        offset: int = 0,
        limit: int = 20,
    ):
        query = self.db.query(Suggestion)

        total = query.count()

        items = (
            query.options(
                joinedload(Suggestion.submitted_by),
                joinedload(Suggestion.replied_by),
            )
            .order_by(Suggestion.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        return items, total

    # -----------------------------------------
    # GET OWN SUGGESTIONS
    # College Faculty
    # -----------------------------------------
    def list_by_submitter(
        self,
        submitter_id: UUID,
        offset: int = 0,
        limit: int = 20,
    ):
        query = (
            self.db.query(Suggestion)
            .filter(
                Suggestion.submitted_by_id == submitter_id
            )
        )

        total = query.count()

        items = (
            query.options(
                joinedload(Suggestion.submitted_by),
                joinedload(Suggestion.replied_by),
            )
            .order_by(Suggestion.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        return items, total