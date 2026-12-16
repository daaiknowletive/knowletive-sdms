from dataclasses import dataclass
import re
from urllib.parse import parse_qs, urlparse


YOUTUBE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
VIMEO_ID_RE = re.compile(r"^(\d+)")
DRIVE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{10,}$")
LOOM_ID_RE = re.compile(r"^[A-Za-z0-9]{16,64}$")
DAILYMOTION_ID_RE = re.compile(r"^[A-Za-z0-9]+$")
INTERNAL_THUMBNAIL_PATH_RE = re.compile(
    r"^/api/video-resources/thumbnail/file/[0-9a-fA-F-]{36}/[A-Za-z0-9_-]+\.webp$"
)


@dataclass(frozen=True)
class ParsedVideoUrl:
    video_url: str
    platform: str
    embed_url: str | None
    thumbnail_url: str | None


def validate_http_url(raw_url: str, *, field_label: str = "URL") -> str:
    """Validate and normalize an HTTP/HTTPS URL, rejecting unsafe schemes."""
    cleaned = (raw_url or "").strip()
    if not cleaned:
        raise ValueError(f"{field_label} is required.")

    parsed = urlparse(cleaned)
    scheme = (parsed.scheme or "").lower()
    if scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError(f"{field_label} must be a valid http or https URL.")

    return cleaned


def validate_thumbnail_url(raw_url: str) -> str:
    """Validate external http/https URLs or signed internal uploaded thumbnail paths."""
    cleaned = (raw_url or "").strip()
    if not cleaned:
        raise ValueError("Thumbnail URL is required.")

    if INTERNAL_THUMBNAIL_PATH_RE.match(cleaned) and ".." not in cleaned:
        return cleaned

    return validate_http_url(cleaned, field_label="Thumbnail URL")


def _extract_youtube_info(parsed) -> tuple[str, str] | None:
    host = (parsed.hostname or "").lower().removeprefix("www.").removeprefix("m.")
    path = parsed.path or ""
    parts = [part for part in path.split("/") if part]
    query = parse_qs(parsed.query)

    if host == "youtu.be" and parts:
        candidate = parts[0]
        if YOUTUBE_ID_RE.match(candidate):
            return candidate, "YOUTUBE"

    if host in {"youtube.com", "youtube-nocookie.com"}:
        if path == "/watch" or (parts and parts[0] == "watch"):
            candidate = (query.get("v") or [""])[0]
            if YOUTUBE_ID_RE.match(candidate):
                return candidate, "YOUTUBE"

        if len(parts) >= 2 and parts[0] in {"shorts", "embed", "live", "v"}:
            candidate = parts[1]
            if YOUTUBE_ID_RE.match(candidate):
                platform = "YOUTUBE_SHORTS" if parts[0] == "shorts" else "YOUTUBE"
                return candidate, platform

    return None


def _extract_drive_file_id(parsed) -> str | None:
    host = (parsed.hostname or "").lower()
    if host not in {"drive.google.com", "docs.google.com"}:
        return None

    parts = [part for part in (parsed.path or "").split("/") if part]
    if len(parts) >= 3 and parts[0] == "file" and parts[1] == "d":
        candidate = parts[2]
        if DRIVE_ID_RE.match(candidate):
            return candidate

    query = parse_qs(parsed.query)
    candidate = (query.get("id") or [""])[0]
    if candidate and DRIVE_ID_RE.match(candidate):
        return candidate

    return None


def _extract_vimeo_id(parsed) -> str | None:
    host = (parsed.hostname or "").lower().removeprefix("www.")
    if host not in {"vimeo.com", "player.vimeo.com"}:
        return None

    parts = [part for part in (parsed.path or "").split("/") if part]
    for part in reversed(parts):
        match = VIMEO_ID_RE.match(part)
        if match:
            return match.group(1)

    return None


def parse_video_url(raw_url: str) -> ParsedVideoUrl:
    """Detect platform and generate safe embed & thumbnail URLs when supported."""
    cleaned = validate_http_url(raw_url, field_label="Video URL")
    parsed = urlparse(cleaned)
    host = (parsed.hostname or "").lower().removeprefix("www.")
    path = parsed.path or ""
    parts = [part for part in path.split("/") if part]

    yt_info = _extract_youtube_info(parsed)
    if yt_info:
        video_id, platform = yt_info
        return ParsedVideoUrl(
            video_url=cleaned,
            platform=platform,
            embed_url=f"https://www.youtube.com/embed/{video_id}?rel=0",
            thumbnail_url=f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg",
        )

    drive_id = _extract_drive_file_id(parsed)
    if drive_id:
        return ParsedVideoUrl(
            video_url=cleaned,
            platform="GOOGLE_DRIVE",
            embed_url=f"https://drive.google.com/file/d/{drive_id}/preview",
            thumbnail_url=f"https://drive.google.com/thumbnail?id={drive_id}&sz=w800",
        )

    vimeo_id = _extract_vimeo_id(parsed)
    if vimeo_id:
        return ParsedVideoUrl(
            video_url=cleaned,
            platform="VIMEO",
            embed_url=f"https://player.vimeo.com/video/{vimeo_id}",
            thumbnail_url=None,
        )

    if host == "loom.com" and len(parts) >= 2 and parts[0] in {"share", "embed"}:
        candidate = parts[1]
        if LOOM_ID_RE.match(candidate):
            return ParsedVideoUrl(
                video_url=cleaned,
                platform="OTHER",
                embed_url=f"https://www.loom.com/embed/{candidate}",
                thumbnail_url=None,
            )

    if host == "dailymotion.com" and len(parts) >= 2 and parts[0] == "video":
        candidate = parts[1].split("_")[0]
        if DAILYMOTION_ID_RE.match(candidate):
            return ParsedVideoUrl(
                video_url=cleaned,
                platform="OTHER",
                embed_url=f"https://www.dailymotion.com/embed/video/{candidate}",
                thumbnail_url=None,
            )

    if host == "dai.ly" and parts and DAILYMOTION_ID_RE.match(parts[0]):
        return ParsedVideoUrl(
            video_url=cleaned,
            platform="OTHER",
            embed_url=f"https://www.dailymotion.com/embed/video/{parts[0]}",
            thumbnail_url=None,
        )

    lower_path = path.lower()
    if lower_path.endswith((".mp4", ".webm", ".ogg")) or "/embed" in lower_path:
        return ParsedVideoUrl(
            video_url=cleaned,
            platform="OTHER",
            embed_url=cleaned,
            thumbnail_url=None,
        )

    return ParsedVideoUrl(
        video_url=cleaned,
        platform="OTHER",
        embed_url=None,
        thumbnail_url=None,
    )
