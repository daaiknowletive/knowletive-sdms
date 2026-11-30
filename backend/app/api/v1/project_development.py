
from uuid import UUID

from fastapi import (
    APIRouter,
    Body,
    Depends,
    HTTPException,
    Query,
    status,
)

from fastapi.responses import StreamingResponse
from urllib.parse import quote
from sqlalchemy.orm import Session

from app.core.dependencies import require_permissions
from app.core.permissions import PermissionCode
from app.db.session import get_db
from app.models.identity import User

from app.schemas.project_development import (
    ProjectCreate,
    ProjectDetailResponse,
    ProjectDashboardResponse,
    ProjectPaginatedResponse,
    ProjectSessionCreate,
    ProjectSessionResponse,
    ProjectSessionPaginatedResponse,
    ProjectReviewCreate,
    ProjectReviewResponse,
    ProjectEligibleBatchResponse,
    ProjectEligibleStudentResponse,
    ProjectEligibleStudentsResponse,
)

from app.services.project_development_service import (
    ProjectDevelopmentService,
)


router = APIRouter(
    prefix="/projects",
    tags=["Project Development"],
)


# =====================================================
# ERROR HANDLER
# =====================================================

def handle_project_error(error: Exception):
    if isinstance(error, PermissionError):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(error),
        )

    if isinstance(error, ValueError):
        message = str(error)

        error_status = (
            status.HTTP_404_NOT_FOUND
            if message == "Project not found."
            else status.HTTP_400_BAD_REQUEST
        )

        raise HTTPException(
            status_code=error_status,
            detail=message,
        )

    raise error


# =====================================================
# CREATE PROJECT
# =====================================================

@router.post(
    "",
    response_model=ProjectDetailResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_project(
    payload: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_CREATE.value
        )
    ),
):
    try:
        return ProjectDevelopmentService(db).create_project(
            data=payload.model_dump(),
            current_user=current_user,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)


# =====================================================
# LIST PROJECTS
# =====================================================

@router.get(
    "",
    response_model=ProjectPaginatedResponse,
)
def list_projects(
    batch_id: UUID | None = Query(default=None),
    project_status: str | None = Query(default=None),
    project_type: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_VIEW.value
        )
    ),
):
    try:
        return ProjectDevelopmentService(db).list_projects(
            current_user=current_user,
            batch_id=batch_id,
            project_status=project_status,
            project_type=project_type,
            page=page,
            page_size=page_size,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)
# =====================================================
# SUPER ADMIN PROJECT MONITORING DASHBOARD
# =====================================================

@router.get("/monitoring/dashboard")
def get_project_monitoring_dashboard(
    academic_year_id: UUID | None = Query(default=None),
    batch_id: UUID | None = Query(default=None),
    guide_faculty_id: UUID | None = Query(default=None),
    project_status: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_VIEW.value
        )
    ),
):
    try:
        return (
            ProjectDevelopmentService(db)
            .get_project_monitoring_dashboard(
                current_user=current_user,
                academic_year_id=academic_year_id,
                batch_id=batch_id,
                guide_faculty_id=guide_faculty_id,
                project_status=project_status,
                page=page,
                page_size=page_size,
            )
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)
# =====================================================
# COLLEGE FACULTY PROJECT MONITORING (READ ONLY)
# =====================================================

@router.get("/monitoring/college-faculty/dashboard")
def get_college_faculty_project_monitoring_dashboard(
    batch_id: UUID | None = Query(default=None),
    project_status: str | None = Query(default=None),
    search: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.PROJECTS_VIEW.value)
    ),
):
    try:
        return (
            ProjectDevelopmentService(db)
            .get_college_faculty_project_monitoring_dashboard(
                current_user=current_user,
                batch_id=batch_id,
                project_status=project_status,
                search=search,
                page=page,
                page_size=page_size,
            )
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)


# =====================================================
# STUDENT PROJECT ELIGIBILITY
# =====================================================

@router.get(
    "/eligible-batches",
    response_model=list[ProjectEligibleBatchResponse],
)
def list_eligible_project_batches(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_VIEW.value
        )
    ),
):
    try:
        return ProjectDevelopmentService(db).list_eligible_batches(
            current_user=current_user,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)


@router.get(
    "/eligible-students/{batch_id}",
    response_model=ProjectEligibleStudentsResponse,
)
def list_eligible_project_students(
    batch_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_VIEW.value
        )
    ),
):
    try:
        return ProjectDevelopmentService(db).list_eligible_students(
            batch_id=batch_id,
            current_user=current_user,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)


# =====================================================
# EXPORT COMBINED BATCH PROJECT EXCEL
# Keep this static route before /{project_id}.
# =====================================================

@router.get(
    "/exports/batches/{batch_id}/combined",
)
def export_batch_combined_excel(
    batch_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_VIEW.value
        )
    ),
):
    try:
        excel_file = (
            ProjectDevelopmentService(db)
            .build_batch_combined_workbook(
                batch_id=batch_id,
                current_user=current_user,
            )
        )

        filename = f"batch_{batch_id}_combined_project_report.xlsx"

        return StreamingResponse(
            excel_file,
            media_type=(
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet"
            ),
            headers={
                "Content-Disposition": (
                    f"attachment; filename*=UTF-8''{quote(filename)}"
                )
            },
        )

    except (PermissionError, ValueError) as error:
        handle_project_error(error)


# =====================================================
# EXPORT ALL STUDENT REPORTS AS ZIP
# =====================================================

