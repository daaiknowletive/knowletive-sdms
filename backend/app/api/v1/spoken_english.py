
from pathlib import Path
from uuid import UUID, uuid4
import re

from fastapi import (
    APIRouter,
    Depends,
    Query,
    Body,
    UploadFile,
    File,
    Form,
    HTTPException,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.config import settings
from app.core.permissions import PermissionCode
from app.core.dependencies import require_permissions

from app.schemas.spoken_english import (
    SpokenEnglishLessonCreate,
    SpokenEnglishLessonUpdate,
    SpokenEnglishLessonResponse,
    SpokenEnglishMaterialCreate,
    SpokenEnglishMaterialResponse,
    SpokenEnglishVocabularyCreate,
    SpokenEnglishVocabularyUpdate,
    SpokenEnglishVocabularyResponse,
    SpokenEnglishAssignmentCreate,
    SpokenEnglishAssignmentUpdate,
    SpokenEnglishAssignmentResponse,
    SpokenEnglishSubmissionCreate,
    SpokenEnglishSubmissionResponse,
    SpokenEnglishSubmissionDetailResponse,
    SpokenEnglishEvaluationCreate,
    SpokenEnglishEvaluationResponse,
    SpokenEnglishLessonPaginatedResponse,
    SpokenEnglishAssignmentPaginatedResponse,
    SpokenEnglishSubmissionPaginatedResponse,
)

from app.services.spoken_english_service import (
    SpokenEnglishService,
)


router = APIRouter(
    prefix="/spoken-english",
    tags=["Spoken English"],
)


# =========================================================
# COMMON HELPERS
# =========================================================

def handle_service_error(error: Exception):
    if isinstance(error, PermissionError):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(error),
        )

    if isinstance(error, ValueError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        )

    raise error


def execute_service(method, *args, **kwargs):
    try:
        return method(*args, **kwargs)
    except (PermissionError, ValueError) as error:
        handle_service_error(error)


def safe_filename(filename: str) -> str:
    filename = Path(filename or "upload").name
    filename = re.sub(r"[^A-Za-z0-9._-]", "_", filename)
    return filename[:255]


async def save_spoken_file(file: UploadFile):
    if not file or not file.filename:
        raise HTTPException(
            status_code=400,
            detail="A valid file is required.",
        )

    original_filename = safe_filename(file.filename)
    extension = Path(original_filename).suffix.lower()

    allowed_extensions = {
        ".pdf",
        ".ppt",
        ".pptx",
        ".doc",
        ".docx",
        ".txt",
        ".mp3",
        ".wav",
        ".m4a",
        ".ogg",
        ".webm",
        ".mp4",
    }

    if extension not in allowed_extensions:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type.",
        )

    content = await file.read(
        settings.SPOKEN_ENGLISH_UPLOAD_MAX_FILE_SIZE + 1
    )

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty.",
        )

    if len(content) > settings.SPOKEN_ENGLISH_UPLOAD_MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Maximum file size is 20 MB.",
        )

    # Basic file signature validation for common formats.
    signatures = {
        ".pdf": lambda b: b.startswith(b"%PDF-"),
        ".png": lambda b: b.startswith(b"\x89PNG"),
        ".jpg": lambda b: b.startswith(b"\xff\xd8\xff"),
        ".mp3": lambda b: (
            b.startswith(b"ID3")
            or (
                len(b) > 1
                and b[0] == 0xFF
                and (b[1] & 0xE0) == 0xE0
            )
        ),
        ".wav": lambda b: b.startswith(b"RIFF") and b[8:12] == b"WAVE",
        ".ogg": lambda b: b.startswith(b"OggS"),
        ".webm": lambda b: b.startswith(b"\x1A\x45\xDF\xA3"),
        ".mp4": lambda b: len(b) > 12 and b[4:8] == b"ftyp",
    }

    if extension in signatures and not signatures[extension](content):
        raise HTTPException(
            status_code=400,
            detail="File content does not match its extension.",
        )

    upload_dir = settings.SPOKEN_ENGLISH_UPLOAD_DIR
    upload_dir.mkdir(parents=True, exist_ok=True)

    stored_filename = f"{uuid4().hex}{extension}"
    destination = upload_dir / stored_filename

    try:
        destination.write_bytes(content)
    except OSError:
        raise HTTPException(
            status_code=500,
            detail="Unable to save uploaded file.",
        )

    return {
        "original_filename": original_filename,
        "stored_filename": stored_filename,
        "storage_path": str(destination.resolve()),
        "content_type": file.content_type or "application/octet-stream",
        "file_size": len(content),
        "path": destination,
    }


def get_safe_upload_path(storage_path: str) -> Path:
    upload_dir = settings.SPOKEN_ENGLISH_UPLOAD_DIR.resolve()
    requested_path = Path(storage_path).resolve()

    if not requested_path.is_relative_to(upload_dir):
        raise HTTPException(
            status_code=403,
            detail="Invalid file path.",
        )

    if not requested_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="File not found.",
        )

    return requested_path


