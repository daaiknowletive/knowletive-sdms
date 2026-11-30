
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import require_permissions
from app.core.permissions import PermissionCode
from app.db.session import get_db

from app.schemas.suggestions import (
    SuggestionCreate,
    SuggestionReplyCreate,
    SuggestionResponse,
    SuggestionPaginatedResponse,
)

from app.services.suggestions_service import SuggestionsService


router = APIRouter(
    prefix="/suggestions",
    tags=["Suggestions"],
)


# ==========================================
# CREATE SUGGESTION
# College Faculty only
# ==========================================

@router.post(
    "",
    response_model=SuggestionResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_suggestion(
    payload: SuggestionCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.SUGGESTIONS_SUBMIT.value
        )
    ),
):
    return SuggestionsService(db).create(
        payload.model_dump(),
        current_user,
    )


# ==========================================
# LIST SUGGESTIONS
# ==========================================

@router.get(
    "",
    response_model=SuggestionPaginatedResponse,
)
def list_suggestions(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.SUGGESTIONS_VIEW.value
        )
    ),
):
    return SuggestionsService(db).list_suggestions(
        current_user=current_user,
        page=page,
        page_size=page_size,
    )


# ==========================================
# REPLY TO SUGGESTION
# Super Admin only
# ==========================================

@router.post(
    "/{suggestion_id}/reply",
    response_model=SuggestionResponse,
    status_code=status.HTTP_200_OK,
)
def reply_to_suggestion(
    suggestion_id: UUID,
    payload: SuggestionReplyCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.SUGGESTIONS_VIEW.value
        )
    ),
):
    return SuggestionsService(db).reply_to_suggestion(
        suggestion_id=suggestion_id,
        payload=payload.model_dump(),
        current_user=current_user,
    )


# ==========================================
# GET SUGGESTION DETAILS
# ==========================================

@router.get(
    "/{suggestion_id}",
    response_model=SuggestionResponse,
)
def get_suggestion(
    suggestion_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.SUGGESTIONS_VIEW.value
        )
    ),
):
    return SuggestionsService(db).get_suggestion(
        suggestion_id,
        current_user,
    )
