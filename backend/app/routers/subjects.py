"""Subjects, modules and topics."""
from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, serializers
from ..database import get_db
from ..schemas import SubjectIn, SubjectPatch, TopicPatch

router = APIRouter(tags=["subjects"])


def _stats(db: Session, subject_id: int) -> dict[str, int]:
    topics = db.query(models.Topic).filter(models.Topic.subject_id == subject_id).all()
    return {
        "topic_count": len(topics),
        "completed": sum(1 for t in topics if t.status == "COMPLETED"),
        "high": sum(1 for t in topics if t.importance == "HIGH"),
        "materials": db.query(models.Material).filter(models.Material.subject_id == subject_id).count(),
    }


@router.get("/subjects")
def list_subjects(db: Session = Depends(get_db)):
    subjects = db.query(models.Subject).order_by(models.Subject.created_at).all()
    return [serializers.subject_out(s, **_stats(db, s.id)) for s in subjects]


@router.post("/subjects", status_code=201)
def create_subject(payload: SubjectIn, db: Session = Depends(get_db)):
    subject = models.Subject(
        name=payload.name.strip(),
        code=payload.code.strip(),
        color=payload.color,
        description=payload.description.strip(),
        exam_date=payload.exam_date,
    )
    db.add(subject)
    db.commit()
    db.refresh(subject)
    return serializers.subject_out(subject)


@router.get("/subjects/{subject_id}")
def get_subject(subject_id: int, db: Session = Depends(get_db)):
    subject = db.get(models.Subject, subject_id)
    if not subject:
        raise HTTPException(404, "Subject not found")
    modules = db.query(models.Module).filter(models.Module.subject_id == subject_id).order_by(models.Module.order_index, models.Module.id).all()
    topics = db.query(models.Topic).filter(models.Topic.subject_id == subject_id).order_by(models.Topic.order_index, models.Topic.id).all()
    by_module: dict[int | None, list[dict]] = {}
    module_names = {m.id: m.name for m in modules}
    for topic in topics:
        by_module.setdefault(topic.module_id, []).append(serializers.topic_out(topic, module_names.get(topic.module_id or -1)))
    payload = serializers.subject_out(subject, **_stats(db, subject_id))
    payload["modules"] = [
        {
            "id": module.id,
            "name": module.name,
            "summary": module.summary,
            "order_index": module.order_index,
            "topics": by_module.get(module.id, []),
        }
        for module in modules
    ]
    payload["unassigned_topics"] = by_module.get(None, [])
    payload["materials"] = [
        serializers.material_out(m)
        for m in db.query(models.Material).filter(models.Material.subject_id == subject_id).order_by(models.Material.created_at).all()
    ]
    return payload


@router.patch("/subjects/{subject_id}")
def update_subject(subject_id: int, payload: SubjectPatch, db: Session = Depends(get_db)):
    subject = db.get(models.Subject, subject_id)
    if not subject:
        raise HTTPException(404, "Subject not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(subject, field, value)
    db.commit()
    db.refresh(subject)
    return serializers.subject_out(subject, **_stats(db, subject_id))


@router.delete("/subjects/{subject_id}")
def delete_subject(subject_id: int, db: Session = Depends(get_db)):
    subject = db.get(models.Subject, subject_id)
    if not subject:
        raise HTTPException(404, "Subject not found")
    db.delete(subject)
    db.commit()
    return {"ok": True}


@router.get("/topics/{topic_id}")
def get_topic(topic_id: int, db: Session = Depends(get_db)):
    topic = db.get(models.Topic, topic_id)
    if not topic:
        raise HTTPException(404, "Topic not found")
    module = db.get(models.Module, topic.module_id) if topic.module_id else None
    subject = db.get(models.Subject, topic.subject_id)
    names = {m.id: m.name for m in db.query(models.Module).filter(models.Module.subject_id == topic.subject_id).all()}
    data = serializers.topic_out(topic, names.get(topic.module_id or -1))
    data["subject_name"] = subject.name if subject else ""
    data["module_name"] = module.name if module else data.get("module_name")
    data["has_lesson"] = db.query(models.Lesson).filter(models.Lesson.topic_id == topic_id).count() > 0
    data["material_chars"] = sum(
        len(m.extracted_text or "")
        for m in db.query(models.Material).filter(models.Material.subject_id == topic.subject_id, models.Material.is_question_paper.is_(False))
    )
    return data


@router.patch("/topics/{topic_id}")
def update_topic(topic_id: int, payload: TopicPatch, db: Session = Depends(get_db)):
    topic = db.get(models.Topic, topic_id)
    if not topic:
        raise HTTPException(404, "Topic not found")
    changes = payload.model_dump(exclude_unset=True)
    if "status" in changes and changes["status"] == "COMPLETED" and topic.status != "COMPLETED":
        topic.completed_at = datetime.utcnow()
        db.add(models.StudyLog(day=datetime.utcnow().date(), kind="LEARN", minutes=topic.recommended_minutes, label=f"Completed {topic.name}", topic_id=topic.id))
    if "status" in changes and changes["status"] != "COMPLETED":
        topic.completed_at = None
    for field, value in changes.items():
        setattr(topic, field, value)
    db.commit()
    db.refresh(topic)
    names = {m.id: m.name for m in db.query(models.Module).filter(models.Module.subject_id == topic.subject_id).all()}
    return serializers.topic_out(topic, names.get(topic.module_id or -1))


@router.post("/topics/{topic_id}/log-study")
def log_study(topic_id: int, minutes: int = 25, kind: str = "LEARN", db: Session = Depends(get_db)):
    topic = db.get(models.Topic, topic_id)
    if not topic:
        raise HTTPException(404, "Topic not found")
    db.add(models.StudyLog(day=datetime.utcnow().date(), kind=kind, minutes=max(1, min(600, minutes)), label=topic.name, topic_id=topic_id))
    if topic.status == "NOT_STARTED":
        topic.status = "IN_PROGRESS"
    db.commit()
    return {"ok": True}
