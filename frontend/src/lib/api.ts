import type {
  AnalyticsData,
  DashboardData,
  DesignSpec,
  Exam,
  ExamAnswers,
  Lesson,
  Material,
  MindMap,
  Note,
  SimulationMeta,
  StudyPlan,
  Subject,
  SubjectDetail,
  Topic,
} from "./types";

const BASE = "/api";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    headers: options.body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    ...options,
  });
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
    } catch {
      /* keep default detail */
    }
    throw new ApiError(detail, response.status);
  }
  if (response.status === 204) return undefined as T;
  const type = response.headers.get("content-type") || "";
  if (!type.includes("application/json")) return (await response.text()) as unknown as T;
  return (await response.json()) as T;
}

const get = <T>(path: string) => request<T>(path);
const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
const patch = <T>(path: string, body: unknown) => request<T>(path, { method: "PATCH", body: JSON.stringify(body) });
const put = <T>(path: string, body: unknown) => request<T>(path, { method: "PUT", body: JSON.stringify(body) });
const del = <T>(path: string) => request<T>(path, { method: "DELETE" });

export const api = {
  health: () => get<{ status: string; gemini: { configured: boolean; model: string }; materials: number }>("/health"),
  testGemini: () => post<{ ok: boolean; model?: string; reply?: string; message: string }>("/gemini/test"),

  subjects: () => get<Subject[]>("/subjects"),
  subject: (id: number) => get<SubjectDetail>(`/subjects/${id}`),
  createSubject: (body: { name: string; code?: string; color?: string; description?: string; exam_date?: string | null }) =>
    post<Subject>("/subjects", body),
  updateSubject: (id: number, body: Record<string, unknown>) => patch<Subject>(`/subjects/${id}`, body),
  deleteSubject: (id: number) => del<{ ok: boolean }>(`/subjects/${id}`),

  topic: (id: number) => get<Topic & { subject_name: string; has_lesson: boolean; material_chars: number }>(`/topics/${id}`),
  updateTopic: (id: number, body: Record<string, unknown>) => patch<Topic>(`/topics/${id}`, body),
  logStudy: (id: number, minutes = 25, kind = "LEARN") => post<{ ok: boolean }>(`/topics/${id}/log-study?minutes=${minutes}&kind=${kind}`),

  materials: (subjectId?: number) => get<Material[]>(`/materials${subjectId ? `?subject_id=${subjectId}` : ""}`),
  uploadMaterial: (file: File, subjectId?: number | null, isQuestionPaper = false) => {
    const form = new FormData();
    form.append("file", file);
    if (subjectId) form.append("subject_id", String(subjectId));
    form.append("is_question_paper", String(isQuestionPaper));
    return request<{ material: Material; subject: Subject; extracted_characters: number; warning: string }>("/materials/upload", {
      method: "POST",
      body: form,
    });
  },
  deleteMaterial: (id: number) => del<{ ok: boolean }>(`/materials/${id}`),
  materialPreview: (id: number) => get<{ id: number; name: string; text: string; pages: number; char_count: number }>(`/materials/${id}/preview`),
  analyze: (body: { subject_id: number; material_ids?: number[]; use_research?: boolean }) =>
    post<{
      overview: string;
      modules_created: number;
      topics_total: number;
      topics_updated: number;
      pyq_warning: string;
      research_note: string;
      model: string;
    }>("/materials/analyze", body),
  pyqMatch: (subjectId: number) => post<{ matched_topics: number; total_topics: number }>(`/materials/pyq-match?subject_id=${subjectId}`),

  lesson: (topicId: number) => get<{ lesson: Lesson | null; model?: string }>(`/topics/${topicId}/lesson`),
  generateLesson: (topicId: number, refresh = false) =>
    post<{ lesson: Lesson; model: string; cached: boolean }>(`/topics/${topicId}/lesson${refresh ? "?refresh=true" : ""}`),
  answers: (topicId: number, marks: number[]) => post<ExamAnswers>(`/topics/${topicId}/answers`, { marks }),
  ask: (topicId: number, question: string, history: { role: string; content: string }[] = []) =>
    post<{ answer: string }>(`/topics/${topicId}/ask`, { question, history }),
  lab: (topicId: number) =>
    get<{
      topic: string;
      topic_id: number;
      subject_id: number;
      simulation: SimulationMeta;
      why: string;
      has_lesson: boolean;
      recommended_minutes: number;
    }>(`/topics/${topicId}/lab`),
  setSimulation: (topicId: number, simulationId: string) =>
    post<SimulationMeta>(`/topics/${topicId}/simulation-choice?simulation_id=${encodeURIComponent(simulationId)}`),
  explainSimulation: (topicId: number, title: string, details: string) =>
    post<{ explanation: string }>(`/topics/${topicId}/explain-simulation`, { title, details }),
  research: (topicId: number) =>
    post<{ summary: string; sources: { title: string; url: string }[]; grounded: boolean; warning?: string }>(`/topics/${topicId}/research`),

  mindmaps: (subjectId?: number) => get<MindMap[]>(`/mindmaps${subjectId ? `?subject_id=${subjectId}` : ""}`),
  mindmap: (id: number) => get<MindMap>(`/mindmaps/${id}`),
  generateMindmap: (body: { subject_id?: number | null; topic_id?: number | null; title?: string; prompt?: string }) =>
    post<MindMap>("/mindmaps/generate", body),
  updateMindmap: (id: number, body: { title?: string; payload?: unknown }) => patch<MindMap>(`/mindmaps/${id}`, body),
  deleteMindmap: (id: number) => del<{ ok: boolean }>(`/mindmaps/${id}`),

  notes: (params: { q?: string; subject_id?: number; topic_id?: number } = {}) => {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    if (params.subject_id) search.set("subject_id", String(params.subject_id));
    if (params.topic_id) search.set("topic_id", String(params.topic_id));
    const query = search.toString();
    return get<Note[]>(`/notes${query ? `?${query}` : ""}`);
  },
  createNote: (body: Partial<Note>) => post<Note>("/notes", body),
  updateNote: (id: number, body: Partial<Note>) => patch<Note>(`/notes/${id}`, body),
  deleteNote: (id: number) => del<{ ok: boolean }>(`/notes/${id}`),
  noteFromTopic: (topicId: number) => post<Note>(`/notes/from-topic/${topicId}`),

  plan: () => get<{ plan: StudyPlan | null }>("/plans/current"),
  generatePlan: (body: { subject_id?: number | null; exam_date: string; daily_hours: number }) =>
    post<{ plan: StudyPlan }>("/plans/generate", body),
  updateSession: (id: number, body: Record<string, unknown>) => patch<{ id: number }>(`/plans/sessions/${id}`, body),
  completeSession: (id: number) => post<{ ok: boolean }>(`/plans/sessions/${id}/complete`),

  exams: (subjectId?: number) => get<Exam[]>(`/exams${subjectId ? `?subject_id=${subjectId}` : ""}`),
  exam: (id: number) => get<Exam>(`/exams/${id}`),
  generateExam: (body: {
    subject_id?: number | null;
    module_ids?: number[];
    topic_ids?: number[];
    difficulty: string;
    duration_minutes: number;
    total_marks: number;
    mode: string;
  }) => post<Exam>("/exams/generate", body),
  autosaveExam: (id: number, answers: Record<string, string | number>, timeSpent: number) =>
    patch<{ ok: boolean; saved_at: string }>(`/exams/${id}/answers`, { answers, time_spent_seconds: timeSpent }),
  submitExam: (id: number, answers: Record<string, string | number>, timeSpent: number) =>
    post<Exam>(`/exams/${id}/submit`, { answers, time_spent_seconds: timeSpent }),
  deleteExam: (id: number) => del<{ ok: boolean }>(`/exams/${id}`),

  dashboard: () => get<DashboardData>("/dashboard"),
  analytics: () => get<AnalyticsData>("/analytics/overview"),

  chat: (message: string, subjectId?: number | null, topicId?: number | null) =>
    post<{ reply: string; subject: string | null; topic: string | null }>("/chat", {
      message,
      subject_id: subjectId ?? undefined,
      topic_id: topicId ?? undefined,
    }),
  chatHistory: (subjectId?: number | null, topicId?: number | null) => {
    const search = new URLSearchParams();
    if (subjectId) search.set("subject_id", String(subjectId));
    if (topicId) search.set("topic_id", String(topicId));
    const query = search.toString();
    return get<{ id: number; role: string; content: string; created_at: string }[]>(`/chat/history${query ? `?${query}` : ""}`);
  },

  settings: () =>
    get<{
      theme: "light" | "dark";
      student_name: string;
      study_goal_minutes: number;
      gemini: { configured: boolean; model: string; fallbacks: string[] };
      canva: { configured: boolean; export_formats: string[] };
    }>("/settings"),
  saveSettings: (body: Record<string, unknown>) => put<{ theme: "light" | "dark" }>("/settings", body),
  canvaStatus: () => get<{ configured: boolean; export_formats: string[]; canva_url: string; message: string }>("/canva/status"),
  canvaDesign: (body: { kind: string; subject_id?: number | null; topic_id?: number | null; topic_name?: string }) =>
    post<DesignSpec>("/canva/design", body),
  deleteAll: () => del<{ ok: boolean }>("/data?confirm=DELETE"),
  exportUrl: () => `${BASE}/export`,
};
