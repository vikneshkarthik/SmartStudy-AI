"""Smart Exam: paper generation, timed attempts and evaluation."""
from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, serializers
from ..database import get_db
from ..schemas import ExamRequest, ExamSubmit
from ..services import ai
from ..services.gemini import GeminiError

router = APIRouter(tags=["exams"])


@router.get("/exams")
def list_exams(subject_id: int | None = None, db: Session = Depends(get_db)):
    query = db.query(models.Exam)
    if subject_id:
        query = query.filter(models.Exam.subject_id == subject_id)
    return [serializers.exam_out(e) for e in query.order_by(models.Exam.created_at.desc()).all()]


@router.get("/exams/{exam_id}")
def get_exam(exam_id: int, db: Session = Depends(get_db)):
    exam = db.get(models.Exam, exam_id)
    if not exam:
        raise HTTPException(404, "Exam not found")
    data = serializers.exam_out(exam, full=True)
    if exam.status != "SUBMITTED":
        # Never leak answers before submission.
        paper = {
            **exam.paper,
            "questions": [
                {k: v for k, v in q.items() if k not in {"answer_index", "answer", "model_answer", "marking_scheme"}}
                for q in (exam.paper or {}).get("questions", [])
            ],
        }
        data["paper"] = paper
        data["answers"] = exam.answers or {}
    return data


@router.post("/exams/generate", status_code=201)
async def generate_exam(payload: ExamRequest, db: Session = Depends(get_db)):
    subject = db.get(models.Subject, payload.subject_id) if payload.subject_id else None
    if payload.subject_id and not subject:
        raise HTTPException(404, "Subject not found")

    query = db.query(models.Topic)
    if payload.subject_id:
        query = query.filter(models.Topic.subject_id == payload.subject_id)
    if payload.topic_ids:
        query = query.filter(models.Topic.id.in_(payload.topic_ids))
    if payload.module_ids:
        query = query.filter(models.Topic.module_id.in_(payload.module_ids))
    topics = query.all()
    if not topics:
        raise HTTPException(422, "No topics found for that selection. Analyse a material first.")

    context = ai.subject_context(db, subject.id) if subject else "\n\n".join(
        ai.build_context(db, t, 4000) for t in topics[:4]
    )
    try:
        paper = await ai.generate_exam(
            subject_name=subject.name if subject else "General studies",
            topic_names=[t.name for t in topics],
            difficulty=payload.difficulty,
            total_marks=payload.total_marks,
            duration_minutes=payload.duration_minutes,
            context=context,
        )
    except GeminiError as exc:
        raise HTTPException(502, str(exc)) from exc

    max_marks = sum(q["marks"] for q in paper["questions"])
    exam = models.Exam(
        subject_id=subject.id if subject else None,
        title=paper["title"],
        mode=payload.mode,
        difficulty=payload.difficulty,
        duration_minutes=payload.duration_minutes,
        total_marks=payload.total_marks,
        max_score=max_marks,
        status="READY",
        config={
            "topic_ids": [t.id for t in topics],
            "module_ids": payload.module_ids,
            "topic_names": [t.name for t in topics],
            "instructions": paper["instructions"],
            "model": paper.get("model"),
        },
        paper={"questions": paper["questions"], "instructions": paper["instructions"]},
    )
    db.add(exam)
    db.commit()
    db.refresh(exam)
    data = serializers.exam_out(exam, full=True)
    data["paper"] = {
        **exam.paper,
        "questions": [
            {k: v for k, v in q.items() if k not in {"answer_index", "answer", "model_answer", "marking_scheme"}}
            for q in exam.paper["questions"]
        ],
    }
    return data


@router.patch("/exams/{exam_id}/answers")
def autosave_answers(exam_id: int, payload: ExamSubmit, db: Session = Depends(get_db)):
    exam = db.get(models.Exam, exam_id)
    if not exam:
        raise HTTPException(404, "Exam not found")
    if exam.status == "SUBMITTED":
        raise HTTPException(400, "This exam was already submitted.")
    exam.answers = payload.answers
    exam.time_spent_seconds = payload.time_spent_seconds
    db.commit()
    return {"ok": True, "saved_at": datetime.utcnow().isoformat()}


