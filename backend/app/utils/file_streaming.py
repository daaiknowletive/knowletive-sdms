from collections.abc import Callable
from pathlib import Path

from fastapi import HTTPException, UploadFile, status


def stream_upload_to_path(
    upload_file: UploadFile,
    target_path: Path,
    *,
    max_bytes: int,
    limit_label: str | None = None,
    empty_label: str | None = None,
    first_chunk_validator: Callable[[bytes], None] | None = None,
    chunk_size: int = 64 * 1024,
) -> int:
    """
    Stream an UploadFile directly to disk in bounded chunks without loading the
    entire payload into RAM. Removes partial files on empty, invalid, or oversized uploads.
    """
    target_path.parent.mkdir(parents=True, exist_ok=True)
    total_bytes = 0
    is_first_chunk = True

    try:
        upload_file.file.seek(0)
    except Exception:
        pass

    try:
        with target_path.open("wb") as out_file:
            while True:
                chunk = upload_file.file.read(chunk_size)
                if not chunk:
                    break
                if is_first_chunk:
                    is_first_chunk = False
                    if first_chunk_validator is not None:
                        first_chunk_validator(chunk)
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=limit_label
                        or f"File exceeds the {max_bytes // (1024 * 1024)} MB upload limit.",
                    )
                out_file.write(chunk)
    except Exception:
        target_path.unlink(missing_ok=True)
        raise

    if total_bytes == 0:
        target_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=empty_label or "Uploaded file is empty.",
        )

    return total_bytes
