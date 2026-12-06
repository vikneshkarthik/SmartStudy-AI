"""Deterministic study-plan generator.

Scheduling is algorithmic (not AI) so the timetable is always realistic, obeys
the student's available hours and can be regenerated or edited predictably.
"""
from __future__ import annotations

from datetime import date, timedelta

from .. import models

PRIORITY_WEIGHT = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
DIFFICULTY_WEIGHT = {"HARD": 0, "MEDIUM": 1, "EASY": 2}
MAX_SESSION_MINUTES = 90


def _blocks(minutes: int) -> list[int]:
    """Split a topic's study time into session-sized blocks."""
    blocks: list[int] = []
    remaining = max(15, minutes)
    while remaining > 0:
        take = min(MAX_SESSION_MINUTES, remaining)
        if remaining - take < 20:
            take = remaining
        blocks.append(take)
        remaining -= take
    return blocks or [45]


def build_sessions(
    *,
    topics: list[models.Topic],
    exam_date: date,
    daily_hours: float,
    start_date: date,
) -> tuple[list[dict], list[str]]:
    if not topics:
        return [], ["No topics available for this subject yet. Analyse a material first."]

    available_minutes = int(daily_hours * 60)
    days_available = max(1, (exam_date - start_date).days + 1)
    # Never schedule more than 80% of every day's hours; keep room for life.
    per_day_budget = max(60, int(available_minutes * 0.8))
    total_budget = per_day_budget * days_available

    ordered = sorted(
        topics,
        key=lambda t: (
            0 if t.status != "COMPLETED" else 1,
            PRIORITY_WEIGHT.get(t.importance, 1),
            DIFFICULTY_WEIGHT.get(t.difficulty, 1),
            t.order_index,
        ),
    )

    # Build a task queue: learn blocks, one practical, practice and revision passes.
    tasks: list[dict] = []
    for topic in ordered:
        if topic.status == "COMPLETED":
            tasks.append({"topic": topic, "kind": "REVISION", "minutes": 30, "label": f"Quick revision — {topic.name}"})
            continue
        blocks = _blocks(max(30, topic.recommended_minutes))
        for index, minutes in enumerate(blocks):
            label = topic.name if index == 0 else f"{topic.name} (continued)"
            tasks.append({"topic": topic, "kind": "LEARN", "minutes": minutes, "label": label})
        tasks.append({"topic": topic, "kind": "PRACTICAL", "minutes": 40, "label": f"Interactive lab — {topic.name}"})
        tasks.append({"topic": topic, "kind": "PRACTICE", "minutes": 30, "label": f"Practice questions — {topic.name}"})
        if topic.importance == "HIGH":
            tasks.append({"topic": topic, "kind": "REVISION", "minutes": 25, "label": f"Active recall — {topic.name}"})

    sessions: list[dict] = []
    cursor = 0
    day_index = 0
    minutes_today = 0

    while cursor < len(tasks) and day_index < days_available:
        task = tasks[cursor]
        length = min(task["minutes"], per_day_budget - minutes_today)
        if length < 20:
            day_index += 1
            minutes_today = 0
            continue
        sessions.append(
            {
                "date": start_date + timedelta(days=day_index),
                "kind": task["kind"],
                "title": task["label"],
                "minutes": length,
                "topic_id": task["topic"].id,
                "detail": _detail(task["kind"]),
            }
        )
        minutes_today += length
        if length >= task["minutes"]:
            cursor += 1
        else:
            tasks[cursor] = {**task, "minutes": task["minutes"] - length}
        if minutes_today >= per_day_budget - 10:
            day_index += 1
            minutes_today = 0

    notes: list[str] = []
    if cursor < len(tasks):
        carry = sum(max(0, t["minutes"]) for t in tasks[cursor:])
        notes.append(
            f"Your goals need about {carry} extra minutes beyond the available window. "
            "Increase daily hours or move the exam date to fit everything."
        )
    if not any(s["kind"] == "REVISION" for s in sessions):
        notes.append("Add a revision day close to the exam by shortening earlier sessions.")
    notes.append(
        f"{len(sessions)} sessions planned across {days_available} days, "
        f"averaging {round(sum(s['minutes'] for s in sessions) / max(1, days_available))} minutes per day."
    )
    return sessions, notes


def _detail(kind: str) -> str:
    return {
        "LEARN": "Read the AI Teacher lesson, then explain it aloud in your own words.",
        "PRACTICAL": "Open the Interactive Lab and change the inputs yourself.",
        "PRACTICE": "Answer the exam questions without looking at the model answer first.",
        "REVISION": "Close the notes and write everything you remember, then check.",
    }.get(kind, "")
