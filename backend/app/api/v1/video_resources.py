from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.db.session import get_db
from app.models.identity import User
from app.schemas.video_resource import (
    VideoPreviewParseRequest,
    VideoPreviewParseResponse,
    VideoResourceCreate,
    VideoResourceListResponse,
    VideoResourceResponse,
    VideoResourceUpdate,
    VideoTargetOptionsResponse,
    VideoThumbnailUploadResponse,
)
from app.services.video_resource_service import VideoResourceService


router = APIRouter(
    prefix="/video-resources",
    tags=["Video Resources"],
)


@router.get("/student/feed", response_model=VideoResourceListResponse)
def get_student_video_feed(
    category: str | None = Query(default=None, max_length=80),
    search: str | None = Query(default=None, max_length=120),
    limit: int | None = Query(default=None, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return VideoResourceService(db).list_student_feed(
        current_user,
        category=category,
        search=search,
        limit=limit,
    )


@router.get("/student/{video_id}", response_model=VideoResourceResponse)
def get_student_video_detail(
    video_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return VideoResourceService(db).get_student_video_detail(current_user, video_id)


@router.get("/target-options", response_model=VideoTargetOptionsResponse)
def get_video_target_options(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return VideoResourceService(db).get_target_options(current_user)


@router.post("/parse-preview", response_model=VideoPreviewParseResponse)
def parse_video_preview(
    payload: VideoPreviewParseRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return VideoResourceService(db).parse_preview(current_user, payload.video_url)


@router.post("/thumbnail-upload", response_model=VideoThumbnailUploadResponse)
def upload_video_thumbnail(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return VideoResourceService(db).upload_thumbnail(file, current_user)


@router.get("/thumbnail/file/{owner_id}/{filename}")
def get_video_thumbnail_file(
    owner_id: UUID,
    filename: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    file_path = VideoResourceService(db).get_thumbnail_file(
        owner_id,
        filename,
        current_user,
    )
    return FileResponse(
        path=file_path,
        media_type="image/webp",
        headers={
            "Cache-Control": "private, max-age=86400, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/manage", response_model=VideoResourceListResponse)
def list_managed_videos(
    category: str | None = Query(default=None, max_length=80),
    status_filter: str | None = Query(default=None, alias="status", max_length=20),
    search: str | None = Query(default=None, max_length=120),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return VideoResourceService(db).list_manage_videos(
        current_user,
        category=category,
        status_filter=status_filter,
        search=search,
    )


@router.post("", response_model=VideoResourceResponse, status_code=status.HTTP_201_CREATED)
def create_video_resource(
    payload: VideoResourceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return VideoResourceService(db).create_video(current_user, payload)


@router.patch("/{video_id}", response_model=VideoResourceResponse)
def update_video_resource(
    video_id: UUID,
    payload: VideoResourceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return VideoResourceService(db).update_video(current_user, video_id, payload)


@router.delete("/{video_id}")
def delete_video_resource(
    video_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return VideoResourceService(db).delete_video(current_user, video_id)
