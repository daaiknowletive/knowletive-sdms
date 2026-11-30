import mimetypes
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_current_user
from app.db.session import get_db
from app.models.identity import User
from app.schemas.community import (
    CommunityAttachmentResponse,
    CommunityPostCreate,
    CommunityPostUpdate,
    CommunityPostResponse,
    CommunityPostListResponse,
    CommunityCommentCreate,
    CommunityCommentUpdate,
    CommunityCommentResponse,
    CommunityCommentListResponse,
)
from app.services.community_service import CommunityService


ALLOWED_COMMUNITY_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".webp",
    ".pdf", ".doc", ".docx",
    ".xls", ".xlsx", ".ppt", ".pptx",
    ".txt", ".csv", ".zip", ".rar",
}

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def get_safe_community_upload_path(filename: str) -> Path:
    upload_dir = Path(settings.COMMUNITY_UPLOAD_DIR).resolve()
    upload_dir.mkdir(parents=True, exist_ok=True)

    file_path = (upload_dir / filename).resolve()

    if file_path.parent != upload_dir:
        raise HTTPException(
            status_code=400,
            detail="Invalid upload path.",
        )

    return file_path


def validate_community_storage_path(file_path: str) -> Path:
    upload_dir = Path(settings.COMMUNITY_UPLOAD_DIR).resolve()
    resolved_path = Path(file_path).resolve()

    if resolved_path.parent != upload_dir:
        raise HTTPException(
            status_code=403,
            detail="Invalid attachment location.",
        )

    if not resolved_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Community attachment file not found.",
        )

    return resolved_path


