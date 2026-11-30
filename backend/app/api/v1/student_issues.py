
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.permissions import PermissionCode
from app.core.dependencies import require_permissions

from app.schemas.student_issues import (
    StudentIssueCreate,
    StudentIssueMessageCreate,
    StudentIssueStatusUpdate,
    StudentIssuePriorityUpdate,
    StudentIssueResponse,
    StudentIssueDetailResponse,
    StudentIssueMessageResponse,
    StudentIssuePaginatedResponse,
)

from app.services.student_issue_service import StudentIssueService


router = APIRouter(
    prefix="/student-issues",
    tags=["Student Issue Management"],
)


@router.post(
    "",
    response_model=StudentIssueResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_issue(
    payload: StudentIssueCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ISSUES_CREATE.value)
    ),
):
    return StudentIssueService(db).create_issue(
        payload.model_dump(),
        current_user,
    )


@router.get(
    "",
    response_model=StudentIssuePaginatedResponse,
)
def list_issues(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    issue_status: str | None = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ISSUES_VIEW.value)
    ),
):
    return StudentIssueService(db).list_issues(
        current_user=current_user,
        page=page,
        page_size=page_size,
        issue_status=issue_status,
    )


@router.get(
    "/summary",
)
def issue_summary(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ISSUES_VIEW.value)
    ),
):
    return StudentIssueService(db).issue_summary(current_user)


@router.get(
    "/{issue_id}",
    response_model=StudentIssueDetailResponse,
)
def get_issue(
    issue_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ISSUES_VIEW.value)
    ),
):
    return StudentIssueService(db).get_issue(
        issue_id,
        current_user,
    )


@router.post(
    "/{issue_id}/messages",
    response_model=StudentIssueMessageResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_message(
    issue_id: UUID,
    payload: StudentIssueMessageCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ISSUES_RESPOND.value)
    ),
):
    return StudentIssueService(db).add_message(
        issue_id,
        payload.message,
        current_user,
    )


@router.patch(
    "/{issue_id}/status",
    response_model=StudentIssueResponse,
)
def update_issue_status(
    issue_id: UUID,
    payload: StudentIssueStatusUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ISSUES_RESPOND.value)
    ),
):
    return StudentIssueService(db).update_status(
        issue_id,
        payload.status,
        current_user,
    )


@router.patch(
    "/{issue_id}/priority",
    response_model=StudentIssueResponse,
)
def update_issue_priority(
    issue_id: UUID,
    payload: StudentIssuePriorityUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.ISSUES_RESPOND.value)
    ),
):
    return StudentIssueService(db).update_priority(
        issue_id,
        payload.priority,
        current_user,
    )
