"""Material upload, extraction and curriculum analysis."""
from __future__ import annotations

import asyncio
import pathlib
import re
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from .. import models, serializers
from ..config import UPLOAD_DIR, get_settings
from ..database import get_db
from ..schemas import AnalyzeRequest
from ..services import ai
from ..services.extraction import ExtractionError, extract_text
from ..services.gemini import GeminiError, gemini

router = APIRouter(tags=["materials"])
ALLOWED = {".pdf", ".ppt", ".pptx", ".txt", ".md"}
settings = get_settings()


@router.get("/materials")
def list_materials(subject_id: int | None = None, db: Session = Depends(get_db)):
    query = db.query(models.Material)
    if subject_id:
        query = query.filter(models.Material.subject_id == subject_id)
    return [serializers.material_out(m, include_text=True) for m in query.order_by(models.Material.created_at.desc()).all()]


@router.post("/materials/upload", status_code=201)
async def upload_material(
    file: UploadFile = File(...),
    subject_id: int | None = Form(None),
    is_question_paper: bool = Form(False),
    db: Session = Depends(get_db),
):
    suffix = pathlib.Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED:
        raise HTTPException(400, "Unsupported file type. Upload a PDF, PPT, PPTX or text file.")

    data = await file.read()
    if not data:
        raise HTTPException(400, "The uploaded file is empty.")
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"File is larger than {settings.max_upload_mb} MB.")
    if suffix == ".pdf" and not data.startswith(b"%PDF"):
        raise HTTPException(400, "That file is not a valid PDF.")

    stored_name = f"{uuid.uuid4().hex}{suffix}"
    path = UPLOAD_DIR / stored_name
    path.write_bytes(data)

    try:
        extracted = extract_text(path)
    except ExtractionError as exc:
        path.unlink(missing_ok=True)
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        path.unlink(missing_ok=True)
        raise HTTPException(422, f"The document could not be read: {exc.__class__.__name__}") from exc

    subject = db.get(models.Subject, subject_id) if subject_id else None
    if subject_id and not subject:
        path.unlink(missing_ok=True)
        raise HTTPException(404, "Subject not found")
    if not subject:
        guessed = re.sub(r"[_-]+", " ", pathlib.Path(file.filename or "New subject").stem).strip().title()
        subject = models.Subject(name=guessed or "New subject")
        db.add(subject)
        db.flush()

    material = models.Material(
        subject_id=subject.id,
        original_name=(file.filename or stored_name)[:250],
        stored_name=stored_name,
        kind=suffix.lstrip("."),
        size_bytes=len(data),
        pages=extracted.get("pages", 0),
        char_count=len(extracted.get("text", "")),
        status="extracted" if extracted.get("text") else "empty",
        is_question_paper=is_question_paper,
        extracted_text=extracted.get("text", ""),
        warning=extracted.get("warning", ""),
    )
    db.add(material)
    db.commit()
    db.refresh(material)
    return {
        "material": serializers.material_out(material, include_text=True),
        "subject": serializers.subject_out(subject),
        "extracted_characters": len(extracted.get("text", "")),
        "warning": extracted.get("warning", ""),
    }


@router.delete("/materials/{material_id}")
def delete_material(material_id: int, db: Session = Depends(get_db)):
    material = db.get(models.Material, material_id)
    if not material:
        raise HTTPException(404, "Material not found")
    (UPLOAD_DIR / material.stored_name).unlink(missing_ok=True)
    db.delete(material)
    db.commit()
    return {"ok": True}


@router.get("/materials/{material_id}/preview")
def preview_material(material_id: int, db: Session = Depends(get_db)):
    material = db.get(models.Material, material_id)
    if not material:
        raise HTTPException(404, "Material not found")
    return {
        "id": material.id,
        "name": material.original_name,
        "text": (material.extracted_text or "")[:12000],
        "pages": material.pages,
        "char_count": material.char_count,
    }


