
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_DIR / ".env"


class Settings(BaseSettings):
    APP_NAME: str = "Knowletive Student Development and Management System"
    APP_ENV: str = "development"
    DEBUG: bool = True
    SQL_ECHO: bool = False
    API_V1_PREFIX: str = "/api/v1"

    # Database connection pool & safety limits
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20
    DB_POOL_RECYCLE: int = 1800
    DB_POOL_TIMEOUT: int = 30
    DB_STATEMENT_TIMEOUT_MS: int = 30000
    SLOW_REQUEST_THRESHOLD_MS: float = 500.0

    # Daily Work file uploads — existing configuration
    WORK_UPLOAD_DIR: Path = (
        BACKEND_DIR / "private_uploads" / "work_submissions"
    )
    WORK_UPLOAD_MAX_FILE_SIZE: int = 10 * 1024 * 1024  # 10 MB
    WORK_UPLOAD_MAX_FILES: int = 5

    # Spoken English file uploads
    SPOKEN_ENGLISH_UPLOAD_DIR: Path = (
        BACKEND_DIR / "private_uploads" / "spoken_english"
    )
    SPOKEN_ENGLISH_UPLOAD_MAX_FILE_SIZE: int = 20 * 1024 * 1024  # 20 MB
    # Community Feed uploads — separate private storage
    COMMUNITY_UPLOAD_DIR: Path = (
        BACKEND_DIR / "private_uploads" / "community"
    )
    COMMUNITY_MAX_FILE_SIZE: int = 10 * 1024 * 1024  # 10 MB per file
    COMMUNITY_MAX_FILES_PER_POST: int = 5

    # Study Material uploads — separate private storage
    STUDY_MATERIAL_UPLOAD_DIR: Path = (
        BACKEND_DIR / "private_uploads" / "study_materials"
    )
    STUDY_MATERIAL_MAX_FILE_SIZE: int = 25 * 1024 * 1024  # 25 MB

    # Student Profile Photo uploads — separate private storage
    PROFILE_PHOTO_UPLOAD_DIR: Path = (
        BACKEND_DIR / "private_uploads" / "profile_photos"
    )
    PROFILE_PHOTO_MAX_FILE_SIZE: int = 2 * 1024 * 1024  # 2 MB

    # Video Resource custom thumbnail uploads — separate private storage
    VIDEO_THUMBNAIL_UPLOAD_DIR: Path = (
        BACKEND_DIR / "private_uploads" / "video_thumbnails"
    )
    VIDEO_THUMBNAIL_MAX_FILE_SIZE: int = 5 * 1024 * 1024  # 5 MB

    # Local PostgreSQL configuration
    POSTGRES_USER: str | None = None
    POSTGRES_PASSWORD: str | None = None
    POSTGRES_HOST: str = "localhost"
    POSTGRES_PORT: int = 5432
    POSTGRES_DB: str | None = None

    # Production database configuration (Neon)
    database_url: str | None = None

    # Authentication
    SECRET_KEY: str
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30

    # Transactional Email (Brevo) & Security
    EMAIL_ENCRYPTION_KEY: str | None = None
    STUDENT_PORTAL_URL: str = "https://sdms.knowletive.in"
    BREVO_WEBHOOK_SECRET: str | None = None
    EMAIL_ASYNC_DISPATCH: bool = True

    # External Self Study learning portals
    JAVA_MASTERY_URL: str | None = "https://javamastery.knowletive.in/"
    DATA_ANALYSIS_MASTERY_URL: str | None = (
        "https://data-analyst-portal.knowletive.in/"
    )

    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    @property
    def DATABASE_URL(self) -> str:
        # Production: use Neon DATABASE_URL
        if self.database_url:
            connection_url = self.database_url.strip()

            # Normalize PostgreSQL connection URL
            if connection_url.startswith("postgres://"):
                connection_url = connection_url.replace(
                    "postgres://",
                    "postgresql://",
                    1,
                )

            url = make_url(connection_url)

            # Use Psycopg 3 driver
            url = url.set(drivername="postgresql+psycopg")

            # Require SSL for remote PostgreSQL connections
            if url.host not in ("localhost", "127.0.0.1"):
                query = dict(url.query)
                query.setdefault("sslmode", "require")
                url = url.set(query=query)

            return url.render_as_string(hide_password=False)

        # Local: construct connection using individual variables
        if not all([
            self.POSTGRES_USER,
            self.POSTGRES_PASSWORD,
            self.POSTGRES_DB,
        ]):
            raise ValueError(
                "Configure DATABASE_URL or all local PostgreSQL variables."
            )

        from sqlalchemy.engine import URL

        return URL.create(
            drivername="postgresql+psycopg",
            username=self.POSTGRES_USER,
            password=self.POSTGRES_PASSWORD,
            host=self.POSTGRES_HOST,
            port=self.POSTGRES_PORT,
            database=self.POSTGRES_DB,
        ).render_as_string(hide_password=False)


def validate_external_portal_url(raw_url: str | None) -> str | None:
    """Validate external portal URL to ensure it is an absolute http/https URL."""
    if not raw_url or not isinstance(raw_url, str):
        return None
    cleaned = raw_url.strip()
    if not cleaned or any(ch.isspace() for ch in cleaned):
        return None
    try:
        parsed = urlparse(cleaned)
    except ValueError:
        return None
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        return None
    return cleaned


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
