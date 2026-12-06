"""Consistent JSON shapes for the API."""
from __future__ import annotations

from typing import Any

from . import models


def _iso(value) -> str | None:
    return value.isoformat() if value else None


def topic_out(topic: models.Topic, module_name: str | None = None) -> dict[str, Any]:
    return {
        "id": topic.id,
        "subject_id": topic.subject_id,
        "module_id": topic.module_id,
        "module_name": module_name,
        "name": topic.name,
        "summary": topic.summary,
        "importance": topic.importance,
        "importance_reason": topic.importance_reason,
        "recommended_minutes": topic.recommended_minutes,
        "difficulty": topic.difficulty,
        "status": topic.status,
        "mastery": topic.mastery,
        "keywords": topic.keywords or [],
        "learning_objectives": topic.learning_objectives or [],
        "pyq_references": topic.pyq_references or [],
        "source_references": topic.source_references or [],
        "simulation": topic.simulation or {},
        "order_index": topic.order_index,
        "created_at": _iso(topic.created_at),
        "updated_at": _iso(topic.updated_at),
        "completed_at": _iso(topic.completed_at),
    }


def subject_out(subject: models.Subject, *, topic_count: int = 0, completed: int = 0, high: int = 0, materials: int = 0) -> dict[str, Any]:
    progress = round((completed / topic_count) * 100) if topic_count else 0
    return {
        "id": subject.id,
        "name": subject.name,
        "code": subject.code,
        "color": subject.color,
        "description": subject.description,
        "exam_date": subject.exam_date.isoformat() if subject.exam_date else None,
        "created_at": _iso(subject.created_at),
        "topic_count": topic_count,
        "completed_topics": completed,
        "high_priority": high,
        "material_count": materials,
        "progress": progress,
    }


def material_out(material: models.Material, include_text: bool = False) -> dict[str, Any]:
    data = {
        "id": material.id,
        "subject_id": material.subject_id,
        "original_name": material.original_name,
        "kind": material.kind,
        "size_bytes": material.size_bytes,
        "pages": material.pages,
        "char_count": material.char_count,
        "status": material.status,
        "is_question_paper": material.is_question_paper,
        "summary": material.summary,
        "warning": material.warning,
        "created_at": _iso(material.created_at),
    }
    if include_text:
        data["preview"] = (material.extracted_text or "")[:1500]
    return data


def session_out(session: models.StudySession, topic_name: str | None = None) -> dict[str, Any]:
    return {
        "id": session.id,
        "plan_id": session.plan_id,
        "topic_id": session.topic_id,
        "topic_name": topic_name,
        "title": session.title,
        "date": session.date.isoformat(),
        "kind": session.kind,
        "minutes": session.minutes,
        "status": session.status,
        "order_index": session.order_index,
        "detail": session.detail,
    }


def plan_out(plan: models.StudyPlan, sessions: list[models.StudySession], topic_names: dict[int, str], notes: list[str] | None = None) -> dict[str, Any]:
    return {
        "id": plan.id,
        "subject_id": plan.subject_id,
        "name": plan.name,
        "exam_date": plan.exam_date.isoformat() if plan.exam_date else None,
        "start_date": plan.start_date.isoformat() if plan.start_date else None,
        "daily_hours": plan.daily_hours,
        "is_active": plan.is_active,
        "created_at": _iso(plan.created_at),
        "notes": notes or [],
        "sessions": [session_out(s, topic_names.get(s.topic_id or -1)) for s in sessions],
    }


def note_out(note: models.Note) -> dict[str, Any]:
    return {
        "id": note.id,
        "subject_id": note.subject_id,
        "topic_id": note.topic_id,
        "title": note.title,
        "content": note.content,
        "tags": note.tags or [],
        "pinned": note.pinned,
        "created_at": _iso(note.created_at),
        "updated_at": _iso(note.updated_at),
    }


def mindmap_out(item: models.MindMap, *, full: bool = True) -> dict[str, Any]:
    data = {
        "id": item.id,
        "subject_id": item.subject_id,
        "topic_id": item.topic_id,
        "title": item.title,
        "created_at": _iso(item.created_at),
        "updated_at": _iso(item.updated_at),
    }
    if full:
        data["payload"] = item.payload or {}
    else:
        root = (item.payload or {}).get("root") or {}
        data["root_name"] = root.get("name", item.title)
        data["branch_count"] = len(root.get("children") or [])
    return data


def exam_out(exam: models.Exam, *, full: bool = False) -> dict[str, Any]:
    data = {
        "id": exam.id,
        "subject_id": exam.subject_id,
        "title": exam.title,
        "mode": exam.mode,
        "difficulty": exam.difficulty,
        "duration_minutes": exam.duration_minutes,
        "total_marks": exam.total_marks,
        "status": exam.status,
        "score": exam.score,
        "max_score": exam.max_score,
        "created_at": _iso(exam.created_at),
        "submitted_at": _iso(exam.submitted_at),
        "question_count": len((exam.paper or {}).get("questions", [])),
        "percentage": round((exam.score / exam.max_score) * 100, 1) if exam.max_score else 0,
    }
    if full:
        data["paper"] = exam.paper or {}
        data["answers"] = exam.answers or {}
        data["result"] = exam.result or {}
        data["config"] = exam.config or {}
        data["time_spent_seconds"] = exam.time_spent_seconds
    return data