@router.post("/materials/analyze")
async def analyze_materials(payload: AnalyzeRequest, db: Session = Depends(get_db)):
    subject = db.get(models.Subject, payload.subject_id) if payload.subject_id else None
    if not subject:
        raise HTTPException(404, "Choose or create a subject before analysing.")

    query = db.query(models.Material).filter(
        models.Material.subject_id == subject.id,
        models.Material.is_question_paper.is_(False),
    )
    if payload.material_ids:
        query = query.filter(models.Material.id.in_(payload.material_ids))
    materials = [m for m in query.all() if (m.extracted_text or "").strip()]
    if not materials:
        raise HTTPException(422, "No readable text found for this subject. Upload a PDF or PPTX first.")

    texts = [m.extracted_text for m in materials]
    try:
        analysis = await ai.analyze_documents(texts, payload.subject_name or subject.name)
    except GeminiError as exc:
        raise HTTPException(502, str(exc)) from exc

    # Merge into the existing curriculum so manual priorities and progress survive re-analysis.
    existing_modules = {
        m.name.strip().lower(): m
        for m in db.query(models.Module).filter(models.Module.subject_id == subject.id).all()
    }
    existing_topics = {
        t.name.strip().lower(): t
        for t in db.query(models.Topic).filter(models.Topic.subject_id == subject.id).all()
    }
    created_topics: list[models.Topic] = []
    module_index = 0
    for module_payload in analysis["modules"]:
        key = module_payload["name"].strip().lower()
        module = existing_modules.get(key)
        if not module:
            module = models.Module(
                subject_id=subject.id,
                name=module_payload["name"],
                summary=module_payload.get("summary", ""),
                order_index=module_index,
            )
            db.add(module)
            db.flush()
            existing_modules[key] = module
        module_index += 1
        for topic_payload in module_payload["topics"]:
            topic_key = topic_payload["name"].strip().lower()
            topic = existing_topics.get(topic_key)
            if topic:
                topic.summary = topic_payload.get("summary") or topic.summary
                topic.importance_reason = topic_payload.get("importance_reason") or topic.importance_reason
                topic.keywords = topic_payload.get("keywords") or topic.keywords
                topic.learning_objectives = topic_payload.get("learning_objectives") or topic.learning_objectives
                topic.module_id = module.id
            else:
                topic = models.Topic(
                    subject_id=subject.id,
                    module_id=module.id,
                    name=topic_payload["name"],
                    summary=topic_payload.get("summary", ""),
                    importance=topic_payload["importance"],
                    importance_reason=topic_payload.get("importance_reason", ""),
                    difficulty=topic_payload["difficulty"],
                    recommended_minutes=topic_payload["recommended_minutes"],
                    keywords=topic_payload.get("keywords", []),
                    learning_objectives=topic_payload.get("learning_objectives", []),
                    order_index=len(created_topics),
                )
                db.add(topic)
                existing_topics[topic_key] = topic
            created_topics.append(topic)
    db.commit()

    all_topics = db.query(models.Topic).filter(models.Topic.subject_id == subject.id).all()
    for index, topic in enumerate(sorted(all_topics, key=lambda t: (t.module_id or 0, t.order_index))):
        if topic.order_index == 0:
            topic.order_index = index
    db.commit()

    pyq_warning = ""
    pyq_text = ai.pyq_context(db, subject.id)
    if pyq_text.strip():
        try:
            matches = await ai.map_previous_year_questions(
                [{"name": t.name} for t in all_topics], pyq_text
            )
            for topic in all_topics:
                found = matches.get(topic.name.strip().lower(), [])
                if found:
                    topic.pyq_references = found
            db.commit()
        except GeminiError as exc:
            pyq_warning = f"Previous-year matching skipped: {exc}"

    research_note = ""
    high_topics = [t for t in all_topics if t.importance == "HIGH"][:4]
    if payload.use_research and high_topics:
        async def research_one(topic: models.Topic):
            try:
                return topic, await gemini.research(f"{subject.name}: {topic.name}")
            except GeminiError:
                return topic, None

        results = await asyncio.gather(*(research_one(t) for t in high_topics))
        grounded = 0
        for topic, result in results:
            if not result:
                continue
            topic.source_references = result["sources"]
            if result["sources"]:
                grounded += 1
        db.commit()
        research_note = (
            f"Research sources attached to {grounded} high-priority topic(s)."
            if grounded
            else "Web research returned no usable sources this time; no references were added."
        )

    all_topic_rows = db.query(models.Topic).filter(models.Topic.subject_id == subject.id).all()
    total = len(all_topic_rows)
    return {
        "subject": serializers.subject_out(
            subject,
            topic_count=total,
            completed=sum(1 for t in all_topic_rows if t.status == "COMPLETED"),
            high=sum(1 for t in all_topic_rows if t.importance == "HIGH"),
            materials=len(materials),
        ),
        "overview": analysis.get("overview", ""),
        "modules_created": len(analysis["modules"]),
        "topics_total": total,
        "topics_updated": len(created_topics),
        "pyq_warning": pyq_warning,
        "research_note": research_note,
        "model": analysis.get("model"),
    }


@router.post("/materials/pyq-match")
async def pyq_match(subject_id: int, db: Session = Depends(get_db)):
    subject = db.get(models.Subject, subject_id)
    if not subject:
        raise HTTPException(404, "Subject not found")
    pyq_text = ai.pyq_context(db, subject_id)
    if not pyq_text.strip():
        raise HTTPException(422, "Upload a previous-year question paper first (mark it as a question paper).")
    topics = db.query(models.Topic).filter(models.Topic.subject_id == subject_id).all()
    if not topics:
        raise HTTPException(422, "Analyse your study material first so there are topics to match.")
    try:
        matches = await ai.map_previous_year_questions([{"name": t.name} for t in topics], pyq_text)
    except GeminiError as exc:
        raise HTTPException(502, str(exc)) from exc
    matched = 0
    for topic in topics:
        found = matches.get(topic.name.strip().lower(), [])
        if found:
            topic.pyq_references = found
            matched += 1
        elif topic.pyq_references:
            topic.pyq_references = []
    db.commit()
    return {"matched_topics": matched, "total_topics": len(topics)}
