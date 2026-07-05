from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings

_BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://intervue:intervue_secret@localhost:5432/intervue_ai"
    sqlite_path: str = ""
    secret_key: str = "dev-secret-key-change-in-production"
    cors_origins: str = "http://localhost:3000"
    ai_provider: str = "openai"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    qwen_api_key: str = ""
    qwen_model: str = "qwen-plus"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o"
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-sonnet-20241022"
    openrouter_api_key: str = ""
    openrouter_model: str = "openai/gpt-4o-mini"
    execution_provider: str = "mock"
    piston_api_url: str = "https://emkc.org/api/v2/piston"
    judge0_api_url: str = ""
    judge0_api_key: str = ""
    elevenlabs_api_key: str = ""
    elevenlabs_voice_id: str = "21m00Tcm4TlvDq8ikWAM"
    exa_api_key: str = ""
    firecrawl_api_key: str = ""

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",")]

    @property
    def sqlite_database_url(self) -> str:
        db_file = (
            Path(self.sqlite_path)
            if self.sqlite_path
            else _BACKEND_DIR / "data" / "intervue_ai.db"
        )
        return f"sqlite+aiosqlite:///{db_file.resolve().as_posix()}"

    class Config:
        env_file = (_BACKEND_DIR / ".env", _BACKEND_DIR.parent / ".env")
        extra = "ignore"


@lru_cache
def get_settings() -> Settings:
    return Settings()
