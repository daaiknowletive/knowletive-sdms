
import mimetypes
from datetime import datetime
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import require_permissions
from app.core.permissions import PermissionCode
from app.db.session import get_db
from app.schemas.study_material import (
    ALLOWED_SUBMISSION_EXTENSIONS,
    AssignmentEvaluationRequest,
    AssignmentSubmissionOverviewResponse,
    AssignmentSubmissionResponse,
    DEFAULT_ASSIGNMENT_ALLOWED_FILE_TYPES,
    FacultyAssignmentSubmissionResponse,
    StudentAssignmentHistoryResponse,
    StudentAssignmentProgressResponse,
    StudentSubmissionCommentRequest,
    StudyMaterialCreate,
    StudyMaterialNotificationListResponse,
    StudyMaterialNotificationMarkReadRequest,
    StudyMaterialNotificationSummaryResponse,
    StudyMaterialUpdate,
    StudyMaterialStatusUpdate,
    StudyMaterialResponse,
    StudyMaterialListResponse,
)
from app.services.study_material_service import StudyMaterialService
from app.utils.file_streaming import stream_upload_to_path


router = APIRouter(
    prefix="/study-materials",
    tags=["Study Materials"],
)


ALLOWED_EXTENSIONS = {
    ".pdf",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".ppt",
    ".pptx",
    ".txt",
    ".csv",
    ".zip",
    ".rar",
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
}


def get_safe_upload_path(filename: str) -> Path:
    upload_dir = Path(settings.STUDY_MATERIAL_UPLOAD_DIR).resolve()
    upload_dir.mkdir(parents=True, exist_ok=True)

    file_path = (upload_dir / filename).resolve()

    if file_path.parent != upload_dir:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid upload path.",
        )

    return file_path


def validate_storage_path(file_path: str) -> Path:
    upload_dir = Path(settings.STUDY_MATERIAL_UPLOAD_DIR).resolve()
    resolved_path = Path(file_path).resolve()

    if resolved_path.parent != upload_dir:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid file location.",
        )

    if not resolved_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Study material file not found.",
        )

    return resolved_path


def get_safe_submission_upload_path(filename: str) -> Path:
    sub_dir = (
        Path(settings.STUDY_MATERIAL_UPLOAD_DIR).resolve()
        / "assignment_submissions"
    )
    sub_dir.mkdir(parents=True, exist_ok=True)

    file_path = (sub_dir / filename).resolve()

    if file_path.parent != sub_dir:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid submission upload path.",
        )

    return file_path


def validate_submission_storage_path(file_path: str) -> Path:
    sub_dir = (
        Path(settings.STUDY_MATERIAL_UPLOAD_DIR).resolve()
        / "assignment_submissions"
    )
    resolved_path = Path(file_path).resolve()

    if resolved_path.parent != sub_dir:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid submission file location.",
        )

    if not resolved_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Submission file not found.",
        )

    return resolved_path


_BLOCKED_SUBMISSION_MIME_TYPES = {
    "application/x-msdownload",
    "application/x-dosexec",
    "application/x-executable",
    "application/x-sh",
    "text/javascript",
    "application/javascript",
}


def _validate_submission_mime_and_magic(
    extension: str,
    content_type: str | None,
    file_path: Path,
) -> None:
    ct = (content_type or "").split(";")[0].strip().lower()
    if ct in _BLOCKED_SUBMISSION_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Executable or script files cannot be uploaded.",
        )

    if extension == ".pdf":
        with file_path.open("rb") as f:
            header = f.read(5)
        if header != b"%PDF-":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded PDF file appears corrupted or invalid.",
            )


def _parse_optional_bool(value: str | bool | None, default: bool = False) -> bool:
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_optional_datetime(value: str | None) -> datetime | None:
    if value is None or not value.strip():
        return None
    try:
        return datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid date/time format.",
        )