# =========================================================
# LESSONS
# =========================================================

@router.get(
    "/lessons",
    response_model=SpokenEnglishLessonPaginatedResponse,
)
def list_lessons(
    batch_id: UUID | None = Query(None),
    lesson_status: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).list_lessons,
        current_user=current_user,
        batch_id=batch_id,
        status=lesson_status,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/lessons",
    response_model=SpokenEnglishLessonResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_lesson(
    payload: SpokenEnglishLessonCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_MANAGE.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).create_lesson,
        payload.model_dump(),
        current_user,
    )


@router.get(
    "/lessons/{lesson_id}",
    response_model=SpokenEnglishLessonResponse,
)
def get_lesson(
    lesson_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).get_lesson,
        lesson_id,
        current_user,
    )


@router.patch(
    "/lessons/{lesson_id}",
    response_model=SpokenEnglishLessonResponse,
)
def update_lesson(
    lesson_id: UUID,
    payload: SpokenEnglishLessonUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_MANAGE.value)
    ),
):
    data = payload.model_dump(
        exclude_unset=True,
        exclude={"status"},
    )

    return execute_service(
        SpokenEnglishService(db).update_lesson,
        lesson_id,
        data,
        current_user,
    )


@router.patch(
    "/lessons/{lesson_id}/status",
    response_model=SpokenEnglishLessonResponse,
)
def change_lesson_status(
    lesson_id: UUID,
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_MANAGE.value)
    ),
):
    new_status = payload.get("status")

    if not new_status:
        raise HTTPException(
            status_code=422,
            detail="Lesson status is required.",
        )

    return execute_service(
        SpokenEnglishService(db).change_lesson_status,
        lesson_id,
        new_status,
        current_user,
    )


# =========================================================
# LESSON MATERIALS
# =========================================================

@router.get(
    "/lessons/{lesson_id}/materials",
    response_model=list[SpokenEnglishMaterialResponse],
)
def list_materials(
    lesson_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).list_materials,
        lesson_id,
        current_user,
    )


@router.post(
    "/lessons/{lesson_id}/materials",
    response_model=SpokenEnglishMaterialResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_material(
    lesson_id: UUID,
    title: str = Form(...),
    material_type: str = Form(...),
    external_url: str | None = Form(None),
    file: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_MANAGE.value)
    ),
):
    saved = None

    try:
        data = {
            "lesson_id": lesson_id,
            "title": title,
            "material_type": material_type.upper(),
            "external_url": external_url,
        }

        if file:
            saved = await save_spoken_file(file)
            data.update({
                key: saved[key]
                for key in (
                    "original_filename",
                    "stored_filename",
                    "storage_path",
                    "content_type",
                    "file_size",
                )
            })

        return SpokenEnglishService(db).add_material(
            lesson_id,
            data,
            current_user,
        )

    except (PermissionError, ValueError) as error:
        if saved:
            saved["path"].unlink(missing_ok=True)
        handle_service_error(error)

    except Exception:
        if saved:
            saved["path"].unlink(missing_ok=True)
        raise


@router.delete(
    "/materials/{material_id}",
)
def delete_material(
    material_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_MANAGE.value)
    ),
):
    service = SpokenEnglishService(db)

    try:
        material = service.repository.get_material_by_id(material_id)

        if not material:
            raise HTTPException(
                status_code=404,
                detail="Material not found.",
            )

        storage_path = material.storage_path
        result = service.delete_material(material_id, current_user)

        if storage_path:
            path = get_safe_upload_path(storage_path)
            path.unlink(missing_ok=True)

        return result

    except (PermissionError, ValueError) as error:
        handle_service_error(error)


@router.get("/materials/{material_id}/download")
def download_material(
    material_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    service = SpokenEnglishService(db)

    material = execute_service(
        service.repository.get_material_by_id,
        material_id,
    )

    if not material:
        raise HTTPException(404, "Material not found.")

    execute_service(
        service.get_lesson,
        material.lesson_id,
        current_user,
    )

    if not material.storage_path:
        raise HTTPException(404, "No file is attached to this material.")

    path = get_safe_upload_path(material.storage_path)

    return FileResponse(
        path,
        filename=material.original_filename or path.name,
        media_type=material.content_type or "application/octet-stream",
    )


# =========================================================
# VOCABULARY
# =========================================================

@router.get("/vocabulary")
def list_vocabulary(
    difficulty: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).list_vocabulary,
        current_user=current_user,
        difficulty=difficulty,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/vocabulary",
    response_model=SpokenEnglishVocabularyResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_vocabulary(
    payload: SpokenEnglishVocabularyCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_MANAGE.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).create_vocabulary,
        payload.model_dump(),
        current_user,
    )


@router.patch(
    "/vocabulary/{vocabulary_id}",
    response_model=SpokenEnglishVocabularyResponse,
)
def update_vocabulary(
    vocabulary_id: UUID,
    payload: SpokenEnglishVocabularyUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_MANAGE.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).update_vocabulary,
        vocabulary_id,
        payload.model_dump(exclude_unset=True),
        current_user,
    )