def validate_community_file_content(
    extension: str,
    content: bytes,
):
    signatures = {
        ".jpg": (b"\xff\xd8\xff",),
        ".jpeg": (b"\xff\xd8\xff",),
        ".png": (b"\x89PNG\r\n\x1a\n",),
        ".webp": (b"RIFF",),
        ".pdf": (b"%PDF-",),
        ".zip": (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08"),
        ".docx": (b"PK\x03\x04",),
        ".xlsx": (b"PK\x03\x04",),
        ".pptx": (b"PK\x03\x04",),
        ".rar": (b"Rar!\x1a\x07",),
    }

    expected = signatures.get(extension)

    if expected and not any(content.startswith(sig) for sig in expected):
        raise HTTPException(
            status_code=400,
            detail="File content does not match its extension.",
        )

    if extension == ".webp" and content[8:12] != b"WEBP":
        raise HTTPException(
            status_code=400,
            detail="Invalid WebP image.",
        )

    if extension in {".doc", ".xls", ".ppt"}:
        if not content.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
            raise HTTPException(
                status_code=400,
                detail="Invalid Office document.",
            )


router = APIRouter(
    prefix="/community",
    tags=["Community Feed"],
)


def get_community_service(
    db: Session = Depends(get_db),
) -> CommunityService:
    return CommunityService(db)


# =========================================================
# POSTS
# =========================================================

@router.post(
    "/posts",
    response_model=CommunityPostResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_community_post(
    payload: CommunityPostCreate,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.create_post(payload, current_user)


@router.get(
    "/posts",
    response_model=CommunityPostListResponse,
)
def list_community_posts(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    category: str | None = Query(default=None),
    status_filter: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.list_posts(
        current_user=current_user,
        page=page,
        page_size=page_size,
        category=category,
        status_filter=status_filter,
    )


@router.get(
    "/posts/{post_id}",
    response_model=CommunityPostResponse,
)
def get_community_post(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.get_post(post_id, current_user)


@router.patch(
    "/posts/{post_id}",
    response_model=CommunityPostResponse,
)
def update_community_post(
    post_id: UUID,
    payload: CommunityPostUpdate,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.update_post(
        post_id,
        payload,
        current_user,
    )


@router.post(
    "/posts/{post_id}/publish",
    response_model=CommunityPostResponse,
)
def publish_community_post(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.publish_post(post_id, current_user)


@router.post(
    "/posts/{post_id}/archive",
    response_model=CommunityPostResponse,
)
def archive_community_post(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.archive_post(post_id, current_user)


@router.delete(
    "/posts/{post_id}",
)
def delete_community_post(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.delete_post(post_id, current_user)


# =========================================================
# LIKES
# =========================================================

@router.post(
    "/posts/{post_id}/like",
)
def toggle_community_post_like(
    post_id: UUID,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.toggle_like(post_id, current_user)


# =========================================================
# COMMENTS AND REPLIES
# =========================================================

@router.get(
    "/posts/{post_id}/comments",
    response_model=CommunityCommentListResponse,
)
def list_community_comments(
    post_id: UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.list_comments(
        post_id=post_id,
        current_user=current_user,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/posts/{post_id}/comments",
    response_model=CommunityCommentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_community_comment(
    post_id: UUID,
    payload: CommunityCommentCreate,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.create_comment(
        post_id,
        payload,
        current_user,
    )


@router.patch(
    "/comments/{comment_id}",
    response_model=CommunityCommentResponse,
)
def update_community_comment(
    comment_id: UUID,
    payload: CommunityCommentUpdate,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.update_comment(
        comment_id,
        payload,
        current_user,
    )


@router.delete(
    "/comments/{comment_id}",
)
def delete_community_comment(
    comment_id: UUID,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    return service.delete_comment(
        comment_id,
        current_user,
    )


# =========================================================
# ATTACHMENT UPLOAD
# =========================================================

@router.post(
    "/posts/{post_id}/attachments",
    response_model=list[CommunityAttachmentResponse],
    status_code=status.HTTP_201_CREATED,
)
async def upload_community_attachments(
    post_id: UUID,
    files: list[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    if not files:
        raise HTTPException(
            status_code=400,
            detail="Select at least one file.",
        )

    if len(files) > settings.COMMUNITY_MAX_FILES_PER_POST:
        raise HTTPException(
            status_code=400,
            detail="Maximum 5 files are allowed per upload.",
        )

    saved_paths: list[Path] = []
    results = []

    try:
        for uploaded_file in files:
            original_name = Path(
                uploaded_file.filename or "attachment"
            ).name[:255]

            extension = Path(original_name).suffix.lower()

            if extension not in ALLOWED_COMMUNITY_EXTENSIONS:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unsupported file type: {extension}",
                )

            content = await uploaded_file.read(
                settings.COMMUNITY_MAX_FILE_SIZE + 1
            )

            if not content:
                raise HTTPException(
                    status_code=400,
                    detail="Empty files cannot be uploaded.",
                )

            if len(content) > settings.COMMUNITY_MAX_FILE_SIZE:
                raise HTTPException(
                    status_code=413,
                    detail="Each attachment must be 10 MB or smaller.",
                )

            validate_community_file_content(extension, content)

            stored_filename = f"{uuid4().hex}{extension}"
            file_path = get_safe_community_upload_path(stored_filename)

            content_type = (
                mimetypes.guess_type(original_name)[0]
                or uploaded_file.content_type
                or "application/octet-stream"
            )

            attachment_type = (
                "IMAGE"
                if extension in IMAGE_EXTENSIONS
                else "FILE"
            )

            file_path.write_bytes(content)
            saved_paths.append(file_path)

            attachment = service.add_attachment(
                post_id=post_id,
                file_data={
                    "attachment_type": attachment_type,
                    "original_filename": original_name,
                    "stored_filename": stored_filename,
                    "storage_path": str(file_path),
                    "content_type": content_type,
                    "file_size": len(content),
                },
                current_user=current_user,
            )

            results.append(attachment)

        # Commit all attachment database records together.
        service.commit_attachment_upload(results)

        return results

    except Exception:
        # Roll back all pending attachment database records.
        service.rollback_attachment_upload()

        # Remove files already written to disk.
        for saved_path in saved_paths:
            saved_path.unlink(missing_ok=True)

        raise

    finally:
        for uploaded_file in files:
            await uploaded_file.close()


# =========================================================
# ATTACHMENT DOWNLOAD
# =========================================================

@router.get(
    "/attachments/{attachment_id}/download",
)
def download_community_attachment(
    attachment_id: UUID,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    attachment, storage_path = service.get_attachment_download(
        attachment_id,
        current_user,
    )

    safe_path = validate_community_storage_path(storage_path)

    return FileResponse(
        path=safe_path,
        filename=attachment.original_filename,
        media_type=attachment.content_type or "application/octet-stream",
        content_disposition_type="attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.get(
    "/attachments/{attachment_id}/preview",
)
def preview_community_attachment(
    attachment_id: UUID,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    attachment, storage_path = service.get_attachment_download(
        attachment_id,
        current_user,
    )

    if attachment.attachment_type != "IMAGE":
        raise HTTPException(
            status_code=400,
            detail="Only image attachments can be previewed.",
        )

    safe_path = validate_community_storage_path(storage_path)

    return FileResponse(
        path=safe_path,
        filename=attachment.original_filename,
        media_type=attachment.content_type or "application/octet-stream",
        content_disposition_type="inline",
        headers={"X-Content-Type-Options": "nosniff"},
    )


# =========================================================
# ATTACHMENT DELETE
# =========================================================

@router.delete(
    "/attachments/{attachment_id}",
)
def delete_community_attachment(
    attachment_id: UUID,
    current_user: User = Depends(get_current_user),
    service: CommunityService = Depends(get_community_service),
):
    result = service.delete_attachment(
        attachment_id,
        current_user,
    )

    safe_path = validate_community_storage_path(
        result["storage_path"]
    )
    safe_path.unlink(missing_ok=True)

    return {"message": result["message"]}