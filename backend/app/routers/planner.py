"""Study planner."""
from __future__ import annotations

from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, serializers
from ..database import get_db
from ..schemas import PlanRequest, SessionPatch
from ..services.planner import build_sessions

router = APIRouter(tags=["planner"])


def _topic_names(db: Session, subject_id: int | None) -> dict[int, str]:
    query = db.query(models.Topic)
    if subject_id:
        query = query.filter(models.Topic.subject_id == subject_id)
    return {t.id: t.name for t in query.all()}


def _current_plan(db: Session) -> models.StudyPlan | None:
    return (
        db.query(models.StudyPlan)
        .filter(models.StudyPlan.is_active.is_(True))
        .order_by(models.StudyPlan.created_at.desc())
        .first()
    )


@router.get("/plans/current")
def get_current_plan(db: Session = Depends(get_db)):
    plan = _current_plan(db)
    if not plan:
        return {"plan": None}
    sessions = (
        db.query(models.StudySession)
        .filter(models.StudySession.plan_id == plan.id)
        .order_by(models.StudySession.date, models.StudySession.order_index)
        .all()
    )
    notes = []
    today = date.today()
    today_sessions = [s for s in sessions if s.date == today]
    if today_sessions:
        notes.append(f"Today: {len(today_sessions)} session(s), {sum(s.minutes for s in today_sessions)} minutes.")
    return {"plan": serializers.plan_out(plan, sessions, _topic_names(db, plan.subject_id), notes)}


@router.post("/plans/generate", status_code=201)
def generate_plan(payload: PlanRequest, db: Session = Depends(get_db)):
    if payload.exam_date < date.today():
        raise HTTPException(400, "The exam date is in the past.")

    topic_query = db.query(models.Topic)
    if payload.subject_id:
        if not db.get(models.Subject, payload.subject_id):
            raise HTTPException(404, "Subject not found")
        topic_query = topic_query.filter(models.Topic.subject_id == payload.subject_id)
    topics = topic_query.all()
    if payload.focus_topics:
        focus = set(payload.focus_topics)
        topics = [t for t in topics if t.id in focus] or topics
    if not topics:
        raise HTTPException(422, "Analyse a material first — there are no topics to schedule.")

    start = payload.start_date or date.today()
    sessions, notes = build_sessions(
        topics=topics,
        exam_date=payload.exam_date,
        daily_hours=payload.daily_hours,
        start_date=start,
    )

    for plan in db.query(models.StudyPlan).filter(models.StudyPlan.is_active.is_(True)).all():
        plan.is_active = False

    subject = db.get(models.Subject, payload.subject_id) if payload.subject_id else None
    plan = models.StudyPlan(
        subject_id=payload.subject_id,
        name=f"{subject.name if subject else 'All subjects'} plan",
        exam_date=payload.exam_date,
        start_date=start,
        daily_hours=payload.daily_hours,
        is_active=True,
    )
    db.add(plan)
    db.flush()
    for index, item in enumerate(sessions):
        db.add(
            models.StudySession(
                plan_id=plan.id,
                topic_id=item["topic_id"],
                title=item["title"],
                date=item["date"],
                kind=item["kind"],
                minutes=item["minutes"],
                detail=item["detail"],
                order_index=index,
            )
        )
    if subject and payload.exam_date:
        subject.exam_date = payload.exam_date
    db.commit()
    db.refresh(plan)
    stored = db.query(models.StudySession).filter(models.StudySession.plan_id == plan.id).order_by(models.StudySession.date, models.StudySession.order_index).all()
    return {"plan": serializers.plan_out(plan, stored, _topic_names(db, plan.subject_id), notes)}


@router.patch("/plans/sessions/{session_id}")
def update_session(session_id: int, payload: SessionPatch, db: Session = Depends(get_db)):
    session = db.get(models.StudySession, session_id)
    if not session:
        raise HTTPException(404, "Session not found")
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(session, field, value)
    db.commit()
    db.refresh(session)
    return serializers.session_out(session)


@router.post("/plans/sessions/{session_id}/complete")
def complete_session(session_id: int, db: Session = Depends(get_db)):
    session = db.get(models.StudySession, session_id)
    if not session:
        raise HTTPException(404, "Session not found")
    session.status = "DONE"
    if session.topic_id:
        topic = db.get(models.Topic, session.topic_id)
        if topic and topic.status == "NOT_STARTED":
            topic.status = "IN_PROGRESS"
    db.add(
        models.StudyLog(
            day=datetime.utcnow().date(),
            kind=session.kind,
            minutes=session.minutes,
            label=session.title,
            topic_id=session.topic_id,
        )
    )
    db.commit()
    return {"ok": True, "session": serializers.session_out(session)}


@router.delete("/plans/{plan_id}")
def delete_plan(plan_id: int, db: Session = Depends(get_db)):
    plan = db.get(models.StudyPlan, plan_id)
    if not plan:
        raise HTTPException(404, "Plan not found")
    db.delete(plan)
    db.commit()
    return {"ok": True}
