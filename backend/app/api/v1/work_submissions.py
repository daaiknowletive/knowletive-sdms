
from pathlib import Path
import re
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
    Form,
    HTTPException,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.permissions import PermissionCode
from app.core.dependencies import require_permissions

from app.schemas.work_submissions import (
    WorkAssignmentCreate,
    WorkAssignmentUpdate,
    WorkAssignmentResponse,
    WorkAssignmentPaginatedResponse,
    WorkAssignmentAttachmentResponse,
    WorkAssignmentStatusSummaryResponse,
    WorkSubmissionCreate,
    WorkSubmissionResponse,
    WorkSubmissionReceiptResponse,
    WorkSubmissionDetailResponse,
    WorkSubmissionEvaluation,
    WorkSubmissionPaginatedResponse,
)

from app.services.work_submission_service import (
    WorkSubmissionService,
)
from app.utils.file_streaming import stream_upload_to_path


router = APIRouter(
    prefix="/work-submissions",
    tags=["Daily Work Submissions"],
)


# =========================================================
# ASSIGNMENTS
# =========================================================

@router.get(
    "/assignments",
    response_model=WorkAssignmentPaginatedResponse,
)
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
    return WorkSubmissionService(db).get_assignment_detail(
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


@router.post(
    "/assignments/{assignment_id}/submit-with-files",
    response_model=WorkSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_work_with_files(
    assignment_id: UUID,
    submission_text: str | None = Form(None),
    files: list[UploadFile] = File(default=[]),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_SUBMIT.value
        )
    ),
):
    if len(files) > settings.WORK_UPLOAD_MAX_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"Maximum {settings.WORK_UPLOAD_MAX_FILES} files are allowed.",
        )

    upload_dir = Path(settings.WORK_UPLOAD_DIR).resolve()
    upload_dir.mkdir(parents=True, exist_ok=True)

    saved_paths: list[Path] = []
    attachments_payload: list[dict] = []

    try:
        for uploaded_file in files:
            if not uploaded_file or not uploaded_file.filename:
                continue
            original_name = Path(uploaded_file.filename).name[:255]
            if Path(original_name).suffix.lower() != ".pdf":
                raise HTTPException(
                    status_code=400,
                    detail=f"{original_name}: Only PDF files are allowed.",
                )

            stored_name = f"{uuid4().hex}.pdf"
            file_path = (upload_dir / stored_name).resolve()
            if file_path.parent != upload_dir:
                raise HTTPException(status_code=400, detail="Invalid upload path.")

            def _validate_pdf_header(first_chunk: bytes, name: str = original_name) -> None:
                if not first_chunk.startswith(b"%PDF-"):
                    raise HTTPException(
                        status_code=400,
                        detail=f"{name} is not a valid PDF file.",
                    )

            file_size = stream_upload_to_path(
                uploaded_file,
                file_path,
                max_bytes=settings.WORK_UPLOAD_MAX_FILE_SIZE,
                limit_label=f"{original_name} exceeds the 10 MB limit.",
                empty_label=f"{original_name} is empty.",
                first_chunk_validator=_validate_pdf_header,
            )
            saved_paths.append(file_path)
            attachments_payload.append(
                {
                    "original_filename": original_name,
                    "stored_filename": stored_name,
                    "storage_path": str(file_path),
                    "content_type": "application/pdf",
                    "file_size": file_size,
                }
            )

        return WorkSubmissionService(db).submit_work(
            assignment_id=assignment_id,
            data={"submission_text": submission_text},
            current_user=current_user,
            attachments=attachments_payload,
        )
    except HTTPException:
        for saved_path in saved_paths:
            saved_path.unlink(missing_ok=True)
        raise
    except PermissionError as exc:
        for saved_path in saved_paths:
            saved_path.unlink(missing_ok=True)
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        for saved_path in saved_paths:
            saved_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        for saved_path in saved_paths:
            saved_path.unlink(missing_ok=True)
        raise