@router.post(
    "",
    response_model=StudyMaterialResponse,
    status_code=status.HTTP_201_CREATED,
)
def upload_study_material(
    title: str = Form(...),
    batch_ids: str = Form(...),
    description: str | None = Form(None),
    subject: str | None = Form(None),
    topic: str | None = Form(None),
    category: str = Form("NOTES"),
    issue_date: str | None = Form(None),
    submission_deadline: str | None = Form(None),
    max_marks: float | None = Form(None),
    allowed_file_types: str | None = Form(None),
    max_submission_file_size_mb: int | None = Form(None),
    allow_late_submission: str | None = Form(None),
    allow_resubmission: str | None = Form(None),
    uploaded_file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_MANAGE.value)
    ),
):
    original_name = Path(
        uploaded_file.filename or "document"
    ).name[:255]

    extension = Path(original_name).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This file type is not supported.",
        )

    try:
        parsed_batch_ids = [
            UUID(item.strip())
            for item in batch_ids.split(",")
            if item.strip()
        ]
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more batch IDs are invalid.",
        )

    if not parsed_batch_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select at least one batch.",
        )

    stored_filename = f"{uuid4().hex}{extension}"
    file_path = get_safe_upload_path(stored_filename)

    content_type = (
        uploaded_file.content_type
        or mimetypes.guess_type(original_name)[0]
        or "application/octet-stream"
    )

    try:
        file_size = stream_upload_to_path(
            uploaded_file,
            file_path,
            max_bytes=settings.STUDY_MATERIAL_MAX_FILE_SIZE,
            limit_label="File exceeds the 25 MB upload limit.",
        )

        parsed_allowed_types = (
            [item.strip() for item in allowed_file_types.split(",") if item.strip()]
            if allowed_file_types
            else None
        )

        payload = StudyMaterialCreate(
            title=title,
            description=description,
            subject=subject,
            topic=topic,
            category=category,
            batch_ids=parsed_batch_ids,
            issue_date=_parse_optional_datetime(issue_date),
            submission_deadline=_parse_optional_datetime(submission_deadline),
            max_marks=max_marks,
            allowed_file_types=parsed_allowed_types,
            max_submission_file_size_mb=max_submission_file_size_mb,
            allow_late_submission=_parse_optional_bool(allow_late_submission, False),
            allow_resubmission=_parse_optional_bool(allow_resubmission, False),
        )

        file_data = {
            "original_filename": original_name,
            "stored_filename": stored_filename,
            "storage_path": str(file_path),
            "content_type": content_type,
            "file_extension": extension,
            "file_size": file_size,
        }

        result = StudyMaterialService(db).create_material(
            payload,
            file_data,
            current_user,
        )

        return result

    except Exception:
        file_path.unlink(missing_ok=True)
        raise

    finally:
        uploaded_file.file.close()


