"""System: health, settings, data export/deletion and Canva workspace."""
from __future__ import annotations

import json
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session

from .. import models, serializers
from ..config import UPLOAD_DIR, get_settings
from ..database import get_db
from ..schemas import CanvaRequest, SettingsIn
from ..services import ai
from ..services.gemini import GeminiError, gemini

router = APIRouter(tags=["system"])
settings = get_settings()


@router.get("/health")
async def health(db: Session = Depends(get_db)):
    return {
        "status": "ok",
        "service": "SmartStudy AI",
        "version": "1.0.0",
        "gemini": {
            "configured": gemini.configured,
            "model": gemini.models[0] if gemini.models else "",
            "fallbacks": gemini.models[1:],
        },
        "subjects": db.query(models.Subject).count(),
        "materials": db.query(models.Material).count(),
        "database": "connected",
    }


@router.post("/gemini/test")
async def gemini_test():
    return await gemini.health()


@router.get("/settings")
def get_settings_route(db: Session = Depends(get_db)):
    stored = {s.key: s.value for s in db.query(models.Setting).all()}
    return {
        "theme": stored.get("theme", {}).get("value", "dark"),
        "student_name": stored.get("student_name", {}).get("value", "Student"),
        "study_goal_minutes": stored.get("study_goal_minutes", {}).get("value", 180),
        "gemini": {
            "configured": gemini.configured,
            "model": gemini.models[0] if gemini.models else "",
            "fallbacks": gemini.models[1:],
        },
        "canva": {
            "configured": bool(settings.canva_client_id and settings.canva_client_secret),
            "export_formats": ["PDF", "PNG", "SVG"],
        },
    }


@router.put("/settings")
def update_settings(payload: SettingsIn, db: Session = Depends(get_db)):
    for field, value in payload.model_dump(exclude_unset=True).items():
        if value is None:
            continue
        setting = db.get(models.Setting, field)
        if setting:
            setting.value = {"value": value}
        else:
            db.add(models.Setting(key=field, value={"value": value}))
    db.commit()
    return get_settings_route(db)


@router.get("/export")
def export_data(db: Session = Depends(get_db)):
    payload = {
        "exported_at": date.today().isoformat(),
        "app": "SmartStudy AI",
        "subjects": [serializers.subject_out(s) for s in db.query(models.Subject).all()],
        "materials": [serializers.material_out(m, include_text=True) for m in db.query(models.Material).all()],
        "topics": [serializers.topic_out(t) for t in db.query(models.Topic).all()],
        "notes": [serializers.note_out(n) for n in db.query(models.Note).all()],
        "mindmaps": [serializers.mindmap_out(m) for m in db.query(models.MindMap).all()],
        "exams": [serializers.exam_out(e, full=True) for e in db.query(models.Exam).all()],
        "plans": [
            serializers.plan_out(p, db.query(models.StudySession).filter(models.StudySession.plan_id == p.id).all(), {})
            for p in db.query(models.StudyPlan).all()
        ],
        "chat": [
            {"role": m.role, "content": m.content, "created_at": m.created_at.isoformat()}
            for m in db.query(models.ChatMessage).order_by(models.ChatMessage.id).all()
        ],
        "study_logs": [
            {"day": l.day.isoformat(), "kind": l.kind, "minutes": l.minutes, "label": l.label}
            for l in db.query(models.StudyLog).all()
        ],
    }
    return Response(
        content=json.dumps(payload, indent=2, ensure_ascii=False),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="smartstudy-export.json"'},
    )


@router.delete("/data")
def delete_all_data(confirm: str = "", db: Session = Depends(get_db)):
    if confirm != "DELETE":
        raise HTTPException(400, 'Send confirm=DELETE to wipe all study data.')
    for model in (
        models.ChatMessage,
        models.StudySession,
        models.StudyPlan,
        models.Exam,
        models.MindMap,
        models.Lesson,
        models.Note,
        models.Topic,
        models.Module,
        models.Material,
        models.Subject,
        models.StudyLog,
        models.Setting,
    ):
        db.query(model).delete()
    db.commit()
    for path in UPLOAD_DIR.glob("*"):
        if path.is_file():
            path.unlink(missing_ok=True)
    return {"ok": True}


# --------------------------------------------------------------------------- Canva
@router.get("/canva/status")
def canva_status():
    configured = bool(settings.canva_client_id and settings.canva_client_secret)
    return {
        "configured": configured,
        "export_formats": ["PDF", "PNG", "SVG"],
        "canva_url": "https://www.canva.com/create/",
        "message": (
            "Direct Canva editing is connected."
            if configured
            else "Canva Connect credentials are not configured. Export your design as PNG, PDF or SVG and "
            "import it into Canva — that workflow works fully offline."
        ),
    }


@router.post("/canva/design")
async def canva_design(payload: CanvaRequest, db: Session = Depends(get_db)):
    topic = db.get(models.Topic, payload.topic_id) if payload.topic_id else None
    if payload.topic_id and not topic:
        raise HTTPException(404, "Topic not found")
    subject = db.get(models.Subject, payload.subject_id) if payload.subject_id else None
    if topic:
        context = ai.build_context(db, topic, 20000)
        name = topic.name
    elif subject:
        context = ai.subject_context(db, subject.id, 20000)
        name = payload.topic_name or subject.name
    elif payload.topic_name:
        context = ""
        name = payload.topic_name
    else:
        raise HTTPException(422, "Choose a topic or subject to design from.")

    try:
        spec = await ai.generate_visual_spec(payload.kind, name, context)
    except GeminiError as exc:
        raise HTTPException(502, str(exc)) from exc
    spec["topic"] = name
    spec["subject"] = subject.name if subject else None
    return spec
