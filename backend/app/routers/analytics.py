"""Dashboard and progress analytics."""
from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db

router = APIRouter(tags=["analytics"])


def _subject_breakdown(db: Session) -> list[dict]:
    out = []
    for subject in db.query(models.Subject).order_by(models.Subject.created_at).all():
        topics = db.query(models.Topic).filter(models.Topic.subject_id == subject.id).all()
        completed = sum(1 for t in topics if t.status == "COMPLETED")
        in_progress = sum(1 for t in topics if t.status == "IN_PROGRESS")
        high = sum(1 for t in topics if t.importance == "HIGH")
        mastery_values = [t.mastery for t in topics if t.mastery]
        out.append(
            {
                "id": subject.id,
                "name": subject.name,
                "color": subject.color,
                "exam_date": subject.exam_date.isoformat() if subject.exam_date else None,
                "topic_count": len(topics),
                "completed": completed,
                "in_progress": in_progress,
                "high_priority": high,
                "progress": round((completed / len(topics)) * 100) if topics else 0,
                "mastery": round(sum(mastery_values) / len(mastery_values)) if mastery_values else 0,
                "materials": db.query(models.Material).filter(models.Material.subject_id == subject.id).count(),
            }
        )
    return out


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db)):
    today = date.today()
    topics = db.query(models.Topic).all()
    materials = db.query(models.Material).all()
    subjects = db.query(models.Subject).all()
    completed = [t for t in topics if t.status == "COMPLETED"]
    high = [t for t in topics if t.importance == "HIGH"]
    exams = db.query(models.Exam).filter(models.Exam.status == "SUBMITTED").order_by(models.Exam.submitted_at.desc()).all()

    plan = (
        db.query(models.StudyPlan)
        .filter(models.StudyPlan.is_active.is_(True))
        .order_by(models.StudyPlan.created_at.desc())
        .first()
    )
    today_sessions: list[dict] = []
    if plan:
        names = {t.id: t.name for t in topics}
        for session in (
            db.query(models.StudySession)
            .filter(models.StudySession.plan_id == plan.id, models.StudySession.date == today)
            .order_by(models.StudySession.order_index)
            .all()
        ):
            today_sessions.append(
                {
                    "id": session.id,
                    "title": session.title,
                    "kind": session.kind,
                    "minutes": session.minutes,
                    "status": session.status,
                    "topic_id": session.topic_id,
                    "topic_name": names.get(session.topic_id or -1),
                    "detail": session.detail,
                }
            )

    continue_learning = [
        {
            "id": t.id,
            "name": t.name,
            "subject_id": t.subject_id,
            "subject_name": next((s.name for s in subjects if s.id == t.subject_id), ""),
            "importance": t.importance,
            "status": t.status,
            "progress": t.mastery,
        }
        for t in topics
        if t.status != "COMPLETED"
    ]
    continue_learning.sort(key=lambda t: (0 if t["status"] == "IN_PROGRESS" else 1, 0 if t["importance"] == "HIGH" else 1))

    week = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        minutes = sum(log.minutes for log in db.query(models.StudyLog).filter(models.StudyLog.day == day).all())
        week.append({"date": day.isoformat(), "label": day.strftime("%a"), "minutes": minutes})

    study_minutes = sum(log.minutes for log in db.query(models.StudyLog).all())
    upcoming = sorted(
        [s for s in subjects if s.exam_date and s.exam_date >= today],
        key=lambda s: s.exam_date,
    )
    return {
        "student": {"name": "Student"},
        "totals": {
            "materials": len(materials),
            "subjects": len(subjects),
            "topics": len(topics),
            "high_priority": len(high),
            "completed": len(completed),
            "in_progress": sum(1 for t in topics if t.status == "IN_PROGRESS"),
            "progress": round((len(completed) / len(topics)) * 100) if topics else 0,
            "study_minutes": study_minutes,
            "exams_taken": len(exams),
            "average_score": round(sum(e.score for e in exams) / len(exams), 1) if exams else 0,
        },
        "upcoming_exams": [
            {
                "subject_id": s.id,
                "subject": s.name,
                "date": s.exam_date.isoformat(),
                "days_left": (s.exam_date - today).days,
                "color": s.color,
            }
            for s in upcoming
        ],
        "today_sessions": today_sessions,
        "plan_id": plan.id if plan else None,
        "continue_learning": continue_learning[:6],
        "weekly_study": week,
        "recent_materials": [
            {
                "id": m.id,
                "name": m.original_name,
                "kind": m.kind,
                "subject_id": m.subject_id,
                "pages": m.pages,
                "created_at": m.created_at.isoformat(),
                "char_count": m.char_count,
            }
            for m in sorted(materials, key=lambda m: m.created_at, reverse=True)[:5]
        ],
        "recent_exams": [
            {
                "id": e.id,
                "title": e.title,
                "score": e.score,
                "max_score": e.max_score,
                "percentage": round((e.score / e.max_score) * 100, 1) if e.max_score else 0,
                "submitted_at": e.submitted_at.isoformat() if e.submitted_at else None,
            }
            for e in exams[:5]
        ],
        "subjects": _subject_breakdown(db),
    }


