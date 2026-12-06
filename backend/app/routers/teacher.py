"""AI Teacher, exam answers, interactive lab guidance and research."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db
from ..schemas import AnswersRequest, AskRequest
from ..services import ai
from ..services.gemini import GeminiError, gemini
from ..services.simulation import describe, heuristic_choice, normalize_choice

router = APIRouter(tags=["teacher"])


def _topic(db: Session, topic_id: int) -> models.Topic:
    topic = db.get(models.Topic, topic_id)
    if not topic:
        raise HTTPException(404, "Topic not found")
    return topic


@router.get("/topics/{topic_id}/lesson")
def get_lesson(topic_id: int, db: Session = Depends(get_db)):
    _topic(db, topic_id)
    lesson = db.query(models.Lesson).filter(models.Lesson.topic_id == topic_id).one_or_none()
    if not lesson:
        return {"lesson": None}
    return {"lesson": lesson.payload, "model": lesson.model, "created_at": lesson.created_at.isoformat()}


@router.post("/topics/{topic_id}/lesson")
async def create_lesson(topic_id: int, refresh: bool = False, db: Session = Depends(get_db)):
    topic = _topic(db, topic_id)
    lesson = db.query(models.Lesson).filter(models.Lesson.topic_id == topic_id).one_or_none()
    if lesson and not refresh:
        return {"lesson": lesson.payload, "model": lesson.model, "cached": True}
    context = ai.build_context(db, topic)
    try:
        payload = await ai.generate_lesson(topic, context)
    except GeminiError as exc:
        raise HTTPException(502, str(exc)) from exc

    if lesson:
        lesson.payload = payload
        lesson.model = payload.get("model", "")
    else:
        lesson = models.Lesson(topic_id=topic_id, payload=payload, model=payload.get("model", ""))
        db.add(lesson)
    topic.simulation = {
        "id": payload["simulation"]["id"],
        **describe(payload["simulation"]["id"]),
        "why": payload["simulation"].get("why", ""),
    }
    if topic.status == "NOT_STARTED":
        topic.status = "IN_PROGRESS"
    db.commit()
    return {"lesson": payload, "model": payload.get("model", ""), "cached": False}


@router.post("/topics/{topic_id}/answers")
async def exam_answers(topic_id: int, payload: AnswersRequest, db: Session = Depends(get_db)):
    topic = _topic(db, topic_id)
    context = ai.build_context(db, topic)
    try:
        result = await ai.generate_exam_answers(topic, context, payload.marks or [2, 5, 10, 16])
    except GeminiError as exc:
        raise HTTPException(502, str(exc)) from exc
    result["topic"] = topic.name
    return result


@router.post("/topics/{topic_id}/ask")
async def ask(topic_id: int, payload: AskRequest, db: Session = Depends(get_db)):
    topic = _topic(db, topic_id)
    context = ai.build_context(db, topic)
    try:
        answer = await ai.answer_question(topic, payload.question, context, payload.history)
    except GeminiError as exc:
        raise HTTPException(502, str(exc)) from exc
    return {"answer": answer, "topic": topic.name}


@router.get("/topics/{topic_id}/lab")
def get_lab(topic_id: int, db: Session = Depends(get_db)):
    topic = _topic(db, topic_id)
    lesson = db.query(models.Lesson).filter(models.Lesson.topic_id == topic_id).one_or_none()
    lesson_sim = (lesson.payload.get("simulation") if lesson else None) or {}
    sim_id = normalize_choice(lesson_sim.get("id")) or normalize_choice((topic.simulation or {}).get("id")) or heuristic_choice(topic.name, topic.keywords or [])
    meta = describe(sim_id)
    return {
        "topic": topic.name,
        "topic_id": topic.id,
        "subject_id": topic.subject_id,
        "simulation": meta,
        "why": lesson_sim.get("why") or (topic.simulation or {}).get("why", ""),
        "has_lesson": lesson is not None,
        "recommended_minutes": topic.recommended_minutes,
    }


@router.post("/topics/{topic_id}/explain-simulation")
async def explain_simulation(topic_id: int, payload: dict, db: Session = Depends(get_db)):
    topic = _topic(db, topic_id)
    title = str(payload.get("title", "simulation"))
    details = str(payload.get("details", ""))[:4000]
    try:
        explanation = await ai.explain_simulation_run(title, topic.name, details)
    except GeminiError as exc:
        raise HTTPException(502, str(exc)) from exc
    return {"explanation": explanation}


@router.post("/topics/{topic_id}/research")
async def research_topic(topic_id: int, db: Session = Depends(get_db)):
    topic = _topic(db, topic_id)
    subject = db.get(models.Subject, topic.subject_id)
    try:
        result = await gemini.research(f"{subject.name if subject else ''}: {topic.name}")
    except GeminiError as exc:
        # Grounded search may be unavailable (quota/tier). No sources are invented.
        return {
            "summary": "",
            "sources": topic.source_references or [],
            "grounded": False,
            "warning": f"Web research is unavailable right now: {exc}",
        }
    topic.source_references = result["sources"]
    db.commit()
    return result


@router.post("/topics/{topic_id}/simulation-choice")
def set_simulation(topic_id: int, simulation_id: str, db: Session = Depends(get_db)):
    topic = _topic(db, topic_id)
    sim_id = normalize_choice(simulation_id)
    if not sim_id:
        raise HTTPException(400, "Unknown simulation")
    topic.simulation = {**describe(sim_id), "why": "Chosen by the student."}
    db.commit()
    return topic.simulation
