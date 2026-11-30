
import mimetypes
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
    StudyMaterialCreate,
    StudyMaterialUpdate,
    StudyMaterialStatusUpdate,
    StudyMaterialResponse,
    StudyMaterialListResponse,
)
from app.services.study_material_service import StudyMaterialService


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


@router.post(
    "",
    response_model=StudyMaterialResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_study_material(
    title: str = Form(...),
    batch_ids: str = Form(...),
    description: str | None = Form(None),
    subject: str | None = Form(None),
    topic: str | None = Form(None),
    category: str = Form("NOTES"),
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

    content = await uploaded_file.read(
        settings.STUDY_MATERIAL_MAX_FILE_SIZE + 1
    )

    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(content) > settings.STUDY_MATERIAL_MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds the 25 MB upload limit.",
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
        file_path.write_bytes(content)

        payload = StudyMaterialCreate(
            title=title,
            description=description,
            subject=subject,
            topic=topic,
            category=category,
            batch_ids=parsed_batch_ids,
        )

        file_data = {
            "original_filename": original_name,
            "stored_filename": stored_filename,
            "storage_path": str(file_path),
            "content_type": content_type,
            "file_extension": extension,
            "file_size": len(content),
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
        await uploaded_file.close()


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
    return StudyMaterialService(db).get_material(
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
