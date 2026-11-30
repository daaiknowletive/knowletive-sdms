
from uuid import UUID
from pathlib import Path
from uuid import UUID, uuid4
from app.core.config import settings
from fastapi import (
    APIRouter,
    Depends,
    Query,
    status,
    Body,
    UploadFile,
    File,
    HTTPException,
)
from fastapi.responses import FileResponse

from fastapi import APIRouter, Depends, Query, status, Body
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.permissions import PermissionCode
from app.core.dependencies import require_permissions

from app.schemas.work_submissions import (
    WorkAssignmentCreate,
    WorkAssignmentUpdate,
    WorkAssignmentResponse,
    WorkSubmissionCreate,
    WorkSubmissionResponse,
    WorkSubmissionDetailResponse,
    WorkSubmissionEvaluation,
    WorkSubmissionPaginatedResponse,
)

from app.services.work_submission_service import (
    WorkSubmissionService,
)


router = APIRouter(
    prefix="/work-submissions",
    tags=["Daily Work Submissions"],
)


# =========================================================
# ASSIGNMENTS
# =========================================================

@router.get("/assignments")
def get_assignments(
    batch_id: UUID | None = Query(None),
    assignment_status: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_VIEW.value
        )
    ),
):
    return WorkSubmissionService(db).list_assignments(
        current_user=current_user,
        batch_id=batch_id,
        status=assignment_status,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/assignments",
    response_model=WorkAssignmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_assignment(
    payload: WorkAssignmentCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_MANAGE.value
        )
    ),
):
    return WorkSubmissionService(db).create_assignment(
        payload.model_dump(),
        current_user,
    )


@router.get(
    "/assignments/{assignment_id}",
    response_model=WorkAssignmentResponse,
)
def get_assignment(
    assignment_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_VIEW.value
        )
    ),
):
    return WorkSubmissionService(db).get_assignment(
        assignment_id,
        current_user,
    )


@router.patch(
    "/assignments/{assignment_id}",
    response_model=WorkAssignmentResponse,
)
def update_assignment(
    assignment_id: UUID,
    payload: WorkAssignmentUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_MANAGE.value
        )
    ),
):
    # Status changes must use the dedicated status endpoint.
    update_data = payload.model_dump(
        exclude_unset=True,
        exclude={"status"},
    )

    return WorkSubmissionService(db).update_assignment(
        assignment_id,
        update_data,
        current_user,
    )


@router.patch(
    "/assignments/{assignment_id}/status",
    response_model=WorkAssignmentResponse,
)
def change_assignment_status(
    assignment_id: UUID,
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_MANAGE.value
        )
    ),
):
    new_status = payload.get("status")

    if not new_status:
        from fastapi import HTTPException

        raise HTTPException(
            status_code=422,
            detail="Assignment status is required.",
        )

    return WorkSubmissionService(db).change_assignment_status(
        assignment_id,
        new_status,
        current_user,
    )


# =========================================================
# STUDENT SUBMISSIONS
# =========================================================

@router.post(
    "/assignments/{assignment_id}/submit",
    response_model=WorkSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_work(
    assignment_id: UUID,
    payload: WorkSubmissionCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_SUBMIT.value
        )
    ),
):
    return WorkSubmissionService(db).submit_work(
        assignment_id=assignment_id,
        data=payload.model_dump(),
        current_user=current_user,
    )


@router.get("/my-submissions")
def get_my_submissions(
    assignment_id: UUID | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_VIEW.value
        )
    ),
):
    return WorkSubmissionService(db).get_my_submissions(
        current_user=current_user,
        assignment_id=assignment_id,
        page=page,
        page_size=page_size,
    )


# =========================================================
# FACULTY / ADMIN SUBMISSION MANAGEMENT
# =========================================================

@router.get(
    "/submissions",
    response_model=WorkSubmissionPaginatedResponse
)
def get_submissions(
    assignment_id: UUID | None = Query(None),
    batch_id: UUID | None = Query(None),
    student_id: UUID | None = Query(None),
    submission_status: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_VIEW.value
        )
    ),
):
    return WorkSubmissionService(db).list_submissions(
        current_user=current_user,
        assignment_id=assignment_id,
        batch_id=batch_id,
        student_id=student_id,
        status=submission_status,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/submissions/{submission_id}",
    response_model=WorkSubmissionResponse,
)
def get_submission(
    submission_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_VIEW.value
        )
    ),
):
    return WorkSubmissionService(db).get_submission(
        submission_id,
        current_user,
    )


# =========================================================
# EVALUATION
# =========================================================

@router.post(
    "/submissions/{submission_id}/evaluate",
    response_model=WorkSubmissionResponse,
)
def evaluate_submission(
    submission_id: UUID,
    payload: WorkSubmissionEvaluation,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_MANAGE.value
        )
    ),
):
    return WorkSubmissionService(db).evaluate_submission(
        submission_id,
        payload.model_dump(),
        current_user,
    )


