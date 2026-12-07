"""SmartStudy AI — FastAPI application."""
from __future__ import annotations

import pathlib
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import STATIC_DIR, get_settings
from .database import init_db
from .routers import analytics, chat, exams, materials, mindmaps, notes, planner, subjects, system, teacher

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="SmartStudy AI",
    description="Learn Smarter. Understand Deeper. Score Higher.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

for module in (system, subjects, materials, teacher, notes, planner, exams, mindmaps, analytics, chat):
    app.include_router(module.router, prefix="/api")


@app.exception_handler(ValueError)
async def value_error_handler(_request, exc: ValueError):
    return JSONResponse(status_code=400, content={"detail": str(exc)})


DIST = STATIC_DIR
if DIST.exists():
    assets = DIST / "assets"
    if assets.exists():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa(full_path: str):
        candidate = (DIST / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(DIST.resolve())):
            return FileResponse(candidate)
        return FileResponse(DIST / "index.html")
else:  # pragma: no cover - development only
    @app.get("/", include_in_schema=False)
    async def root():
        return {
            "service": "SmartStudy AI API",
            "docs": "/docs",
            "frontend": "Run `npm run dev` in frontend/ and open http://localhost:5173",
        }
