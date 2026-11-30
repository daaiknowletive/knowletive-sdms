
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.permissions import PermissionCode
from app.core.dependencies import require_permissions

from app.schemas.communication import (
    CommunicationMessageCreate,
    CommunicationMessageResponse,
    CommunicationConversationResponse,
    CommunicationConversationDetailResponse,
)

from app.services.communication_service import CommunicationService


router = APIRouter(
    prefix="/communication",
    tags=["Faculty and Student Communication"],
)


@router.get(
    "/conversations",
)
def list_conversations(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.COMMUNICATION_VIEW.value)
    ),
):
    return CommunicationService(db).list_conversations(current_user)


@router.post(
    "/conversations",
    response_model=CommunicationConversationResponse,
    status_code=status.HTTP_201_CREATED,
)
def open_student_conversation(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.COMMUNICATION_SEND.value)
    ),
):
    return CommunicationService(db).open_student_conversation(current_user)


@router.get(
    "/conversations/{conversation_id}",
    response_model=CommunicationConversationDetailResponse,
)
def get_conversation(
    conversation_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.COMMUNICATION_VIEW.value)
    ),
):
    return CommunicationService(db).get_conversation(
        conversation_id,
        current_user,
    )


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=CommunicationMessageResponse,
    status_code=status.HTTP_201_CREATED,
)
def send_message(
    conversation_id: UUID,
    payload: CommunicationMessageCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.COMMUNICATION_SEND.value)
    ),
):
    return CommunicationService(db).send_message(
        conversation_id,
        payload.message,
        current_user,
    )