@router.get("/analytics/overview")
def analytics(db: Session = Depends(get_db)):
    today = date.today()
    subjects = _subject_breakdown(db)
    topics = db.query(models.Topic).all()
    exams = db.query(models.Exam).filter(models.Exam.status == "SUBMITTED").order_by(models.Exam.submitted_at).all()
    logs = db.query(models.StudyLog).all()

    priority_counts = {level: sum(1 for t in topics if t.importance == level) for level in ("HIGH", "MEDIUM", "LOW")}
    status_counts = {
        status: sum(1 for t in topics if t.status == status)
        for status in ("NOT_STARTED", "IN_PROGRESS", "COMPLETED")
    }

    weekly = []
    for offset in range(29, -1, -1):
        day = today - timedelta(days=offset)
        minutes = sum(log.minutes for log in logs if log.day == day)
        weekly.append({"date": day.isoformat(), "label": day.strftime("%d %b"), "minutes": minutes})

    kind_totals: dict[str, int] = {}
    for log in logs:
        kind_totals[log.kind] = kind_totals.get(log.kind, 0) + log.minutes

    weak: list[dict] = []
    strong: list[dict] = []
    for exam in exams:
        result = exam.result or {}
        for name in result.get("weak_topics", [])[:6]:
            weak.append({"topic": name, "exam": exam.title, "percentage": result.get("percentage", 0)})
        for name in result.get("strong_topics", [])[:6]:
            strong.append({"topic": name, "exam": exam.title, "percentage": result.get("percentage", 0)})

    low_mastery = sorted(
        [t for t in topics if t.mastery and t.mastery < 55],
        key=lambda t: t.mastery,
    )[:8]

    return {
        "subjects": subjects,
        "priority_counts": priority_counts,
        "status_counts": status_counts,
        "weekly_study": weekly,
        "study_by_kind": [{"kind": k, "minutes": v} for k, v in sorted(kind_totals.items(), key=lambda x: -x[1])],
        "exam_trend": [
            {
                "id": e.id,
                "title": e.title,
                "subject_id": e.subject_id,
                "percentage": round((e.score / e.max_score) * 100, 1) if e.max_score else 0,
                "score": e.score,
                "max_score": e.max_score,
                "date": (e.submitted_at or e.created_at).date().isoformat(),
            }
            for e in exams
        ],
        "weak_topics": weak[:12],
        "strong_topics": strong[:12],
        "low_mastery_topics": [
            {"id": t.id, "name": t.name, "subject_id": t.subject_id, "mastery": t.mastery, "importance": t.importance}
            for t in low_mastery
        ],
        "totals": {
            "study_minutes": sum(log.minutes for log in logs),
            "topics": len(topics),
            "completed": sum(1 for t in topics if t.status == "COMPLETED"),
            "exams": len(exams),
            "average_score": round(sum((e.score / e.max_score) * 100 for e in exams if e.max_score) / len(exams), 1) if exams else 0,
        },
    }
