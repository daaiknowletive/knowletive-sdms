
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.permissions import PermissionCode
from app.core.roles import RoleCode
from app.core.dependencies import require_permissions, require_roles
from app.schemas.batch import (
    BatchCreate,
    BatchUpdate,
    BatchRead,
    BatchListResponse,
)
from app.services.batch_service import BatchService


router = APIRouter(
    prefix="/batches",
    tags=["Batch Management"],
)


# GET: List batches
@router.get(
    "",
    response_model=BatchListResponse,
)
def list_batches(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    search: str | None = None,
    course_id: UUID | None = None,
    academic_year_id: UUID | None = None,
    is_active: bool | None = None,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.BATCHES_VIEW)
    ),
):
    return BatchService(db).list_batches(
        page=page,
        page_size=page_size,
        search=search,
        course_id=course_id,
        academic_year_id=academic_year_id,
        is_active=is_active,
    )


# GET: Retrieve a specific batch
@router.get(
    "/{batch_id}",
    response_model=BatchRead,
)
def get_batch(
    batch_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.BATCHES_VIEW)
    ),
):
    return BatchService(db).get_batch(batch_id)


# GET: Complete batch details & assigned students (SUPER_ADMIN only)
@router.get("/{batch_id}/details")
def get_batch_details(
    batch_id: UUID,
    search: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value)
    ),
):
    _ = current_user
    return BatchService(db).get_batch_details(
        batch_id=batch_id,
        search=search,
        page=page,
        page_size=page_size,
    )


# POST: Create a batch
@router.post(
    "",
    response_model=BatchRead,
    status_code=status.HTTP_201_CREATED,
)
def create_batch(
    payload: BatchCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.BATCHES_MANAGE)
    ),
):
    return BatchService(db).create_batch(payload)


# PATCH: Update a batch (SUPER_ADMIN only)
@router.patch(
    "/{batch_id}",
    response_model=BatchRead,
)
def update_batch(
    batch_id: UUID,
    payload: BatchUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value)
    ),
):
    return BatchService(db).update_batch(
        batch_id,
        payload,
    )


# DELETE: Safely delete a batch (SUPER_ADMIN only)
@router.delete(
    "/{batch_id}",
)
def delete_batch(
    batch_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(RoleCode.SUPER_ADMIN.value)
    ),
):
    return BatchService(db).delete_batch(batch_id)