@router.get(
    "",
    response_model=StudyMaterialListResponse,
)
def list_study_materials(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: str | None = Query(None),
    category: str | None = Query(None),
    material_status: str | None = Query(None, alias="status"),
    batch_id: UUID | None = Query(None),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    return StudyMaterialService(db).list_materials(
        current_user=current_user,
        page=page,
        page_size=page_size,
        search=search,
        category=category,
        status_value=material_status,
    )


# ---------------------------------------------------------
# STUDY MATERIAL NOTIFICATIONS (STUDENT + FACULTY)
# ---------------------------------------------------------


@router.get(
    "/notifications/summary",
    response_model=StudyMaterialNotificationSummaryResponse,
)
def get_study_material_notification_summary(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    return StudyMaterialService(db).get_notification_summary(current_user)


@router.get(
    "/notifications",
    response_model=StudyMaterialNotificationListResponse,
)
def list_study_material_notifications(
    category: str | None = Query(None),
    unread_only: bool = Query(False),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    return StudyMaterialService(db).list_notifications(
        current_user,
        category=category,
        unread_only=unread_only,
        limit=limit,
    )


@router.post(
    "/notifications/mark-read",
    response_model=StudyMaterialNotificationSummaryResponse,
)
def mark_study_material_notifications_read(
    payload: StudyMaterialNotificationMarkReadRequest,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    return StudyMaterialService(db).mark_notifications_read(
        current_user,
        notification_id=payload.notification_id,
        material_id=payload.material_id,
        category=payload.category,
        mark_all=payload.mark_all,
    )


@router.get(
    "/my-assignment-progress",
    response_model=StudentAssignmentProgressResponse,
)
def get_my_assignment_progress(
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    return StudyMaterialService(db).get_student_assignment_progress(current_user)


@router.get(
    "/{material_id}",
    response_model=StudyMaterialResponse,
)
def get_study_material(
    material_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    return StudyMaterialService(db).get_material_detail(
        material_id,
        current_user,
    )


@router.get(
    "/{material_id}/download",
)
def download_study_material(
    material_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    material, storage_path = StudyMaterialService(
        db
    ).get_download_material(
        material_id,
        current_user,
    )

    safe_path = validate_storage_path(storage_path)

    return FileResponse(
        path=safe_path,
        filename=material.original_filename,
        media_type=material.content_type or "application/octet-stream",
    )


@router.patch(
    "/{material_id}",
    response_model=StudyMaterialResponse,
)
def update_study_material(
    material_id: UUID,
    payload: StudyMaterialUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_MANAGE.value)
    ),
):
    return StudyMaterialService(db).update_material(
        material_id,
        payload,
        current_user,
    )


@router.patch(
    "/{material_id}/status",
    response_model=StudyMaterialResponse,
)
def update_study_material_status(
    material_id: UUID,
    payload: StudyMaterialStatusUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_MANAGE.value)
    ),
):
    return StudyMaterialService(db).update_status(
        material_id,
        payload.status,
        current_user,
    )


@router.delete(
    "/{material_id}",
    status_code=status.HTTP_200_OK,
)
def delete_study_material(
    material_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_MANAGE.value)
    ),
):
    return StudyMaterialService(db).delete_material(
        material_id,
        current_user,
    )


# ---------------------------------------------------------
# ASSIGNMENT SUBMISSIONS (STUDENT + FACULTY)
# ---------------------------------------------------------


def _store_submission_files(
    service: StudyMaterialService,
    material,
    files: list[UploadFile],
) -> tuple[list[dict], list[Path]]:
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please attach at least one file.",
        )

    if len(files) > 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You can upload at most 10 files per upload.",
        )

    configured_types = service._parse_stored_allowed_file_types(
        material.allowed_file_types
    ) or list(DEFAULT_ASSIGNMENT_ALLOWED_FILE_TYPES)
    allowed_set = set(configured_types).intersection(ALLOWED_SUBMISSION_EXTENSIONS)
    if not allowed_set:
        allowed_set = set(DEFAULT_ASSIGNMENT_ALLOWED_FILE_TYPES)

    max_mb = min(int(material.max_submission_file_size_mb or 10), 25)
    max_bytes = min(max_mb * 1024 * 1024, settings.STUDY_MATERIAL_MAX_FILE_SIZE)

    saved_paths: list[Path] = []
    files_data: list[dict] = []

    try:
        for uploaded_file in files:
            original_name = Path(
                uploaded_file.filename or "submission"
            ).name[:255]
            extension = Path(original_name).suffix.lower()

            if extension not in allowed_set:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"File type '{extension or 'unknown'}' is not allowed. "
                        f"Allowed formats: {', '.join(sorted(allowed_set))}"
                    ),
                )

            stored_filename = f"{uuid4().hex}{extension}"
            file_path = get_safe_submission_upload_path(stored_filename)
            content_type = (
                uploaded_file.content_type
                or mimetypes.guess_type(original_name)[0]
                or "application/octet-stream"
            )

            file_size = stream_upload_to_path(
                uploaded_file,
                file_path,
                max_bytes=max_bytes,
                limit_label=f"'{original_name}' exceeds the {max_mb} MB file size limit.",
            )
            saved_paths.append(file_path)

            _validate_submission_mime_and_magic(
                extension,
                content_type,
                file_path,
            )

            files_data.append(
                {
                    "original_filename": original_name,
                    "stored_filename": stored_filename,
                    "storage_path": str(file_path),
                    "file_extension": extension,
                    "file_size": file_size,
                    "mime_type": content_type,
                }
            )
        return files_data, saved_paths
    except Exception:
        for path in saved_paths:
            path.unlink(missing_ok=True)
        raise