@router.get(
    "/submissions/{submission_id}/receipt",
    response_model=WorkSubmissionReceiptResponse,
)
def get_submission_receipt(
    submission_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_VIEW.value
        )
    ),
):
    try:
        return WorkSubmissionService(db).get_submission_receipt(
            submission_id,
            current_user,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get(
    "/assignments/{assignment_id}/status-summary",
    response_model=WorkAssignmentStatusSummaryResponse,
)
def get_assignment_status_summary(
    assignment_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(
            PermissionCode.WORK_SUBMISSIONS_VIEW.value
        )
    ),
):
    try:
        return WorkSubmissionService(db).get_assignment_status_summary(
            assignment_id,
            current_user,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get(
    "/my-submissions",
    response_model=list[WorkSubmissionResponse],
)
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
def upload_submission_attachments(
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

                stored_name = f"{uuid4().hex}.pdf"
                file_path = (upload_dir / stored_name).resolve()

                if file_path.parent != upload_dir:
                    raise HTTPException(
                        status_code=400,
                        detail="Invalid upload path.",
                    )

                def _validate_pdf_header(first_chunk: bytes) -> None:
                    if not first_chunk.startswith(b"%PDF-"):
                        raise HTTPException(
                            status_code=400,
                            detail=f"{original_name} is not a valid PDF file.",
                        )

                file_size = stream_upload_to_path(
                    uploaded_file,
                    file_path,
                    max_bytes=settings.WORK_UPLOAD_MAX_FILE_SIZE,
                    limit_label=f"{original_name} exceeds the 10 MB limit.",
                    empty_label=f"{original_name} is empty.",
                    first_chunk_validator=_validate_pdf_header,
                )
                saved_paths.append(file_path)

                record = service.add_submission_attachment(
                    submission_id=submission_id,
                    attachment_data={
                        "original_filename": original_name,
                        "stored_filename": stored_name,
                        "storage_path": str(file_path),
                        "content_type": "application/pdf",
                        "file_size": file_size,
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


# =========================================================
# FACULTY ASSIGNMENT ATTACHMENTS (MATERIALS)
# =========================================================

ASSIGNMENT_ATTACHMENT_MAX_FILES = 10

ASSIGNMENT_ATTACHMENT_MIME_BY_EXT: dict[str, str] = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".txt": "text/plain",
    ".xls": "application/vnd.ms-excel",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".csv": "text/csv",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}

ASSIGNMENT_ATTACHMENT_ALLOWED_MIMES: dict[str, set[str]] = {
    ".pdf": {"application/pdf", "application/x-pdf", "application/octet-stream"},
    ".doc": {"application/msword", "application/vnd.ms-word", "application/octet-stream"},
    ".docx": {
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/zip",
        "application/octet-stream",
    },
    ".txt": {"text/plain", "application/octet-stream"},
    ".xls": {"application/vnd.ms-excel", "application/msexcel", "application/octet-stream"},
    ".xlsx": {
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-excel",
        "application/zip",
        "application/octet-stream",
    },
    ".csv": {
        "text/csv",
        "application/csv",
        "application/vnd.ms-excel",
        "text/plain",
        "application/octet-stream",
    },
    ".ppt": {
        "application/vnd.ms-powerpoint",
        "application/mspowerpoint",
        "application/octet-stream",
    },
    ".pptx": {
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "application/zip",
        "application/octet-stream",
    },
}


def _safe_assignment_filename(filename: str | None) -> str:
    raw = Path(filename or "document").name
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", raw).strip()
    return (cleaned or "document")[:255]


@router.get(
    "/assignments/{assignment_id}/attachments",
    response_model=list[WorkAssignmentAttachmentResponse],
)
def list_assignment_attachments(
    assignment_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.WORK_SUBMISSIONS_VIEW.value)
    ),
):
    service = WorkSubmissionService(db)
    try:
        return service.list_assignment_attachments(assignment_id, current_user)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post(
    "/assignments/{assignment_id}/attachments",
    status_code=status.HTTP_201_CREATED,
)
def upload_assignment_attachments(
    assignment_id: UUID,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.WORK_SUBMISSIONS_MANAGE.value)
    ),
):
    if not files:
        raise HTTPException(
            status_code=400,
            detail="Select at least one file to upload.",
        )

    if len(files) > ASSIGNMENT_ATTACHMENT_MAX_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"Maximum {ASSIGNMENT_ATTACHMENT_MAX_FILES} files can be uploaded at once.",
        )

    service = WorkSubmissionService(db)
    try:
        assignment = service.get_assignment(assignment_id, current_user)
        if assignment.status in {"CLOSED", "ARCHIVED"}:
            raise HTTPException(
                status_code=400,
                detail="Attachments cannot be added to closed or archived assignments.",
            )

        existing_count = len(assignment.attachments or [])
        if existing_count + len(files) > ASSIGNMENT_ATTACHMENT_MAX_FILES:
            raise HTTPException(
                status_code=400,
                detail=f"Maximum {ASSIGNMENT_ATTACHMENT_MAX_FILES} attachments are allowed per assignment.",
            )

        base_upload_dir = Path(settings.WORK_UPLOAD_DIR).resolve()
        assignment_upload_dir = (base_upload_dir / "assignments").resolve()
        assignment_upload_dir.mkdir(parents=True, exist_ok=True)

        saved_paths: list[Path] = []
        attachments_payload: list[dict] = []

        try:
            for uploaded_file in files:
                original_name = _safe_assignment_filename(uploaded_file.filename)
                extension = Path(original_name).suffix.lower()

                if extension not in ASSIGNMENT_ATTACHMENT_MIME_BY_EXT:
                    raise HTTPException(
                        status_code=400,
                        detail=(
                            f"{original_name}: Unsupported file type. Allowed formats: "
                            "PDF, Word (.doc, .docx), Text (.txt), Excel (.xls, .xlsx), CSV (.csv), PowerPoint (.ppt, .pptx)."
                        ),
                    )

                supplied_mime = (uploaded_file.content_type or "").split(";")[0].strip().lower()
                if (
                    supplied_mime
                    and supplied_mime not in ASSIGNMENT_ATTACHMENT_ALLOWED_MIMES[extension]
                ):
                    raise HTTPException(
                        status_code=400,
                        detail=f"{original_name}: Invalid MIME type ({supplied_mime}) for {extension}.",
                    )

                stored_name = f"{uuid4().hex}{extension}"
                file_path = (assignment_upload_dir / stored_name).resolve()

                if not file_path.is_relative_to(base_upload_dir):
                    raise HTTPException(
                        status_code=400,
                        detail="Invalid upload path.",
                    )

                def _validate_header(first_chunk: bytes, ext: str = extension, name: str = original_name) -> None:
                    if ext == ".pdf" and not first_chunk.startswith(b"%PDF-"):
                        raise HTTPException(
                            status_code=400,
                            detail=f"{name} is not a valid PDF file.",
                        )
                    if ext in {".docx", ".xlsx", ".pptx"} and not first_chunk.startswith(b"PK"):
                        raise HTTPException(
                            status_code=400,
                            detail=f"{name} does not match a valid {ext} document.",
                        )

                file_size = stream_upload_to_path(
                    uploaded_file,
                    file_path,
                    max_bytes=settings.WORK_UPLOAD_MAX_FILE_SIZE,
                    limit_label=f"{original_name} exceeds the 10 MB limit.",
                    empty_label=f"{original_name} is empty.",
                    first_chunk_validator=_validate_header,
                )
                saved_paths.append(file_path)

                attachments_payload.append(
                    {
                        "original_filename": original_name,
                        "stored_filename": stored_name,
                        "storage_path": str(file_path),
                        "content_type": ASSIGNMENT_ATTACHMENT_MIME_BY_EXT[extension],
                        "file_size": file_size,
                    }
                )

            records = service.add_assignment_attachments(
                assignment_id=assignment_id,
                attachments_data=attachments_payload,
                current_user=current_user,
            )

            return {
                "message": "Assignment attachments uploaded successfully.",
                "attachments": [
                    WorkAssignmentAttachmentResponse.model_validate(record)
                    for record in records
                ],
            }
        except Exception:
            for saved_path in saved_paths:
                saved_path.unlink(missing_ok=True)
            raise
    except HTTPException:
        raise
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get(
    "/assignments/{assignment_id}/attachments/{attachment_id}/preview"
)
def preview_assignment_attachment(
    assignment_id: UUID,
    attachment_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.WORK_SUBMISSIONS_VIEW.value)
    ),
):
    service = WorkSubmissionService(db)
    try:
        attachment = service.get_assignment_attachment(
            assignment_id,
            attachment_id,
            current_user,
        )
        file_path = Path(attachment.storage_path).resolve()
        upload_dir = Path(settings.WORK_UPLOAD_DIR).resolve()

        if not file_path.is_relative_to(upload_dir):
            raise HTTPException(status_code=403, detail="Invalid attachment storage path.")

        if not file_path.is_file():
            raise HTTPException(status_code=404, detail="Uploaded file is missing.")

        ext = Path(attachment.original_filename).suffix.lower()
        media_type = (
            ASSIGNMENT_ATTACHMENT_MIME_BY_EXT.get(ext)
            or attachment.content_type
            or "application/octet-stream"
        )
        safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", attachment.original_filename)[:255]
        return FileResponse(
            path=file_path,
            media_type=media_type,
            headers={
                "Content-Disposition": f'inline; filename="{safe_name}"',
            },
        )
    except HTTPException:
        raise
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get(
    "/assignments/{assignment_id}/attachments/{attachment_id}/download"
)
def download_assignment_attachment(
    assignment_id: UUID,
    attachment_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.WORK_SUBMISSIONS_VIEW.value)
    ),
):
    service = WorkSubmissionService(db)
    try:
        attachment = service.get_assignment_attachment(
            assignment_id,
            attachment_id,
            current_user,
        )
        file_path = Path(attachment.storage_path).resolve()
        upload_dir = Path(settings.WORK_UPLOAD_DIR).resolve()

        if not file_path.is_relative_to(upload_dir):
            raise HTTPException(status_code=403, detail="Invalid attachment storage path.")

        if not file_path.is_file():
            raise HTTPException(status_code=404, detail="Uploaded file is missing.")

        ext = Path(attachment.original_filename).suffix.lower()
        media_type = (
            ASSIGNMENT_ATTACHMENT_MIME_BY_EXT.get(ext)
            or attachment.content_type
            or "application/octet-stream"
        )
        return FileResponse(
            path=file_path,
            media_type=media_type,
            filename=attachment.original_filename,
            content_disposition_type="attachment",
        )
    except HTTPException:
        raise
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.delete(
    "/assignments/{assignment_id}/attachments/{attachment_id}"
)
def delete_assignment_attachment(
    assignment_id: UUID,
    attachment_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.WORK_SUBMISSIONS_MANAGE.value)
    ),
):
    service = WorkSubmissionService(db)
    try:
        result = service.delete_assignment_attachment(
            assignment_id,
            attachment_id,
            current_user,
        )
        storage_path = result.pop("storage_path", None)
        if storage_path:
            upload_dir = Path(settings.WORK_UPLOAD_DIR).resolve()
            file_path = Path(storage_path).resolve()
            if file_path.is_relative_to(upload_dir) and file_path.is_file():
                file_path.unlink(missing_ok=True)
        return result
    except HTTPException:
        raise
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
