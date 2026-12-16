import io
from pathlib import Path
import time
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.roles import RoleCode
from app.models.identity import User
from app.models.people import Student
from app.services.leaderboard_service import invalidate_leaderboard_cache


ALLOWED_PROFILE_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_PROFILE_IMAGE_MIMES = {
    "image/jpeg",
    "image/jpg",
    "image/pjpeg",
    "image/png",
    "image/webp",
}
ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "WEBP"}
TARGET_AVATAR_SIZE = (400, 400)
MAX_SOURCE_DIMENSION = 8000
MAX_SOURCE_PIXELS = 25_000_000
WEBP_QUALITY = 85


class ProfilePhotoService:
    """Secure upload, processing, storage, retrieval, and deletion for student avatars."""

    def __init__(self, db: Session):
        self.db = db

    @staticmethod
    def _get_active_student(db: Session, current_user: User) -> Student:
        role_code = (
            current_user.role.code.upper()
            if current_user.role and current_user.role.code
            else ""
        )
        if not current_user.is_active or role_code != RoleCode.STUDENT.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only active students can manage their profile picture.",
            )

        student = (
            db.query(Student)
            .filter(
                Student.user_id == current_user.id,
                Student.status == "ACTIVE",
            )
            .first()
        )
        if student is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Active student profile not found.",
            )
        return student

    @staticmethod
    def _student_dir(student_id: UUID) -> Path:
        base_dir = settings.PROFILE_PHOTO_UPLOAD_DIR.resolve()
        student_dir = (base_dir / str(student_id)).resolve()
        if not student_dir.is_relative_to(base_dir):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid student storage path.",
            )
        return student_dir

    @staticmethod
    def _read_bounded_upload(upload_file: UploadFile, max_bytes: int) -> bytes:
        try:
            upload_file.file.seek(0)
        except Exception:
            pass

        chunks: list[bytes] = []
        total_bytes = 0
        chunk_size = 64 * 1024

        while True:
            chunk = upload_file.file.read(chunk_size)
            if not chunk:
                break
            total_bytes += len(chunk)
            if total_bytes > max_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    detail="Profile picture must be 2 MB or smaller.",
                )
            chunks.append(chunk)

        if total_bytes == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded image file is empty.",
            )

        return b"".join(chunks)

    @staticmethod
    def _validate_and_process_image(upload_file: UploadFile) -> bytes:
        original_name = (upload_file.filename or "").strip()
        extension = Path(original_name).suffix.lower()
        if extension not in ALLOWED_PROFILE_IMAGE_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported image format. Allowed formats: JPG, JPEG, PNG, WEBP.",
            )

        content_type = (upload_file.content_type or "").split(";")[0].strip().lower()
        if content_type and content_type not in ALLOWED_PROFILE_IMAGE_MIMES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported image content type. Allowed: JPG, PNG, WEBP.",
            )

        raw_bytes = ProfilePhotoService._read_bounded_upload(
            upload_file,
            settings.PROFILE_PHOTO_MAX_FILE_SIZE,
        )

        # Verify actual image headers and reject decompression bombs / corrupted files.
        previous_max_pixels = Image.MAX_IMAGE_PIXELS
        Image.MAX_IMAGE_PIXELS = MAX_SOURCE_PIXELS
        try:
            with Image.open(io.BytesIO(raw_bytes)) as probe:
                detected_format = (probe.format or "").upper()
                if detected_format not in ALLOWED_PIL_FORMATS:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Invalid image file content. Upload a real JPG, PNG, or WEBP image.",
                    )
                width, height = probe.size
                if width <= 0 or height <= 0 or width > MAX_SOURCE_DIMENSION or height > MAX_SOURCE_DIMENSION:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Image dimensions exceed allowed limits.",
                    )
                probe.verify()

            with Image.open(io.BytesIO(raw_bytes)) as img:
                transposed = ImageOps.exif_transpose(img)
                if transposed.mode == "P":
                    has_alpha = "transparency" in transposed.info
                    transposed = transposed.convert("RGBA" if has_alpha else "RGB")
                elif transposed.mode not in ("RGB", "RGBA"):
                    has_alpha = "A" in transposed.getbands()
                    transposed = transposed.convert("RGBA" if has_alpha else "RGB")

                fitted = ImageOps.fit(
                    transposed,
                    TARGET_AVATAR_SIZE,
                    method=Image.Resampling.LANCZOS,
                    centering=(0.5, 0.5),
                )

                output = io.BytesIO()
                fitted.save(
                    output,
                    format="WEBP",
                    quality=WEBP_QUALITY,
                    method=6,
                )
                return output.getvalue()
        except HTTPException:
            raise
        except (Image.DecompressionBombError, UnidentifiedImageError, OSError):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or corrupted image file. Please upload a valid JPG, PNG, or WEBP image.",
            )
        finally:
            Image.MAX_IMAGE_PIXELS = previous_max_pixels

    @staticmethod
    def _cleanup_old_files(student_dir: Path, keep_filename: str | None = None) -> None:
        if not student_dir.exists() or not student_dir.is_dir():
            return
        for item in student_dir.iterdir():
            if not item.is_file():
                continue
            if keep_filename and item.name == keep_filename:
                continue
            try:
                item.unlink(missing_ok=True)
            except OSError:
                pass
        if keep_filename is None:
            try:
                student_dir.rmdir()
            except OSError:
                pass

    def upload_my_profile_pic(self, upload_file: UploadFile, current_user: User) -> dict:
        student = self._get_active_student(self.db, current_user)
        webp_bytes = self._validate_and_process_image(upload_file)

        student_dir = self._student_dir(student.id)
        student_dir.mkdir(parents=True, exist_ok=True)

        filename = f"{uuid4().hex}_{int(time.time())}.webp"
        target_path = (student_dir / filename).resolve()
        if not target_path.is_relative_to(student_dir):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid target filename.",
            )

        tmp_path = (student_dir / f".tmp_{filename}").resolve()
        try:
            tmp_path.write_bytes(webp_bytes)
            tmp_path.replace(target_path)

            public_url = f"/api/student/profile-pic/file/{student.id}/{filename}"
            student.profile_photo_url = public_url
            self.db.add(student)
            self.db.commit()
            self.db.refresh(student)
        except Exception:
            self.db.rollback()
            tmp_path.unlink(missing_ok=True)
            target_path.unlink(missing_ok=True)
            raise

        self._cleanup_old_files(student_dir, keep_filename=filename)
        invalidate_leaderboard_cache()

        return {
            "message": "Profile picture updated successfully.",
            "profile_photo_url": student.profile_photo_url,
            "profile_pic_url": student.profile_photo_url,
        }

    def delete_my_profile_pic(self, current_user: User) -> dict:
        student = self._get_active_student(self.db, current_user)
        student_dir = self._student_dir(student.id)

        try:
            student.profile_photo_url = None
            self.db.add(student)
            self.db.commit()
            self.db.refresh(student)
        except Exception:
            self.db.rollback()
            raise

        self._cleanup_old_files(student_dir, keep_filename=None)
        invalidate_leaderboard_cache()

        return {
            "message": "Profile picture removed successfully.",
            "profile_photo_url": None,
            "profile_pic_url": None,
        }

    def get_profile_pic_file(self, student_id: UUID, filename: str, current_user: User) -> Path:
        if not current_user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Inactive accounts cannot access profile images.",
            )

        clean_name = Path(filename).name
        if clean_name != filename or "/" in filename or "\\" in filename or ".." in filename:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid filename.",
            )

        if not clean_name.lower().endswith(".webp"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid image filename.",
            )

        student_dir = self._student_dir(student_id)
        target_path = (student_dir / clean_name).resolve()
        if not target_path.is_relative_to(student_dir) or not target_path.is_file():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Profile picture not found.",
            )

        return target_path