@router.get("/submissions/{submission_id}/evaluations")
def get_evaluation_history(
    submission_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_VIEW.value
        )
    ),
):
    return WorkSubmissionService(db).get_evaluation_history(
        submission_id,
        current_user,
    )


# =========================================================
# STUDENT PDF ATTACHMENT UPLOAD
# =========================================================

@router.post(
    "/submissions/{submission_id}/attachments",
    status_code=status.HTTP_201_CREATED,
)
async def upload_submission_attachments(
    submission_id: UUID,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_SUBMIT.value
        )
    ),
):
    if not files:
        raise HTTPException(
            status_code=400,
            detail="Select at least one PDF file.",
        )

    if len(files) > settings.WORK_UPLOAD_MAX_FILES:
        raise HTTPException(
            status_code=400,
            detail="Maximum 5 files are allowed.",
        )

    service = WorkSubmissionService(db)

    try:
        # Check ownership and authorization before accepting files.
        submission = service.get_submission(
            submission_id,
            current_user,
        )

        if service._role(current_user) != "STUDENT":
            raise HTTPException(
                status_code=403,
                detail="Only students can upload submission files.",
            )

        if len(submission.attachments) + len(files) > settings.WORK_UPLOAD_MAX_FILES:
            raise HTTPException(
                status_code=400,
                detail="Maximum 5 files are allowed per submission.",
            )

        upload_dir = Path(settings.WORK_UPLOAD_DIR).resolve()
        upload_dir.mkdir(parents=True, exist_ok=True)

        saved_paths = []
        uploaded_records = []

        try:
            for uploaded_file in files:
                original_name = Path(
                    uploaded_file.filename or "document.pdf"
                ).name[:255]

                if Path(original_name).suffix.lower() != ".pdf":
                    raise HTTPException(
                        status_code=400,
                        detail="Only PDF files are allowed.",
                    )

                content = await uploaded_file.read(
                    settings.WORK_UPLOAD_MAX_FILE_SIZE + 1
                )

                if not content:
                    raise HTTPException(
                        status_code=400,
                        detail=f"{original_name} is empty.",
                    )

                if len(content) > settings.WORK_UPLOAD_MAX_FILE_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail=f"{original_name} exceeds the 10 MB limit.",
                    )

                # Verify the PDF file signature.
                if not content.startswith(b"%PDF-"):
                    raise HTTPException(
                        status_code=400,
                        detail=f"{original_name} is not a valid PDF file.",
                    )

                stored_name = f"{uuid4().hex}.pdf"
                file_path = (upload_dir / stored_name).resolve()

                if file_path.parent != upload_dir:
                    raise HTTPException(
                        status_code=400,
                        detail="Invalid upload path.",
                    )

                file_path.write_bytes(content)
                saved_paths.append(file_path)

                record = service.add_submission_attachment(
                    submission_id=submission_id,
                    attachment_data={
                        "original_filename": original_name,
                        "stored_filename": stored_name,
                        "storage_path": str(file_path),
                        "content_type": "application/pdf",
                        "file_size": len(content),
                    },
                    current_user=current_user,
                )

                uploaded_records.append({
                    "id": str(record.id),
                    "original_filename": record.original_filename,
                    "file_size": record.file_size,
                    "content_type": record.content_type,
                })

            return {
                "message": "Files uploaded successfully.",
                "attachments": uploaded_records,
            }

        except Exception:
            for saved_path in saved_paths:
                saved_path.unlink(missing_ok=True)
            raise

    except HTTPException:
        raise

    except PermissionError as exc:
        raise HTTPException(
            status_code=403,
            detail=str(exc),
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )


# =========================================================
# SECURE SUBMISSION ATTACHMENT DOWNLOAD
# =========================================================

@router.get(
    "/submissions/{submission_id}/attachments/{attachment_id}/download"
)
def download_submission_attachment(
    submission_id: UUID,
    attachment_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_VIEW.value
        )
    ),
):
    service = WorkSubmissionService(db)

    try:
        submission = service.get_submission(
            submission_id,
            current_user,
        )

        attachment = next(
            (
                item
                for item in submission.attachments
                if item.id == attachment_id
            ),
            None,
        )

        if attachment is None:
            raise HTTPException(
                status_code=404,
                detail="Attachment not found.",
            )

        file_path = Path(attachment.storage_path).resolve()
        upload_dir = Path(settings.WORK_UPLOAD_DIR).resolve()

        if not file_path.is_relative_to(upload_dir):
            raise HTTPException(
                status_code=403,
                detail="Invalid attachment storage path.",
            )

        if not file_path.is_file():
            raise HTTPException(
                status_code=404,
                detail="Uploaded file is missing.",
            )

        return FileResponse(
            path=file_path,
            media_type="application/pdf",
            filename=attachment.original_filename,
            content_disposition_type="attachment",
        )

    except HTTPException:
        raise

    except PermissionError as exc:
        raise HTTPException(
            status_code=403,
            detail=str(exc),
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc),
        )
