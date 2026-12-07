"""Contextual AI assistant."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db
from ..schemas import ChatIn
from ..services import ai
from ..services.gemini import GeminiError

router = APIRouter(tags=["chat"])


@router.get("/chat/history")
def history(subject_id: int | None = None, topic_id: int | None = None, limit: int = 40, db: Session = Depends(get_db)):
    query = db.query(models.ChatMessage)
    if subject_id:
        query = query.filter(models.ChatMessage.subject_id == subject_id)
    if topic_id:
        query = query.filter(models.ChatMessage.topic_id == topic_id)
    messages = query.order_by(models.ChatMessage.id.desc()).limit(limit).all()
    return [
        {"id": m.id, "role": m.role, "content": m.content, "created_at": m.created_at.isoformat()}
        for m in reversed(messages)
    ]


@router.post("/chat")
async def send_message(payload: ChatIn, db: Session = Depends(get_db)):
    topic = db.get(models.Topic, payload.topic_id) if payload.topic_id else None
    subject = db.get(models.Subject, payload.subject_id) if payload.subject_id else None
    if payload.topic_id and not topic:
        raise HTTPException(404, "Topic not found")

    if topic:
        context = ai.build_context(db, topic, 12000)
        subject = subject or (db.get(models.Subject, topic.subject_id) if topic.subject_id else None)
    elif subject:
        context = ai.subject_context(db, subject.id, 12000)
    else:
        context = ""

    prior = (
        db.query(models.ChatMessage)
        .filter(models.ChatMessage.subject_id == (subject.id if subject else None))
        .order_by(models.ChatMessage.id.desc())
        .limit(8)
        .all()
    )
    transcript = [{"role": m.role, "content": m.content} for m in reversed(prior)]

    try:
        reply = await ai.chat_reply(
            payload.message,
            subject.name if subject else None,
            topic.name if topic else None,
            context,
            transcript,
        )
    except GeminiError as exc:
        raise HTTPException(502, str(exc)) from exc

    db.add(models.ChatMessage(subject_id=subject.id if subject else None, topic_id=topic.id if topic else None, role="user", content=payload.message))
    db.add(models.ChatMessage(subject_id=subject.id if subject else None, topic_id=topic.id if topic else None, role="assistant", content=reply))
    db.commit()
    return {"reply": reply, "subject": subject.name if subject else None, "topic": topic.name if topic else None}


@router.delete("/chat/history")
def clear_history(db: Session = Depends(get_db)):
    db.query(models.ChatMessage).delete()
    db.commit()
    return {"ok": True}