@router.get(
    "/exports/batches/{batch_id}/students-zip",
)
def export_batch_student_reports_zip(
    batch_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_VIEW.value
        )
    ),
):
    try:
        zip_file = (
            ProjectDevelopmentService(db)
            .build_batch_student_reports_zip(
                batch_id=batch_id,
                current_user=current_user,
            )
        )

        filename = f"batch_{batch_id}_student_reports.zip"

        return StreamingResponse(
            zip_file,
            media_type="application/zip",
            headers={
                "Content-Disposition": (
                    f"attachment; filename*=UTF-8''{quote(filename)}"
                )
            },
        )

    except (PermissionError, ValueError) as error:
        handle_project_error(error)



# =====================================================
# GET COMPLETE PROJECT DASHBOARD (READ ONLY)
# Keep this static sub-route before /{project_id}.
# =====================================================

@router.get(
    "/{project_id}/dashboard",
    response_model=ProjectDashboardResponse,
)
def get_project_dashboard(
    project_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.PROJECTS_VIEW.value)
    ),
):
    try:
        return ProjectDevelopmentService(db).get_project_dashboard(
            project_id=project_id,
            current_user=current_user,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)


# =====================================================
# GET PROJECT DETAILS
# =====================================================

@router.get(
    "/{project_id}",
    response_model=ProjectDetailResponse,
)
def get_project_detail(
    project_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_VIEW.value
        )
    ),
):
    try:
        return ProjectDevelopmentService(db).get_project_detail(
            project_id=project_id,
            current_user=current_user,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)


# =====================================================
# ASSIGN PROJECT GUIDE FACULTY
# =====================================================

@router.patch(
    "/{project_id}/guide",
    response_model=ProjectDetailResponse,
)
def assign_project_guide(
    project_id: UUID,
    faculty_id: UUID = Body(..., embed=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_MANAGE.value
        )
    ),
):
    try:
        return ProjectDevelopmentService(db).assign_project_guide(
            project_id=project_id,
            faculty_id=faculty_id,
            current_user=current_user,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)

# =====================================================
# ACTIVATE PROPOSED PROJECT
# =====================================================

@router.patch(
    "/{project_id}/activate",
    response_model=ProjectDetailResponse,
)
def activate_project(
    project_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.PROJECTS_MANAGE.value)
    ),
):
    try:
        return ProjectDevelopmentService(db).activate_project(
            project_id=project_id,
            current_user=current_user,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)


# =====================================================
# SUBMIT DAILY PROJECT WORK
# =====================================================

@router.post(
    "/{project_id}/sessions",
    response_model=ProjectSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_project_session(
    project_id: UUID,
    payload: ProjectSessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_SUBMIT.value
        )
    ),
):
    try:
        return ProjectDevelopmentService(db).create_session(
            project_id=project_id,
            data=payload.model_dump(),
            current_user=current_user,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)


# =====================================================
# LIST DAILY PROJECT SESSIONS
# =====================================================

@router.get(
    "/{project_id}/sessions",
    response_model=ProjectSessionPaginatedResponse,
)
def list_project_sessions(
    project_id: UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_VIEW.value
        )
    ),
):
    try:
        return ProjectDevelopmentService(db).list_project_sessions(
            project_id=project_id,
            current_user=current_user,
            page=page,
            page_size=page_size,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)

# =====================================================
# FACULTY PROJECT REVIEW / FEEDBACK
# =====================================================

@router.post(
    "/{project_id}/reviews",
    response_model=ProjectReviewResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_project_review(
    project_id: UUID,
    payload: ProjectReviewCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.PROJECTS_REVIEW.value)
    ),
):
    try:
        return ProjectDevelopmentService(db).create_project_review(
            project_id=project_id,
            data=payload.model_dump(),
            current_user=current_user,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)


@router.get(
    "/{project_id}/reviews",
    response_model=list[ProjectReviewResponse],
)
def list_project_reviews(
    project_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(PermissionCode.PROJECTS_VIEW.value)
    ),
):
    try:
        return ProjectDevelopmentService(db).list_project_reviews(
            project_id=project_id,
            current_user=current_user,
        )
    except (PermissionError, ValueError) as error:
        handle_project_error(error)


# =====================================================
# EXPORT INDIVIDUAL STUDENT PROJECT EXCEL
# =====================================================

@router.get(
    "/{project_id}/exports/students/{student_id}",
)
def export_student_project_excel(
    project_id: UUID,
    student_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_VIEW.value
        )
    ),
):
    try:
        excel_file = (
            ProjectDevelopmentService(db)
            .build_student_project_workbook(
                project_id=project_id,
                student_id=student_id,
                current_user=current_user,
            )
        )

        filename = (
            f"project_{project_id}_student_{student_id}.xlsx"
        )

        return StreamingResponse(
            excel_file,
            media_type=(
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet"
            ),
            headers={
                "Content-Disposition": (
                    f"attachment; filename*=UTF-8''{quote(filename)}"
                )
            },
        )

    except (PermissionError, ValueError) as error:
        handle_project_error(error)




# =====================================================
# EXPORT COMPLETE PROJECT REPORT EXCEL
# =====================================================

@router.get(
    "/{project_id}/exports/project-report",
)
def export_project_report_excel(
    project_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permissions(
            PermissionCode.PROJECTS_VIEW.value
        )
    ),
):
    try:
        excel_file = (
            ProjectDevelopmentService(db)
            .build_project_report_workbook(
                project_id=project_id,
                current_user=current_user,
            )
        )

        filename = f"project_{project_id}_complete_report.xlsx"

        return StreamingResponse(
            excel_file,
            media_type=(
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet"
            ),
            headers={
                "Content-Disposition": (
                    f"attachment; filename*=UTF-8''{quote(filename)}"
                )
            },
        )

    except (PermissionError, ValueError) as error:
        handle_project_error(error)


