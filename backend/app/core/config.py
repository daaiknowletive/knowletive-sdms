
from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_DIR / ".env"

class Settings(BaseSettings):
    APP_NAME: str = "Knowletive Student Development and Management System"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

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


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
