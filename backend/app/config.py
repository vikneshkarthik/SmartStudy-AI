"""Application configuration.

Development reads `backend/.env`. Packaged Windows builds receive the data
location, the bundled frontend and the Gemini key from the Electron shell, so
nothing is ever written inside the read-only installation directory.
"""
from __future__ import annotations

import os
import pathlib
import sys
from functools import lru_cache

from dotenv import load_dotenv

BACKEND_DIR = pathlib.Path(__file__).resolve().parents[1]
PROJECT_DIR = BACKEND_DIR.parent
FROZEN = bool(getattr(sys, "frozen", False))

# backend/.env is a development convenience; it is not shipped in the installer.
load_dotenv(BACKEND_DIR / ".env")


def _default_data_dir() -> pathlib.Path:
    """Writable per-user location used when no explicit directory is supplied."""
    if FROZEN:
        base = os.getenv("LOCALAPPDATA") or os.getenv("XDG_DATA_HOME")
        if base:
            return pathlib.Path(base) / "SmartStudy AI" / "data"
        return pathlib.Path.home() / ".smartstudy-ai" / "data"
    return BACKEND_DIR / "data"


_env_data_dir = os.getenv("SMARTSTUDY_DATA_DIR", "").strip()
DATA_DIR = pathlib.Path(_env_data_dir).expanduser().resolve() if _env_data_dir else _default_data_dir()
UPLOAD_DIR = DATA_DIR / "uploads"
LOG_DIR = DATA_DIR / "logs"

_env_static_dir = os.getenv("SMARTSTUDY_STATIC_DIR", "").strip()
STATIC_DIR = (
    pathlib.Path(_env_static_dir).expanduser().resolve()
    if _env_static_dir
    else PROJECT_DIR / "frontend" / "dist"
)

for _path in (DATA_DIR, UPLOAD_DIR, LOG_DIR):
    _path.mkdir(parents=True, exist_ok=True)


class Settings:
    def __init__(self) -> None:
        self.gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
        self.gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash").strip()
        # Packaged builds have no .env, so the fallback chain has a built-in default.
        self.fallback_models: list[str] = [
            m.strip()
            for m in os.getenv(
                "GEMINI_FALLBACK_MODELS",
                "gemini-3.6-flash,gemini-3.1-flash-lite,gemini-3.5-flash-lite",
            ).split(",")
            if m.strip()
        ]
        self.database_url: str = os.getenv("DATABASE_URL") or f"sqlite:///{(DATA_DIR / 'smartstudy.db').as_posix()}"
        if self.database_url.startswith("sqlite:///./"):
            base = BACKEND_DIR if not FROZEN else DATA_DIR
            self.database_url = "sqlite:///" + (base / self.database_url.split("./", 1)[1]).as_posix()
        self.allowed_origins: list[str] = [
            o.strip()
            for o in os.getenv(
                "ALLOWED_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173",
            ).split(",")
            if o.strip()
        ]
        self.max_upload_mb: int = int(os.getenv("MAX_UPLOAD_MB", "40"))
        # Canva Connect credentials are optional; the export workflow works without them.
        self.canva_client_id: str = os.getenv("CANVA_CLIENT_ID", "").strip()
        self.canva_client_secret: str = os.getenv("CANVA_CLIENT_SECRET", "").strip()
        self.desktop_mode: bool = os.getenv("SMARTSTUDY_DESKTOP", "").strip() == "1"

    @property
    def models(self) -> list[str]:
        chain = [self.gemini_model, *self.fallback_models]
        seen: list[str] = []
        for model in chain:
            if model and model not in seen:
                seen.append(model)
        return seen


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
