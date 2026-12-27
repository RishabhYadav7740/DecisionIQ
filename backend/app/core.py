from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    frontend_url: str = "http://localhost:3000,http://127.0.0.1:3000"
    supabase_url: str = ""
    supabase_public_key: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    embedding_model: str = "gemini-embedding-001"
    demo_enabled: bool = True


settings = Settings()
ROOT = Path(__file__).resolve().parents[2]
MAX_BYTES = 4 * 1024 * 1024
MAX_ROWS = 10_000
