from pathlib import Path
from typing import List, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "LexGuard AI"
    APP_VERSION: str = "1.0.0"

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GEMINI_EMBEDDING_MODEL: str = "text-embedding-004"

    DATABASE_URL: str = "sqlite+aiosqlite:///./lexguard.db"

    QDRANT_URL: Optional[str] = None
    QDRANT_PATH: str = "./qdrant_storage"
    QDRANT_COLLECTION: str = "lexguard_clauses"

    UPLOAD_DIR: str = "./uploads"
    CORS_ORIGINS: List[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    FUZZY_VERIFY_THRESHOLD: int = 92
    GRAPH_MAX_CONTEXT_TOKENS: int = 2500

    @property
    def upload_path(self) -> Path:
        p = Path(self.UPLOAD_DIR)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def has_gemini_key(self) -> bool:
        key = (self.GEMINI_API_KEY or "").strip()
        return bool(key) and key != "your_gemini_api_key_here"


settings = Settings()
