"""Personal notes workspace."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from .. import models, serializers
from ..database import get_db
from ..schemas import NoteIn, NotePatch

router = APIRouter(tags=["notes"])


@router.get("/notes")
def list_notes(
    q: str | None = None,
    subject_id: int | None = None,
    topic_id: int | None = None,
    db: Session = Depends(get_db),
):
    query = db.query(models.Note)
    if subject_id:
        query = query.filter(models.Note.subject_id == subject_id)
    if topic_id:
        query = query.filter(models.Note.topic_id == topic_id)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(or_(models.Note.title.ilike(like), models.Note.content.ilike(like)))
    notes = query.order_by(models.Note.pinned.desc(), models.Note.updated_at.desc()).all()
    return [serializers.note_out(n) for n in notes]


@router.post("/notes", status_code=201)
def create_note(payload: NoteIn, db: Session = Depends(get_db)):
    note = models.Note(
        title=payload.title.strip() or "Untitled note",
        content=payload.content,
        subject_id=payload.subject_id,
        topic_id=payload.topic_id,
        tags=payload.tags,
        pinned=payload.pinned,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return serializers.note_out(note)


@router.get("/notes/{note_id}")
def get_note(note_id: int, db: Session = Depends(get_db)):
    note = db.get(models.Note, note_id)
    if not note:
        raise HTTPException(404, "Note not found")
    return serializers.note_out(note)


@router.patch("/notes/{note_id}")
def update_note(note_id: int, payload: NotePatch, db: Session = Depends(get_db)):
    note = db.get(models.Note, note_id)
    if not note:
        raise HTTPException(404, "Note not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(note, field, value)
    db.commit()
    db.refresh(note)
    return serializers.note_out(note)


@router.delete("/notes/{note_id}")
def delete_note(note_id: int, db: Session = Depends(get_db)):
    note = db.get(models.Note, note_id)
    if not note:
        raise HTTPException(404, "Note not found")
    db.delete(note)
    db.commit()
    return {"ok": True}


@router.post("/notes/from-topic/{topic_id}", status_code=201)
def note_from_topic(topic_id: int, db: Session = Depends(get_db), include_lesson: bool = Query(True)):
    topic = db.get(models.Topic, topic_id)
    if not topic:
        raise HTTPException(404, "Topic not found")
    lines = [f"# {topic.name}", "", topic.summary or "", ""]
    if include_lesson:
        lesson = db.query(models.Lesson).filter(models.Lesson.topic_id == topic_id).one_or_none()
        if lesson and lesson.payload:
            payload = lesson.payload
            if payload.get("introduction"):
                lines += ["## Introduction", payload["introduction"], ""]
            if payload.get("steps"):
                lines.append("## Steps")
                for index, step in enumerate(payload["steps"], start=1):
                    lines.append(f"{index}. **{step.get('title', '')}** — {step.get('detail', '')}")
                lines.append("")
            if payload.get("key_points"):
                lines += ["## Key points", *[f"- {p}" for p in payload["key_points"]], ""]
    note = models.Note(
        title=f"{topic.name} — lesson notes",
        content="\n".join(lines).strip(),
        subject_id=topic.subject_id,
        topic_id=topic.id,
        tags=["ai-teacher"],
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return serializers.note_out(note)