# =========================================================
# PRACTICE ASSIGNMENTS
# =========================================================

@router.get(
    "/assignments",
    response_model=SpokenEnglishAssignmentPaginatedResponse,
)
def list_assignments(
    batch_id: UUID | None = Query(None),
    assignment_status: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).list_assignments,
        current_user=current_user,
        batch_id=batch_id,
        status=assignment_status,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/assignments",
    response_model=SpokenEnglishAssignmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_assignment(
    payload: SpokenEnglishAssignmentCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_MANAGE.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).create_assignment,
        payload.model_dump(),
        current_user,
    )


@router.get(
    "/assignments/{assignment_id}",
    response_model=SpokenEnglishAssignmentResponse,
)
def get_assignment(
    assignment_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).get_assignment,
        assignment_id,
        current_user,
    )


@router.patch(
    "/assignments/{assignment_id}",
    response_model=SpokenEnglishAssignmentResponse,
)
def update_assignment(
    assignment_id: UUID,
    payload: SpokenEnglishAssignmentUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_MANAGE.value)
    ),
):
    data = payload.model_dump(
        exclude_unset=True,
        exclude={"status"},
    )

    return execute_service(
        SpokenEnglishService(db).update_assignment,
        assignment_id,
        data,
        current_user,
    )


@router.patch(
    "/assignments/{assignment_id}/status",
    response_model=SpokenEnglishAssignmentResponse,
)
def change_assignment_status(
    assignment_id: UUID,
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_MANAGE.value)
    ),
):
    new_status = payload.get("status")

    if not new_status:
        raise HTTPException(
            status_code=422,
            detail="Assignment status is required.",
        )

    return execute_service(
        SpokenEnglishService(db).change_assignment_status,
        assignment_id,
        new_status,
        current_user,
    )


# =========================================================
# STUDENT SUBMISSIONS
# =========================================================

@router.post(
    "/assignments/{assignment_id}/submit",
    response_model=SpokenEnglishSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def submit_assignment(
    assignment_id: UUID,
    submission_text: str | None = Form(None),
    file: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_SUBMIT.value)
    ),
):
    saved = None

    try:
        data = {
            "submission_text": submission_text,
        }

        if file:
            saved = await save_spoken_file(file)
            data.update({
                key: saved[key]
                for key in (
                    "original_filename",
                    "stored_filename",
                    "storage_path",
                    "content_type",
                    "file_size",
                )
            })

        return SpokenEnglishService(db).submit_assignment(
            assignment_id,
            data,
            current_user,
        )

    except (PermissionError, ValueError) as error:
        if saved:
            saved["path"].unlink(missing_ok=True)
        handle_service_error(error)

    except Exception:
        if saved:
            saved["path"].unlink(missing_ok=True)
        raise


@router.get(
    "/my-submissions",
    response_model=list[SpokenEnglishSubmissionDetailResponse],
)
def get_my_submissions(
    assignment_id: UUID | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).get_my_submissions,
        current_user=current_user,
        assignment_id=assignment_id,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/submissions",
    response_model=SpokenEnglishSubmissionPaginatedResponse,
)
def list_submissions(
    assignment_id: UUID | None = Query(None),
    batch_id: UUID | None = Query(None),
    student_id: UUID | None = Query(None),
    submission_status: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).list_submissions,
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
    response_model=SpokenEnglishSubmissionDetailResponse,
)
def get_submission(
    submission_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).get_submission,
        submission_id,
        current_user,
    )


# =========================================================
# SUBMISSION FILE DOWNLOAD
# =========================================================

@router.get("/submissions/{submission_id}/download")
def download_submission_file(
    submission_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    service = SpokenEnglishService(db)

    submission = execute_service(
        service.get_submission,
        submission_id,
        current_user,
    )

    if not submission.storage_path:
        raise HTTPException(
            status_code=404,
            detail="No file attached to this submission.",
        )

    path = get_safe_upload_path(submission.storage_path)

    return FileResponse(
        path,
        filename=submission.original_filename or path.name,
        media_type=submission.content_type or "application/octet-stream",
    )


# =========================================================
# EVALUATION
# =========================================================

@router.post(
    "/submissions/{submission_id}/evaluate",
    response_model=SpokenEnglishSubmissionDetailResponse,
)
def evaluate_submission(
    submission_id: UUID,
    payload: SpokenEnglishEvaluationCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_MANAGE.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).evaluate_submission,
        submission_id,
        payload.model_dump(),
        current_user,
    )


@router.get(
    "/submissions/{submission_id}/evaluations",
    response_model=list[SpokenEnglishEvaluationResponse],
)
def get_evaluation_history(
    submission_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_permissions(PermissionCode.SPOKEN_ENGLISH_VIEW.value)
    ),
):
    return execute_service(
        SpokenEnglishService(db).get_evaluation_history,
        submission_id,
        current_user,
    )