@router.put(
    "/{material_id}/file",
    response_model=StudyMaterialResponse,
)
def replace_study_material_file(
    material_id: UUID,
    uploaded_file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_MANAGE.value)
    ),
):
    original_name = Path(uploaded_file.filename or "document").name[:255]
    extension = Path(original_name).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This file type is not supported.",
        )

    stored_filename = f"{uuid4().hex}{extension}"
    file_path = get_safe_upload_path(stored_filename)
    content_type = (
        uploaded_file.content_type
        or mimetypes.guess_type(original_name)[0]
        or "application/octet-stream"
    )

    try:
        file_size = stream_upload_to_path(
            uploaded_file,
            file_path,
            max_bytes=settings.STUDY_MATERIAL_MAX_FILE_SIZE,
            limit_label="File exceeds the 25 MB upload limit.",
        )
        file_data = {
            "original_filename": original_name,
            "stored_filename": stored_filename,
            "storage_path": str(file_path),
            "content_type": content_type,
            "file_extension": extension,
            "file_size": file_size,
        }
        return StudyMaterialService(db).replace_material_file(
            material_id,
            file_data,
            current_user,
        )
    except Exception:
        file_path.unlink(missing_ok=True)
        raise
    finally:
        uploaded_file.file.close()


@router.post(
    "/{material_id}/submissions",
    response_model=AssignmentSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_study_material_assignment(
    material_id: UUID,
    submission_comments: str | None = Form(None),
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    service = StudyMaterialService(db)
    _, material, _, _ = service.validate_student_submission_eligibility(
        material_id,
        current_user,
    )

    saved_paths: list[Path] = []
    try:
        files_data, saved_paths = _store_submission_files(service, material, files)
        return service.create_student_submission(
            material_id,
            files_data,
            submission_comments,
            current_user,
        )
    except Exception:
        for path in saved_paths:
            path.unlink(missing_ok=True)
        raise
    finally:
        for uploaded_file in files:
            uploaded_file.file.close()


@router.post(
    "/{material_id}/submissions/{submission_id}/files",
    response_model=AssignmentSubmissionResponse,
)
def add_files_to_submission(
    material_id: UUID,
    submission_id: UUID,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    service = StudyMaterialService(db)
    _, material, _ = service.validate_add_files_eligibility(
        material_id,
        submission_id,
        current_user,
    )

    saved_paths: list[Path] = []
    try:
        files_data, saved_paths = _store_submission_files(service, material, files)
        return service.add_submission_files(
            material_id,
            submission_id,
            files_data,
            current_user,
        )
    except Exception:
        for path in saved_paths:
            path.unlink(missing_ok=True)
        raise
    finally:
        for uploaded_file in files:
            uploaded_file.file.close()


@router.post(
    "/{material_id}/submissions/{submission_id}/comments",
    response_model=AssignmentSubmissionResponse,
)
def add_comment_to_submission(
    material_id: UUID,
    submission_id: UUID,
    payload: StudentSubmissionCommentRequest,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    return StudyMaterialService(db).add_submission_comment(
        material_id,
        submission_id,
        payload.comment,
        current_user,
    )


@router.get(
    "/{material_id}/my-submissions",
    response_model=StudentAssignmentHistoryResponse,
)
def get_my_assignment_submissions(
    material_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    return StudyMaterialService(db).get_student_submission_history(
        material_id,
        current_user,
    )


@router.get(
    "/{material_id}/submissions",
    response_model=AssignmentSubmissionOverviewResponse,
)
def list_assignment_submissions(
    material_id: UUID,
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    batch_id: UUID | None = Query(default=None),
    submitted_date: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_MANAGE.value)
    ),
):
    return StudyMaterialService(db).get_faculty_submissions_overview(
        material_id,
        current_user,
        search=search,
        status_filter=status_filter,
        batch_id=batch_id,
        submitted_date=submitted_date,
    )


@router.post(
    "/{material_id}/submissions/{submission_id}/evaluate",
    response_model=FacultyAssignmentSubmissionResponse,
)
def evaluate_assignment_submission(
    material_id: UUID,
    submission_id: UUID,
    payload: AssignmentEvaluationRequest,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_MANAGE.value)
    ),
):
    return StudyMaterialService(db).evaluate_submission(
        material_id,
        submission_id,
        payload,
        current_user,
    )


@router.get(
    "/submissions/{submission_id}/files/{file_id}/download",
)
def download_submission_file(
    submission_id: UUID,
    file_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.MANUALS_VIEW.value)
    ),
):
    file_obj, storage_path = StudyMaterialService(
        db
    ).get_submission_file_download(
        submission_id,
        file_id,
        current_user,
    )

    safe_path = validate_submission_storage_path(str(storage_path))

    return FileResponse(
        path=safe_path,
        filename=file_obj.original_filename,
        media_type=file_obj.mime_type or "application/octet-stream",
    )
