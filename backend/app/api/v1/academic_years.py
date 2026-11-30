
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import (
    get_current_user,
    require_permissions,
)
from app.core.permissions import PermissionCode
from app.db.session import get_db
from app.schemas.academic_year import (
    AcademicYearCreate,
    AcademicYearListResponse,
    AcademicYearRead,
    AcademicYearUpdate,
)
from app.services.academic_year_service import AcademicYearService


router = APIRouter(
    prefix="/academic-years",
    tags=["Academic Years"],
)


@router.get(
    "",
    response_model=AcademicYearListResponse,
    status_code=status.HTTP_200_OK,
)
def list_academic_years(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    search: str | None = Query(default=None),
    is_current: bool | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    _: None = Depends(
        require_permissions(PermissionCode.ACADEMIC_YEARS_VIEW.value)
    ),
):
    service = AcademicYearService(db)

    return service.list_academic_years(
        page=page,
        page_size=page_size,
        search=search,
        is_current=is_current,
    )


@router.get(
    "/current",
    response_model=AcademicYearRead,
    status_code=status.HTTP_200_OK,
)
def get_current_academic_year(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    _: None = Depends(
        require_permissions(PermissionCode.ACADEMIC_YEARS_VIEW.value)
    ),
):
    service = AcademicYearService(db)
    return service.get_current_academic_year()


@router.get(
    "/{academic_year_id}",
    response_model=AcademicYearRead,
    status_code=status.HTTP_200_OK,
)
def get_academic_year(
    academic_year_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    _: None = Depends(
        require_permissions(PermissionCode.ACADEMIC_YEARS_VIEW.value)
    ),
):
    service = AcademicYearService(db)
    return service.get_academic_year(academic_year_id)


@router.post(
    "",
    response_model=AcademicYearRead,
    status_code=status.HTTP_201_CREATED,
)
def create_academic_year(
    data: AcademicYearCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    _: None = Depends(
        require_permissions(PermissionCode.ACADEMIC_YEARS_MANAGE.value)
    ),
):
    service = AcademicYearService(db)
    return service.create_academic_year(data)


@router.patch(
    "/{academic_year_id}",
    response_model=AcademicYearRead,
    status_code=status.HTTP_200_OK,
)
def update_academic_year(
    academic_year_id: UUID,
    data: AcademicYearUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    _: None = Depends(
        require_permissions(PermissionCode.ACADEMIC_YEARS_MANAGE.value)
    ),
):
    service = AcademicYearService(db)

    return service.update_academic_year(
        academic_year_id=academic_year_id,
        data=data,
    )


@router.patch(
    "/{academic_year_id}/set-current",
    response_model=AcademicYearRead,
    status_code=status.HTTP_200_OK,
)
def set_current_academic_year(
    academic_year_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    _: None = Depends(
        require_permissions(PermissionCode.ACADEMIC_YEARS_MANAGE.value)
    ),
):
    service = AcademicYearService(db)

    return service.set_current_academic_year(academic_year_id)