@router.post("/exams/{exam_id}/submit")
async def submit_exam(exam_id: int, payload: ExamSubmit, db: Session = Depends(get_db)):
    exam = db.get(models.Exam, exam_id)
    if not exam:
        raise HTTPException(404, "Exam not found")
    if exam.status == "SUBMITTED":
        return serializers.exam_out(exam, full=True)

    questions = exam.paper.get("questions", [])
    answers = payload.answers or {}
    results: list[dict] = []
    descriptive: list[dict] = []
    total = 0.0
    topic_stats: dict[str, dict[str, float]] = {}

    for question in questions:
        qid = question["id"]
        raw = answers.get(qid)
        topic_name = question.get("topic") or "General"
        stats = topic_stats.setdefault(topic_name, {"earned": 0.0, "total": 0.0})
        stats["total"] += question["marks"]
        if question["type"] == "mcq":
            try:
                selected = int(raw) if raw is not None and str(raw) != "" else None
            except (TypeError, ValueError):
                selected = None
            correct = selected is not None and selected == question.get("answer_index")
            awarded = float(question["marks"]) if correct else 0.0
            total += awarded
            stats["earned"] += awarded
            results.append(
                {
                    "id": qid,
                    "type": "mcq",
                    "question": question["question"],
                    "topic": topic_name,
                    "marks": question["marks"],
                    "awarded": awarded,
                    "selected": selected,
                    "correct_index": question.get("answer_index"),
                    "options": question.get("options", []),
                    "correct_answer": (question.get("options") or [""])[question.get("answer_index") or 0],
                    "model_answer": question.get("model_answer") or "",
                    "feedback": "Correct." if correct else "Incorrect — review this concept before the exam.",
                    "concepts_hit": [],
                    "concepts_missed": [],
                    "mistakes": "" if correct else "The chosen option contradicts the material.",
                }
            )
        else:
            descriptive.append(
                {
                    "id": qid,
                    "type": question["type"],
                    "question": question["question"],
                    "topic": topic_name,
                    "marks": question["marks"],
                    "text": str(raw or ""),
                    "model_answer": question.get("model_answer") or question.get("answer") or "",
                    "marking_scheme": question.get("marking_scheme", []),
                }
            )

    ai_overall = {"overall": "", "weak_topics": [], "strong_topics": [], "recommended_revision": []}
    if descriptive:
        subject = db.get(models.Subject, exam.subject_id) if exam.subject_id else None
        try:
            evaluated = await ai.evaluate_descriptive(
                questions=descriptive,
                answers={q["id"]: q["text"] for q in descriptive},
                subject_name=subject.name if subject else "General studies",
            )
        except GeminiError as exc:
            raise HTTPException(502, f"Answers were saved but grading failed: {exc}") from exc
        for question in descriptive:
            detail = evaluated["results"].get(question["id"], {})
            awarded = min(float(question["marks"]), max(0.0, detail.get("awarded", 0.0)))
            total += awarded
            stats = topic_stats.setdefault(question["topic"], {"earned": 0.0, "total": 0.0})
            stats["earned"] += awarded
            results.append(
                {
                    "id": question["id"],
                    "type": question["type"],
                    "question": question["question"],
                    "topic": question["topic"],
                    "marks": question["marks"],
                    "awarded": round(awarded, 1),
                    "selected": None,
                    "options": [],
                    "correct_answer": "",
                    "model_answer": question["model_answer"],
                    "marking_scheme": question["marking_scheme"],
                    "feedback": detail.get("feedback", ""),
                    "concepts_hit": detail.get("concepts_hit", []),
                    "concepts_missed": detail.get("concepts_missed", []),
                    "mistakes": detail.get("mistakes", ""),
                }
            )
        ai_overall = evaluated

    max_score = sum(q["marks"] for q in questions)
    percentage = round((total / max_score) * 100, 1) if max_score else 0

    weak_from_topics = [
        name for name, stat in topic_stats.items() if stat["total"] and stat["earned"] / stat["total"] < 0.5
    ]
    strong_from_topics = [
        name for name, stat in topic_stats.items() if stat["total"] and stat["earned"] / stat["total"] >= 0.75
    ]
    result = {
        "score": round(total, 1),
        "max_score": max_score,
        "percentage": percentage,
        "per_question": results,
        "topic_breakdown": [
            {
                "topic": name,
                "earned": round(stat["earned"], 1),
                "total": stat["total"],
                "percentage": round((stat["earned"] / stat["total"]) * 100, 1) if stat["total"] else 0,
            }
            for name, stat in topic_stats.items()
        ],
        "summary": ai_overall.get("overall", ""),
        "weak_topics": list(dict.fromkeys([*ai_overall.get("weak_topics", []), *weak_from_topics]))[:10],
        "strong_topics": list(dict.fromkeys([*ai_overall.get("strong_topics", []), *strong_from_topics]))[:10],
        "recommended_revision": ai_overall.get("recommended_revision", [])[:10],
        "grading_note": "Descriptive answers are graded against concept coverage and the marking scheme. "
        "This is an AI-assisted estimate, not official university marking.",
    }

    exam.status = "SUBMITTED"
    exam.answers = answers
    exam.result = result
    exam.score = result["score"]
    exam.max_score = max_score
    exam.time_spent_seconds = payload.time_spent_seconds
    exam.submitted_at = datetime.utcnow()

    subject_topics = (
        db.query(models.Topic).filter(models.Topic.subject_id == exam.subject_id).all() if exam.subject_id else []
    )
    by_name = {t.name.strip().lower(): t for t in subject_topics}
    for entry in result["topic_breakdown"]:
        topic = by_name.get(str(entry["topic"]).strip().lower())
        if topic:
            topic.mastery = int(round(entry["percentage"]))
            if entry["percentage"] >= 60 and topic.status != "COMPLETED":
                topic.status = "IN_PROGRESS"
    db.add(
        models.StudyLog(
            day=datetime.utcnow().date(),
            kind="EXAM",
            minutes=max(1, payload.time_spent_seconds // 60),
            label=exam.title,
        )
    )
    db.commit()
    db.refresh(exam)
    return serializers.exam_out(exam, full=True)


@router.delete("/exams/{exam_id}")
def delete_exam(exam_id: int, db: Session = Depends(get_db)):
    exam = db.get(models.Exam, exam_id)
    if not exam:
        raise HTTPException(404, "Exam not found")
    db.delete(exam)
    db.commit()
    return {"ok": True}
