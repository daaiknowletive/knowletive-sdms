import io
from pathlib import Path

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError


ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_IMAGE_MIMES = {
    "image/jpeg",
    "image/jpg",
    "image/pjpeg",
    "image/png",
    "image/webp",
}
ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_SOURCE_DIMENSION = 8000
MAX_SOURCE_PIXELS = 25_000_000


def process_uploaded_image_to_webp(
    upload_file: UploadFile,
    *,
    max_bytes: int,
    max_dimensions: tuple[int, int] = (1280, 1280),
    quality: int = 85,
    max_mb_label: str = "5 MB",
) -> bytes:
    """Validate an uploaded image and convert/resize it safely to WebP without cropping."""
    original_name = (upload_file.filename or "").strip()
    extension = Path(original_name).suffix.lower()
    if extension not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Allowed formats: JPG, JPEG, PNG, WEBP.",
        )

    content_type = (upload_file.content_type or "").split(";")[0].strip().lower()
    if content_type and content_type not in ALLOWED_IMAGE_MIMES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image content type. Allowed: JPG, PNG, WEBP.",
        )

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
                detail=f"Thumbnail image must be {max_mb_label} or smaller.",
            )
        chunks.append(chunk)

    if total_bytes == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )

    raw_bytes = b"".join(chunks)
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
            if (
                width <= 0
                or height <= 0
                or width > MAX_SOURCE_DIMENSION
                or height > MAX_SOURCE_DIMENSION
            ):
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

            resized = transposed.copy()
            resized.thumbnail(
                max_dimensions,
                resample=Image.Resampling.LANCZOS,
            )

            output = io.BytesIO()
            resized.save(output, format="WEBP", quality=quality, method=6)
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
