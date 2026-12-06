"""Pydantic request/response schemas."""
from __future__ import annotations

from datetime import date as DateType
from typing import Any, Literal

from pydantic import BaseModel, Field


class SubjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    code: str = ""
    color: str = "#6366f1"
    description: str = ""
    exam_date: DateType | None = None


class SubjectPatch(BaseModel):
    name: str | None = None
    code: str | None = None
    color: str | None = None
    description: str | None = None
    exam_date: DateType | None = None


class TopicPatch(BaseModel):
    name: str | None = None
    importance: Literal["HIGH", "MEDIUM", "LOW"] | None = None
    importance_reason: str | None = None
    status: Literal["NOT_STARTED", "IN_PROGRESS", "COMPLETED"] | None = None
    recommended_minutes: int | None = Field(default=None, ge=5, le=600)
    difficulty: Literal["EASY", "MEDIUM", "HARD"] | None = None
    mastery: int | None = Field(default=None, ge=0, le=100)
    summary: str | None = None
    order_index: int | None = None


class AnalyzeRequest(BaseModel):
    subject_id: int | None = None
    material_ids: list[int] = Field(default_factory=list)
    subject_name: str | None = None
    use_research: bool = True


class LessonRequest(BaseModel):
    refresh: bool = False


class AnswersRequest(BaseModel):
    marks: list[int] = Field(default_factory=lambda: [2, 5, 10, 16])


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    history: list[dict[str, Any]] = Field(default_factory=list)


class LabRequest(BaseModel):
    refresh: bool = False


class MindMapIn(BaseModel):
    subject_id: int | None = None
    topic_id: int | None = None
    title: str | None = None
    prompt: str | None = None


class MindMapPatch(BaseModel):
    title: str | None = None
    payload: dict[str, Any] | None = None


class NoteIn(BaseModel):
    title: str = "Untitled note"
    content: str = ""
    subject_id: int | None = None
    topic_id: int | None = None
    tags: list[str] = Field(default_factory=list)
    pinned: bool = False


class NotePatch(BaseModel):
    title: str | None = None
    content: str | None = None
    subject_id: int | None = None
    topic_id: int | None = None
    tags: list[str] | None = None
    pinned: bool | None = None


class PlanRequest(BaseModel):
    subject_id: int | None = None
    exam_date: DateType
    daily_hours: float = Field(default=3, ge=0.5, le=16)
    start_date: DateType | None = None
    focus_topics: list[int] = Field(default_factory=list)


class SessionPatch(BaseModel):
    date: DateType | None = None
    minutes: int | None = Field(default=None, ge=5, le=300)
    status: Literal["PENDING", "DONE", "SKIPPED"] | None = None
    kind: Literal["LEARN", "PRACTICAL", "PRACTICE", "REVISION"] | None = None
    title: str | None = None


class ExamRequest(BaseModel):
    subject_id: int | None = None
    module_ids: list[int] = Field(default_factory=list)
    topic_ids: list[int] = Field(default_factory=list)
    difficulty: Literal["EASY", "MEDIUM", "HARD"] = "MEDIUM"
    duration_minutes: int = Field(default=60, ge=5, le=300)
    total_marks: int = Field(default=50, ge=10, le=200)
    mode: Literal["EXAM", "PRACTICE"] = "EXAM"


class ExamSubmit(BaseModel):
    answers: dict[str, Any] = Field(default_factory=dict)
    time_spent_seconds: int = 0


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=6000)
    subject_id: int | None = None
    topic_id: int | None = None


class CanvaRequest(BaseModel):
    kind: Literal["poster", "infographic", "flashcards", "slides", "summary", "revision-sheet"] = "poster"
    subject_id: int | None = None
    topic_id: int | None = None
    topic_name: str | None = None
    prompt: str | None = None


class SettingsIn(BaseModel):
    theme: Literal["light", "dark"] | None = None
    study_goal_minutes: int | None = None
    student_name: str | None = None


class MaterialsAnalyzeIn(BaseModel):
    material_ids: list[int] = Field(default_factory=list)
