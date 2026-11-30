
from datetime import date
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    status,
)
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.permissions import PermissionCode
from app.core.dependencies import require_permissions

from app.schemas.activities import (
    ActivityCreate,
    ActivityUpdate,
    ActivityResponse,
    ActivityListResponse,
    ActivityParticipantCreate,
    ActivityParticipantUpdate,
    ActivityParticipantResponse,
    ActivityParticipantListResponse,
)

from app.services.activity_service import ActivityService


router = APIRouter(
    prefix="/activities",
    tags=["Activities Management"],
)


# --------------------------------------------------
# RESPONSE HELPERS
# --------------------------------------------------

def activity_response(activity):
    """Map SQLAlchemy Activity model to API response."""
    return ActivityResponse.model_validate(
        {
            "id": activity.id,
            "title": activity.title,
            "description": activity.description,
            "activity_type": activity.activity_type,
            "domain_id": activity.domain_id,
            "coordinator_id": activity.coordinator_id,
            "start_date": activity.start_date,
            "end_date": activity.end_date,
            "venue": activity.venue,
            "maximum_participants": activity.maximum_participants,
            "status": activity.status,
            "created_by": activity.created_by,
            "created_at": activity.created_at,
            "updated_at": activity.updated_at,
            "batch_ids": [
                batch.id for batch in activity.batches
            ],
        }
    )


def handle_service_error(error: Exception):
    if isinstance(error, PermissionError):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(error),
        )

    if isinstance(error, ValueError):
        message = str(error)

        error_status = (
            status.HTTP_404_NOT_FOUND
            if message == "Activity not found."
            else status.HTTP_400_BAD_REQUEST
        )

        raise HTTPException(
            status_code=error_status,
            detail=message,
        )

    raise error


# --------------------------------------------------
# GET: LIST ACTIVITIES
# --------------------------------------------------

@router.get(
    "",
    response_model=ActivityListResponse,
)
def list_activities(
    activity_type: str | None = Query(default=None),
    activity_status: str | None = Query(default=None),
    batch_id: UUID | None = Query(default=None),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ACTIVITIES_VIEW)
    ),
):
    try:
        result = ActivityService(db).list_activities(
            current_user=current_user,
            activity_type=activity_type,
            activity_status=activity_status,
            batch_id=batch_id,
            start_date=start_date,
            end_date=end_date,
            page=page,
            page_size=page_size,
        )

        return {
            "items": [
                activity_response(activity)
                for activity in result["items"]
            ],
            "pagination": result["pagination"],
        }

    except (PermissionError, ValueError) as error:
        handle_service_error(error)


# --------------------------------------------------
# POST: CREATE ACTIVITY
# --------------------------------------------------

@router.post(
    "",
    response_model=ActivityResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_activity(
    payload: ActivityCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ACTIVITIES_MANAGE)
    ),
):
    try:
        activity = ActivityService(db).create_activity(
            data=payload.model_dump(mode="python"),
            current_user=current_user,
        )

        return activity_response(activity)

    except (PermissionError, ValueError) as error:
        handle_service_error(error)


# --------------------------------------------------
# GET: ACTIVITY DETAILS
# --------------------------------------------------

@router.get(
    "/{activity_id}",
    response_model=ActivityResponse,
)
def get_activity(
    activity_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ACTIVITIES_VIEW)
    ),
):
    try:
        activity = ActivityService(db).get_activity(
            activity_id,
            current_user,
        )

        return activity_response(activity)

    except (PermissionError, ValueError) as error:
        handle_service_error(error)


# --------------------------------------------------
# PATCH: UPDATE ACTIVITY
# --------------------------------------------------

@router.patch(
    "/{activity_id}",
    response_model=ActivityResponse,
)
def update_activity(
    activity_id: UUID,
    payload: ActivityUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ACTIVITIES_MANAGE)
    ),
):
    try:
        activity = ActivityService(db).update_activity(
            activity_id=activity_id,
            data=payload.model_dump(
                exclude_unset=True,
                mode="python",
            ),
            current_user=current_user,
        )

        return activity_response(activity)

    except (PermissionError, ValueError) as error:
        handle_service_error(error)


# --------------------------------------------------
# PATCH: CHANGE ACTIVITY STATUS
# --------------------------------------------------

@router.patch(
    "/{activity_id}/status",
    response_model=ActivityResponse,
)
def change_activity_status(
    activity_id: UUID,
    new_status: str = Query(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ACTIVITIES_MANAGE)
    ),
):
    try:
        activity = ActivityService(db).change_activity_status(
            activity_id=activity_id,
            new_status=new_status,
            current_user=current_user,
        )

        return activity_response(activity)

    except (PermissionError, ValueError) as error:
        handle_service_error(error)


# --------------------------------------------------
# POST: REGISTER STUDENT
# --------------------------------------------------

@router.post(
    "/{activity_id}/participants",
    response_model=ActivityParticipantResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_student(
    activity_id: UUID,
    payload: ActivityParticipantCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ACTIVITIES_MANAGE)
    ),
):
    try:
        participant = ActivityService(db).register_student(
            activity_id=activity_id,
            student_id=payload.student_id,
            current_user=current_user,
        )

        return participant

    except (PermissionError, ValueError) as error:
        handle_service_error(error)


# --------------------------------------------------
# GET: LIST ACTIVITY PARTICIPANTS
# --------------------------------------------------

@router.get(
    "/{activity_id}/participants",
    response_model=ActivityParticipantListResponse,
)
def list_participants(
    activity_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ACTIVITIES_VIEW)
    ),
):
    try:
        participants = ActivityService(db).list_participants(
            activity_id,
            current_user,
        )

        return {
            "items": participants,
            "total": len(participants),
        }

    except (PermissionError, ValueError) as error:
        handle_service_error(error)


# --------------------------------------------------
# PATCH: UPDATE PARTICIPANT
# --------------------------------------------------

@router.patch(
    "/{activity_id}/participants/{student_id}",
    response_model=ActivityParticipantResponse,
)
def update_participant(
    activity_id: UUID,
    student_id: UUID,
    payload: ActivityParticipantUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ACTIVITIES_MANAGE)
    ),
):
    try:
        participant = ActivityService(db).update_participant(
            activity_id=activity_id,
            student_id=student_id,
            data=payload.model_dump(
                exclude_unset=True,
                mode="python",
            ),
            current_user=current_user,
        )

        return participant

    except (PermissionError, ValueError) as error:
        handle_service_error(error)
