"""AI orchestration: every prompt SmartStudy AI sends to Gemini lives here.

The model is always instructed to ground its material analysis in the student's
own documents and to never invent previous-year questions or sources.
"""
from __future__ import annotations

import json
import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models
from .extraction import split_chunks
from .gemini import GeminiError, gemini
from .simulation import catalogue_prompt, heuristic_choice, normalize_choice

TEACHER_SYSTEM = (
    "You are SmartStudy AI, a patient, precise university professor. You teach from the student's "
    "uploaded course material and label anything that goes beyond it as general knowledge. "
    "You use concrete real-world examples, precise terminology and exam-ready structure. "
    "You never invent citations, previous-year questions or statistics."
)

JSON_RULE = (
    "Return ONLY a single valid JSON object that matches the requested schema. "
    "No markdown fences, no commentary before or after."
)


# --------------------------------------------------------------------------- context
def _excerpt(text: str, limit: int = 60000) -> str:
    if len(text) <= limit:
        return text
    head = text[: int(limit * 0.65)]
    rest = text[int(limit * 0.65) :]
    step = max(1, len(rest) // (limit - len(head)))
    sampled = rest[::step]
    return head + "\n\n[...document continues...]\n\n" + sampled[: limit - len(head)]


def _tokens(topic: models.Topic) -> list[str]:
    words = {w.lower() for w in re.findall(r"[A-Za-z][A-Za-z0-9+#.-]{2,}", topic.name)}
    for keyword in topic.keywords or []:
        words.update(w.lower() for w in re.findall(r"[A-Za-z][A-Za-z0-9+#.-]{2,}", str(keyword)))
    return [w for w in words if len(w) > 2][:14]


def build_context(db: Session, topic: models.Topic, limit: int = 14000) -> str:
    """Keyword-retrieved excerpts from the student's own materials."""
    materials = (
        db.query(models.Material)
        .filter(models.Material.subject_id == topic.subject_id, models.Material.is_question_paper.is_(False))
        .all()
    )
    needles = _tokens(topic)
    scored: list[tuple[int, str]] = []
    for material in materials:
        for chunk in split_chunks(material.extracted_text or ""):
            lowered = chunk.lower()
            score = sum(lowered.count(needle) for needle in needles)
            if score:
                scored.append((score, chunk))
    scored.sort(key=lambda item: item[0], reverse=True)
    selected: list[str] = []
    total = 0
    for _score, chunk in scored:
        if total + len(chunk) > limit:
            break
        selected.append(chunk)
        total += len(chunk)
    if not selected and materials:
        selected = [_excerpt(materials[0].extracted_text or "", limit)]
    body = "\n\n---\n\n".join(selected) if selected else ""
    return body or "(No uploaded material text is available for this topic. Teach from general academic knowledge and say so.)"


def subject_context(db: Session, subject_id: int, limit: int = 40000, question_papers: bool = False) -> str:
    materials = (
        db.query(models.Material)
        .filter(
            models.Material.subject_id == subject_id,
            models.Material.is_question_paper.is_(question_papers),
        )
        .order_by(models.Material.created_at)
        .all()
    )
    text = "\n\n=== NEXT DOCUMENT ===\n\n".join(m.extracted_text or "" for m in materials if m.extracted_text)
    return _excerpt(text, limit)


def pyq_context(db: Session, subject_id: int, limit: int = 30000) -> str:
    return subject_context(db, subject_id, limit=limit, question_papers=True)


# --------------------------------------------------------------------------- helpers
def _importance(value: Any) -> str:
    cleaned = str(value or "").upper()
    return cleaned if cleaned in {"HIGH", "MEDIUM", "LOW"} else "MEDIUM"


def _difficulty(value: Any) -> str:
    cleaned = str(value or "").upper()
    return cleaned if cleaned in {"EASY", "MEDIUM", "HARD"} else "MEDIUM"


def _str_list(value: Any, limit: int = 12) -> list[str]:
    if isinstance(value, dict):
        value = list(value.values())
    if not isinstance(value, list):
        return []
    out: list[str] = []
    for item in value:
        if isinstance(item, str) and item.strip():
            out.append(item.strip())
        elif isinstance(item, dict):
            label = item.get("point") or item.get("text") or item.get("title") or item.get("name")
            if isinstance(label, str) and label.strip():
                out.append(label.strip())
    return out[:limit]


def _clamp_minutes(value: Any) -> int:
    try:
        minutes = int(float(value))
    except (TypeError, ValueError):
        return 45
    return max(15, min(240, minutes))


# --------------------------------------------------------------------------- material analysis
ANALYZE_SCHEMA = """{
  "subject_guess": "string",
  "overview": "2-3 sentences describing what the material covers",
  "modules": [
    {
      "name": "module or unit name",
      "summary": "one sentence",
      "topics": [
        {
          "name": "specific, examinable topic",
          "summary": "2-3 sentence explanation of exactly what must be understood",
          "importance": "HIGH | MEDIUM | LOW",
          "importance_reason": "why this is likely to be examined, grounded in the material (marks, repetition, foundations)",
          "difficulty": "EASY | MEDIUM | HARD",
          "recommended_minutes": 45,
          "keywords": ["3-6 key terms"],
          "learning_objectives": ["2-4 measurable objectives"]
        }
      ]
    }
  ]
}"""


async def analyze_documents(texts: list[str], subject_name: str | None) -> dict[str, Any]:
    combined = _excerpt("\n\n=== DOCUMENT BREAK ===\n\n".join(texts), 70000)
    prompt = f"""You are an academic curriculum analyst. Read the uploaded course material and build a
structured topic hierarchy that a student can study from.

Rules:
- Use ONLY concepts present in the material. Do not add outside topics.
- Group into 3-8 modules/units. Each module gets 3-7 topics.
- Topic names must be specific and examinable (e.g. "Carry look-ahead adders", not "Adders").
- importance reflects exam likelihood: HIGH = emphasised, foundational or repeated; LOW = enrichment.
- recommended_minutes is a realistic first-study time for a student.

{JSON_RULE}
Schema:
{ANALYZE_SCHEMA}

{f"Detected subject: {subject_name}" if subject_name else "Infer the subject from the content."}
Material:
{combined}
"""
    data, model = await gemini.generate_json(prompt, system=TEACHER_SYSTEM, max_tokens=8192)
    if isinstance(data, list):
        data = {"modules": data}
    modules = data.get("modules") if isinstance(data, dict) else None
    if not isinstance(modules, list) or not modules:
        raise GeminiError("The AI could not derive topics from these documents. Try a text-based PDF or PPTX.")
    cleaned_modules: list[dict[str, Any]] = []
    for module in modules[:10]:
        if not isinstance(module, dict):
            continue
        topics = []
        for topic in (module.get("topics") or [])[:8]:
            if not isinstance(topic, dict) or not str(topic.get("name", "")).strip():
                continue
            topics.append(
                {
                    "name": str(topic["name"]).strip()[:200],
                    "summary": str(topic.get("summary", "")).strip(),
                    "importance": _importance(topic.get("importance")),
                    "importance_reason": str(topic.get("importance_reason", "")).strip(),
                    "difficulty": _difficulty(topic.get("difficulty")),
                    "recommended_minutes": _clamp_minutes(topic.get("recommended_minutes")),
                    "keywords": _str_list(topic.get("keywords"), 8),
                    "learning_objectives": _str_list(topic.get("learning_objectives"), 5),
                }
            )
        if topics:
            cleaned_modules.append(
                {
                    "name": str(module.get("name", "Module")).strip()[:180] or "Module",
                    "summary": str(module.get("summary", "")).strip(),
                    "topics": topics,
                }
            )
    return {
        "subject_guess": str(data.get("subject_guess", "")).strip(),
        "overview": str(data.get("overview", "")).strip(),
        "modules": cleaned_modules,
        "model": model,
    }


async def map_previous_year_questions(topics: list[dict[str, Any]], pyq_text: str) -> dict[str, list[dict[str, str]]]:
    """Attach real previous-year question quotes to topics. Never invents questions."""
    if not pyq_text.strip():
        return {}
    listing = "\n".join(f"- {t['name']}" for t in topics)
    prompt = f"""Below are previous-year question papers (verbatim text) and a list of course topics.

Match each question to the topic it tests. Only use questions that literally appear in the papers.
Never invent a question. If a topic has no matching question, omit it.

{JSON_RULE}
Schema:
{{"matches": [{{"topic": "topic name exactly as listed", "question": "verbatim question text (trim to under 240 chars)", "marks": "marks if printed, else empty string", "year": "year if printed, else empty string"}}]}}

Topics:
{listing}

Previous-year papers:
{_excerpt(pyq_text, 40000)}
"""
    data, _model = await gemini.generate_json(prompt, system=TEACHER_SYSTEM, max_tokens=4096)
    matches: dict[str, list[dict[str, str]]] = {}
    known = {t["name"].strip().lower(): t["name"] for t in topics}
    for match in (data.get("matches") if isinstance(data, dict) else []) or []:
        if not isinstance(match, dict):
            continue
        key = str(match.get("topic", "")).strip().lower()
        if key not in known:
            continue
        question = str(match.get("question", "")).strip()
        if not question:
            continue
        matches.setdefault(key, []).append(
            {
                "question": question[:320],
                "marks": str(match.get("marks", "")).strip(),
                "year": str(match.get("year", "")).strip(),
            }
        )
    return matches


# --------------------------------------------------------------------------- AI teacher
LESSON_SCHEMA = """{
  "introduction": "3-4 sentences introducing the topic in context",
  "beginner_explanation": "plain-language explanation a first-year can follow (120-180 words)",
  "analogy": "one memorable real-world analogy",
  "steps": [{"title": "step name", "detail": "what happens and why (2-4 sentences)", "formula": "optional expression"}],
  "how_it_works": "the mechanism in 150-200 words, precise terminology",
  "real_world_examples": [{"title": "example name", "scenario": "where this appears in real systems", "walkthrough": "how the concept is applied", "numbers": "optional concrete values"}],
  "diagram": {"caption": "what the diagram shows", "kind": "flow | layers | timeline | tree | table", "nodes": ["label"], "edges": [{"from": "label", "to": "label", "label": "optional"}], "rows": [["col1", "col2"]]},
  "checks": [{"question": "understanding-check question", "answer": "model answer", "hint": "optional"}],
  "exam_answer": {"short": "2-mark answer", "medium": "5-mark answer", "long": "10-mark structured answer"},
  "definitions": [{"term": "term", "definition": "precise definition"}],
  "key_points": ["7-10 exam-ready points"],
  "common_mistakes": ["3-5 mistakes students make"],
  "simulation": {"type": "one catalogue id or concept_walkthrough", "why": "why this simulation fits"}
}"""


async def generate_lesson(topic: models.Topic, context: str) -> dict[str, Any]:
    prompt = f"""Teach the topic "{topic.name}" to a student using their own course material.

Teaching sequence you must follow in the JSON:
1 introduction, 2 beginner explanation, 3 step-by-step breakdown, 4 how it works,
5 real-world examples, 6 understanding checks, 7 exam-ready answers.

Requirements:
- Steps must be sequenced logically, with the mechanism explicit at each step.
- Real-world examples must be concrete engineering/science situations with numbers where useful.
- The diagram object must be renderable from labels/edges (or a table).
- Choose simulation.type from this catalogue that best fits the topic, or "concept_walkthrough" if nothing fits:
{catalogue_prompt()}
- exam_answer.long should be structured with headings implied by sentences, ~200 words.

{JSON_RULE}
Schema:
{LESSON_SCHEMA}

Course material excerpts:
{context}
"""
    data, model = await gemini.generate_json(prompt, system=TEACHER_SYSTEM, max_tokens=8192)
    if not isinstance(data, dict):
        raise GeminiError("The lesson could not be generated. Please retry.")
    sim = data.get("simulation") if isinstance(data.get("simulation"), dict) else {}
    sim_id = normalize_choice(sim.get("type")) or heuristic_choice(topic.name, topic.keywords or [])
    diagram = data.get("diagram") if isinstance(data.get("diagram"), dict) else {}
    lesson = {
        "introduction": str(data.get("introduction", "")).strip(),
        "beginner_explanation": str(data.get("beginner_explanation", "")).strip(),
        "analogy": str(data.get("analogy", "")).strip(),
        "steps": [
            {"title": str(s.get("title", "")).strip(), "detail": str(s.get("detail", "")).strip(), "formula": str(s.get("formula", "")).strip()}
            for s in (data.get("steps") or [])
            if isinstance(s, dict) and str(s.get("title", "")).strip()
        ][:10],
        "how_it_works": str(data.get("how_it_works", "")).strip(),
        "real_world_examples": [
            {
                "title": str(e.get("title", "")).strip(),
                "scenario": str(e.get("scenario", "")).strip(),
                "walkthrough": str(e.get("walkthrough", "")).strip(),
                "numbers": str(e.get("numbers", "")).strip(),
            }
            for e in (data.get("real_world_examples") or [])
            if isinstance(e, dict)
        ][:5],
        "diagram": {
            "caption": str(diagram.get("caption", "")).strip(),
            "kind": str(diagram.get("kind", "flow")).strip(),
            "nodes": _str_list(diagram.get("nodes"), 12),
            "edges": [
                {"from": str(x.get("from", "")), "to": str(x.get("to", "")), "label": str(x.get("label", ""))}
                for x in (diagram.get("edges") or [])
                if isinstance(x, dict) and x.get("from") and x.get("to")
            ][:16],
            "rows": [list(map(str, row)) for row in (diagram.get("rows") or []) if isinstance(row, list)][:8],
        },
        "checks": [
            {"question": str(c.get("question", "")).strip(), "answer": str(c.get("answer", "")).strip(), "hint": str(c.get("hint", "")).strip()}
            for c in (data.get("checks") or [])
            if isinstance(c, dict) and c.get("question")
        ][:6],
        "exam_answer": {
            "short": str((data.get("exam_answer") or {}).get("short", "")).strip(),
            "medium": str((data.get("exam_answer") or {}).get("medium", "")).strip(),
            "long": str((data.get("exam_answer") or {}).get("long", "")).strip(),
        },
        "definitions": [
            {"term": str(d.get("term", "")).strip(), "definition": str(d.get("definition", "")).strip()}
            for d in (data.get("definitions") or [])
            if isinstance(d, dict) and d.get("term")
        ][:10],
        "key_points": _str_list(data.get("key_points"), 12),
        "common_mistakes": _str_list(data.get("common_mistakes"), 6),
        "simulation": {"id": sim_id, "why": str(sim.get("why", "")).strip()},
        "model": model,
    }
    return lesson


ANSWERS_SCHEMA = """{
  "definitions": [{"term": "term", "definition": "exam-ready definition"}],
  "questions": [
    {"marks": 2, "question": "likely exam question", "answer": "answer sized for the marks"},
    {"marks": 5, "question": "...", "answer": "..."},
    {"marks": 10, "question": "...", "answer": "..."},
    {"marks": 16, "question": "...", "answer": "..."}
  ],
  "frequently_asked": ["exam-style questions students should be ready for"],
  "diagram_advice": "what to draw and label in the exam, if relevant",
  "key_points": ["points to remember"]
}"""


async def generate_exam_answers(topic: models.Topic, context: str, marks: list[int]) -> dict[str, Any]:
    mark_list = ", ".join(str(m) for m in marks)
    prompt = f"""Produce exam-ready answers for the topic "{topic.name}".

For each mark band in [{mark_list}], write one likely question and a full model answer.
- 2 marks: one crisp definition or two facts.
- 5 marks: short structured answer (intro + 3-4 points).
- 10 marks: structured answer with headings, example and conclusion.
- 16 marks: full essay-style answer with definitions, mechanism, worked example, diagram reference,
  advantages/limitations and conclusion.
Use the uploaded material as the primary source. Keep mathematical notation plain text.

{JSON_RULE}
Schema:
{ANSWERS_SCHEMA}

Material:
{context}
"""
    data, model = await gemini.generate_json(prompt, system=TEACHER_SYSTEM, max_tokens=8192)
    if not isinstance(data, dict):
        raise GeminiError("Could not generate exam answers. Please retry.")
    questions = []
    for item in data.get("questions") or []:
        if not isinstance(item, dict) or not item.get("question"):
            continue
        try:
            value = int(float(item.get("marks", 0)))
        except (TypeError, ValueError):
            value = 0
        questions.append(
            {
                "marks": value,
                "question": str(item.get("question", "")).strip(),
                "answer": str(item.get("answer", "")).strip(),
            }
        )
    questions.sort(key=lambda q: q["marks"])
    return {
        "definitions": [
            {"term": str(d.get("term", "")).strip(), "definition": str(d.get("definition", "")).strip()}
            for d in (data.get("definitions") or [])
            if isinstance(d, dict) and d.get("term")
        ][:12],
        "questions": questions,
        "frequently_asked": _str_list(data.get("frequently_asked"), 12),
        "diagram_advice": str(data.get("diagram_advice", "")).strip(),
        "key_points": _str_list(data.get("key_points"), 12),
        "model": model,
    }


async def answer_question(topic: models.Topic, question: str, context: str, history: list[dict[str, Any]]) -> str:
    transcript = ""
    for turn in history[-6:]:
        role = "Student" if turn.get("role") == "user" else "Professor"
        transcript += f"{role}: {str(turn.get('content', ''))[:1200]}\n"
    prompt = f"""The student is studying "{topic.name}" and asks:

{question}

Conversation so far:
{transcript or "(new conversation)"}

Answer as their professor:
- Direct answer first, then the reasoning.
- Use the course material where relevant and cite the concept name, not a fake page number.
- For numerical or procedural questions, show each step.
- End with one short "exam tip" line.
If the material does not cover it, say so and answer from general knowledge.

Material excerpts:
{context}
"""
    result = await gemini.generate(prompt, system=TEACHER_SYSTEM, temperature=0.35, max_tokens=3072)
    return result["text"].strip()


# --------------------------------------------------------------------------- mind maps
async def generate_mind_map(topic_name: str, context: str, depth: int = 3) -> dict[str, Any]:
    prompt = f"""Build a study mind map for "{topic_name}" from the course material.

Return a tree: root with 4-7 main branches, each with 2-5 child leaves, depth {depth} maximum.
Leaf notes must be short (under 14 words) and examinable. Mark a few nodes important.

{JSON_RULE}
Schema:
{{"title": "map title", "root": {{"name": "{topic_name}", "note": "one-line summary", "importance": "HIGH", "children": [{{"name": "branch", "note": "short note", "importance": "MEDIUM", "children": [{{"name": "leaf", "note": "short note", "importance": "LOW", "children": []}}]}}]}}}}

Material:
{context}
"""
    data, model = await gemini.generate_json(prompt, system=TEACHER_SYSTEM, max_tokens=6144)
    if not isinstance(data, dict) or not isinstance(data.get("root"), dict):
        raise GeminiError("Mind map generation failed. Please retry.")

    def clean(node: Any, level: int = 0) -> dict[str, Any]:
        node = node if isinstance(node, dict) else {}
        children = [clean(child, level + 1) for child in (node.get("children") or []) if isinstance(child, dict)][:8]
        return {
            "name": str(node.get("name", "")).strip()[:120] or "Concept",
            "note": str(node.get("note", "")).strip()[:200],
            "importance": _importance(node.get("importance")),
            "children": children if level < depth else [],
        }

    return {"title": str(data.get("title") or topic_name).strip(), "root": clean(data["root"]), "model": model}


# --------------------------------------------------------------------------- exams
EXAM_SCHEMA = """{
  "title": "paper title",
  "instructions": "2-3 exam instructions",
  "questions": [
    {
      "type": "mcq | short | long",
      "question": "question text",
      "marks": 1,
      "topic": "topic name",
      "options": ["A", "B", "C", "D"],
      "answer_index": 0,
      "answer": "correct option text (mcq) or model answer (short/long)",
      "marking_scheme": ["point worth a mark"],
      "model_answer": "full model answer for descriptive questions"
    }
  ]
}"""


async def generate_exam(
    *,
    subject_name: str,
    topic_names: list[str],
    difficulty: str,
    total_marks: int,
    duration_minutes: int,
    context: str,
) -> dict[str, Any]:
    mcq_marks = max(5, round(total_marks * 0.25))
    short_marks = max(8, round(total_marks * 0.35))
    long_marks = max(10, total_marks - mcq_marks - short_marks)
    mcq_count = max(4, min(14, mcq_marks // 2))
    prompt = f"""Create a university-style mock examination for the subject "{subject_name}".

Chosen topics: {", ".join(topic_names[:24]) or "the whole syllabus"}
Difficulty: {difficulty}. Total marks: {total_marks}. Duration: {duration_minutes} minutes.

Marks distribution:
- {mcq_count} MCQs worth 2 marks each (total ~{mcq_marks})
- short-answer questions worth ~{short_marks} marks in total (5-mark answers)
- long-answer questions worth ~{long_marks} marks in total (10-mark answers)

Rules:
- Questions must be answerable from the supplied material.
- MCQs need exactly 4 options, one correct answer_index (0-3), and plausible distractors.
- Descriptive questions need a marking_scheme of discrete awardable points.
- Mark totals must add up to about {total_marks}.
- Keep question text self-contained and unambiguous.

{JSON_RULE}
Schema:
{EXAM_SCHEMA}

Material:
{_excerpt(context, 45000)}
"""
    data, model = await gemini.generate_json(prompt, system=TEACHER_SYSTEM, max_tokens=8192)
    if not isinstance(data, dict) or not isinstance(data.get("questions"), list):
        raise GeminiError("The exam paper could not be generated. Please retry.")
    questions: list[dict[str, Any]] = []
    computed = 0
    for index, item in enumerate(data["questions"][:40], start=1):
        if not isinstance(item, dict) or not str(item.get("question", "")).strip():
            continue
        qtype = str(item.get("type", "short")).lower()
        if qtype not in {"mcq", "short", "long"}:
            qtype = "short"
        try:
            marks = max(1, int(float(item.get("marks", 2))))
        except (TypeError, ValueError):
            marks = 2
        options = [str(o).strip() for o in (item.get("options") or []) if str(o).strip()][:4]
        answer_index = item.get("answer_index")
        try:
            answer_index = int(answer_index) if answer_index is not None else None
        except (TypeError, ValueError):
            answer_index = None
        if qtype == "mcq" and (len(options) < 2 or answer_index is None or not 0 <= answer_index < len(options)):
            qtype = "short"
            options = []
        computed += marks
        questions.append(
            {
                "id": f"q{index}",
                "type": qtype,
                "question": str(item["question"]).strip(),
                "marks": marks,
                "topic": str(item.get("topic", "")).strip(),
                "options": options,
                "answer_index": answer_index if qtype == "mcq" else None,
                "answer": str(item.get("answer", "")).strip(),
                "model_answer": str(item.get("model_answer") or item.get("answer") or "").strip(),
                "marking_scheme": _str_list(item.get("marking_scheme"), 10),
            }
        )
    if not questions:
        raise GeminiError("No usable questions were generated. Please retry.")
    return {
        "title": str(data.get("title") or f"{subject_name} Mock Examination").strip(),
        "instructions": str(data.get("instructions", "Answer all questions. Manage your time across sections.")).strip(),
        "questions": questions,
        "computed_marks": computed,
        "model": model,
    }


async def evaluate_descriptive(
    *,
    questions: list[dict[str, Any]],
    answers: dict[str, str],
    subject_name: str,
) -> dict[str, Any]:
    payload = [
        {
            "id": q["id"],
            "question": q["question"],
            "marks": q["marks"],
            "topic": q.get("topic", ""),
            "marking_scheme": q.get("marking_scheme", []),
            "model_answer": q.get("model_answer", ""),
        }
        for q in questions
    ]
    student = {q["id"]: str(answers.get(q["id"], "") or "")[:6000] for q in questions}
    prompt = f"""Grade these descriptive answers like a fair university examiner for "{subject_name}".

Award marks against each marking scheme point and relevant concepts. Be consistent: partial credit for
correct ideas, no credit for empty or off-topic answers. Do not claim official university accuracy.

{JSON_RULE}
Schema:
{{"results": [{{"id": "q1", "awarded": 3.5, "feedback": "2-3 sentences of specific feedback", "concepts_hit": ["..."], "concepts_missed": ["..."], "mistakes": "what went wrong, or empty"}}],
  "overall": "2-4 sentence overall comment",
  "weak_topics": ["..."], "strong_topics": ["..."], "recommended_revision": ["..."]}}

Questions:
{json.dumps(payload, ensure_ascii=False)}

Student answers:
{json.dumps(student, ensure_ascii=False)}
"""
    data, model = await gemini.generate_json(prompt, system=TEACHER_SYSTEM, temperature=0.15, max_tokens=6144)
    if not isinstance(data, dict):
        raise GeminiError("Evaluation failed. Please retry.")
    results = {}
    for item in data.get("results") or []:
        if not isinstance(item, dict):
            continue
        qid = str(item.get("id", ""))
        try:
            awarded = float(item.get("awarded", 0))
        except (TypeError, ValueError):
            awarded = 0.0
        results[qid] = {
            "awarded": max(0.0, awarded),
            "feedback": str(item.get("feedback", "")).strip(),
            "concepts_hit": _str_list(item.get("concepts_hit"), 8),
            "concepts_missed": _str_list(item.get("concepts_missed"), 8),
            "mistakes": str(item.get("mistakes", "")).strip(),
        }
    return {
        "results": results,
        "overall": str(data.get("overall", "")).strip(),
        "weak_topics": _str_list(data.get("weak_topics"), 8),
        "strong_topics": _str_list(data.get("strong_topics"), 8),
        "recommended_revision": _str_list(data.get("recommended_revision"), 8),
        "model": model,
    }


# --------------------------------------------------------------------------- chat
async def chat_reply(message: str, subject_name: str | None, topic_name: str | None, context: str, history: list[dict[str, str]]) -> str:
    context_line = ""
    if subject_name:
        context_line += f"Subject: {subject_name}. "
    if topic_name:
        context_line += f"Current topic: {topic_name}."
    transcript = "\n".join(
        f"{'Student' if turn.get('role') == 'user' else 'SmartStudy AI'}: {str(turn.get('content', ''))[:1500]}"
        for turn in history[-8:]
    )
    prompt = f"""You are the student's contextual study assistant. {context_line}

Student: {message}

Previous conversation:
{transcript or "(none)"}

Guidelines:
- Answer directly and concisely, with structure (short paragraphs or bullets).
- If they ask about uploaded material, use the excerpts; if the excerpts lack the answer, say so.
- Offer a mini practice question when it helps revision.
- Use Markdown: **bold** for key terms, "-" bullets, and `inline code` for formulas or code.

Material excerpts:
{_excerpt(context, 24000)}
"""
    result = await gemini.generate(prompt, system=TEACHER_SYSTEM, temperature=0.4, max_tokens=3072)
    return result["text"].strip()


# --------------------------------------------------------------------------- Canva / visual specs
CANVA_SCHEMA = """{
  "title": "design title",
  "subtitle": "short subtitle",
  "theme": "indigo | emerald | amber | rose | slate",
  "sections": [{"heading": "section heading", "bullets": ["short, poster-ready point"]}],
  "key_terms": [{"term": "term", "definition": "under 18 words"}],
  "flashcards": [{"front": "question/term", "back": "answer, under 30 words"}],
  "slides": [{"title": "slide title", "bullets": ["3-5 short bullets"], "notes": "speaker note"}],
  "footer": "one-line exam tip"
}"""


async def generate_visual_spec(kind: str, topic_name: str, context: str) -> dict[str, Any]:
    shape = {
        "poster": "Design a revision poster: 4-6 sections of 3-5 very short bullets, bold key terms.",
        "infographic": "Design an infographic: a sequence of 4-6 sections that build understanding, each with 2-4 short data-like points.",
        "flashcards": "Create 8-12 flashcards, exam-focused, term/question on the front and a tight answer on the back.",
        "slides": "Create 6-8 presentation slides for a class revision session, each with 3-5 short bullets.",
        "summary": "Create a one-page visual study summary: definitions, mechanism, worked example, pitfalls.",
        "revision-sheet": "Create an exam revision sheet: definitions, formulas, steps, common mistakes, quick checks.",
    }[kind]
    prompt = f"""Turn the study topic "{topic_name}" into a {kind} design specification.

{shape}
Keep every point short enough to fit on a printed card. Use the material, not invented facts.

{JSON_RULE}
Schema:
{CANVA_SCHEMA}

Material:
{_excerpt(context, 26000)}
"""
    data, model = await gemini.generate_json(prompt, system=TEACHER_SYSTEM, max_tokens=6144)
    if not isinstance(data, dict):
        raise GeminiError("Design generation failed. Please retry.")
    sections = []
    for section in data.get("sections") or []:
        if not isinstance(section, dict):
            continue
        sections.append(
            {
                "heading": str(section.get("heading", "")).strip(),
                "bullets": _str_list(section.get("bullets"), 8),
            }
        )
    return {
        "title": str(data.get("title") or topic_name).strip(),
        "subtitle": str(data.get("subtitle", "")).strip(),
        "theme": str(data.get("theme", "indigo")).strip(),
        "kind": kind,
        "sections": sections[:8],
        "key_terms": [
            {"term": str(t.get("term", "")).strip(), "definition": str(t.get("definition", "")).strip()}
            for t in (data.get("key_terms") or [])
            if isinstance(t, dict) and t.get("term")
        ][:12],
        "flashcards": [
            {"front": str(c.get("front", "")).strip(), "back": str(c.get("back", "")).strip()}
            for c in (data.get("flashcards") or [])
            if isinstance(c, dict) and c.get("front")
        ][:16],
        "slides": [
            {
                "title": str(s.get("title", "")).strip(),
                "bullets": _str_list(s.get("bullets"), 6),
                "notes": str(s.get("notes", "")).strip(),
            }
            for s in (data.get("slides") or [])
            if isinstance(s, dict)
        ][:12],
        "footer": str(data.get("footer", "")).strip(),
        "model": model,
    }


async def explain_simulation_run(sim_title: str, topic_name: str, details: str) -> str:
    prompt = f"""A student just ran the interactive simulation "{sim_title}" while studying "{topic_name}".

Simulation state and output:
{details[:4000]}

Explain, in 120-170 words:
1. What the output means.
2. Why the result changes the way it does (the underlying mechanism).
3. One exam-relevant takeaway.
Plain text, no markdown headings.
"""
    result = await gemini.generate(prompt, system=TEACHER_SYSTEM, temperature=0.3, max_tokens=1024)
    return result["text"].strip()


def get_topic_or_none(db: Session, topic_id: int | None) -> models.Topic | None:
    if topic_id is None:
        return None
    return db.scalar(select(models.Topic).where(models.Topic.id == topic_id))
