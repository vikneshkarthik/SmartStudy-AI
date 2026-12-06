"""Mind map workspace."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, serializers
from ..database import get_db
from ..schemas import MindMapIn, MindMapPatch
from ..services import ai
from ..services.gemini import GeminiError

router = APIRouter(tags=["mindmaps"])


@router.get("/mindmaps")
def list_mindmaps(subject_id: int | None = None, db: Session = Depends(get_db)):
    query = db.query(models.MindMap)
    if subject_id:
        query = query.filter(models.MindMap.subject_id == subject_id)
    return [serializers.mindmap_out(m, full=False) for m in query.order_by(models.MindMap.updated_at.desc()).all()]


@router.get("/mindmaps/{map_id}")
def get_mindmap(map_id: int, db: Session = Depends(get_db)):
    item = db.get(models.MindMap, map_id)
    if not item:
        raise HTTPException(404, "Mind map not found")
    return serializers.mindmap_out(item)


@router.post("/mindmaps/generate", status_code=201)
async def generate_mindmap(payload: MindMapIn, db: Session = Depends(get_db)):
    topic = db.get(models.Topic, payload.topic_id) if payload.topic_id else None
    if payload.topic_id and not topic:
        raise HTTPException(404, "Topic not found")
    subject = db.get(models.Subject, payload.subject_id) if payload.subject_id else None

    if topic:
        title = payload.title or topic.name
        context = ai.build_context(db, topic)
    elif subject:
        title = payload.title or subject.name
        context = ai.subject_context(db, subject.id, 30000)
    elif payload.prompt:
        title = payload.title or payload.prompt[:80]
        context = f"Build the map from this study prompt: {payload.prompt}"
    else:
        raise HTTPException(422, "Choose a topic, a subject document or provide a prompt.")

    try:
        generated = await ai.generate_mind_map(title, context)
    except GeminiError as exc:
        raise HTTPException(502, str(exc)) from exc

    item = models.MindMap(
        subject_id=topic.subject_id if topic else (subject.id if subject else None),
        topic_id=topic.id if topic else None,
        title=generated["title"][:200] or title,
        payload={"root": generated["root"], "model": generated.get("model", "")},
    )
    db.add(item)
    if topic:
        topic.status = topic.status if topic.status != "NOT_STARTED" else "IN_PROGRESS"
    db.commit()
    db.refresh(item)
    return serializers.mindmap_out(item)


@router.patch("/mindmaps/{map_id}")
def update_mindmap(map_id: int, payload: MindMapPatch, db: Session = Depends(get_db)):
    item = db.get(models.MindMap, map_id)
    if not item:
        raise HTTPException(404, "Mind map not found")
    if payload.title is not None:
        item.title = payload.title[:200]
    if payload.payload is not None:
        item.payload = payload.payload
    db.commit()
    db.refresh(item)
    return serializers.mindmap_out(item)


@router.delete("/mindmaps/{map_id}")
def delete_mindmap(map_id: int, db: Session = Depends(get_db)):
    item = db.get(models.MindMap, map_id)
    if not item:
        raise HTTPException(404, "Mind map not found")
    db.delete(item)
    db.commit()
    return {"ok": True}
