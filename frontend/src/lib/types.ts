export type Importance = "HIGH" | "MEDIUM" | "LOW";
export type TopicStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
export type Difficulty = "EASY" | "MEDIUM" | "HARD";
export type SessionKind = "LEARN" | "PRACTICAL" | "PRACTICE" | "REVISION";

export interface Subject {
  id: number;
  name: string;
  code: string;
  color: string;
  description: string;
  exam_date: string | null;
  created_at: string;
  topic_count: number;
  completed_topics: number;
  high_priority: number;
  material_count: number;
  progress: number;
}

export interface PyqReference {
  question: string;
  marks?: string;
  year?: string;
}

export interface SourceReference {
  title: string;
  url: string;
}

export interface Topic {
  id: number;
  subject_id: number;
  module_id: number | null;
  module_name?: string | null;
  name: string;
  summary: string;
  importance: Importance;
  importance_reason: string;
  recommended_minutes: number;
  difficulty: Difficulty;
  status: TopicStatus;
  mastery: number;
  keywords: string[];
  learning_objectives: string[];
  pyq_references: PyqReference[];
  source_references: SourceReference[];
  simulation: Record<string, string>;
  order_index: number;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  subject_name?: string;
  has_lesson?: boolean;
  material_chars?: number;
}

export interface Module {
  id: number;
  name: string;
  summary: string;
  order_index: number;
  topics: Topic[];
}

export interface SubjectDetail extends Subject {
  modules: Module[];
  unassigned_topics: Topic[];
  materials: Material[];
}

export interface Material {
  id: number;
  subject_id: number | null;
  original_name: string;
  kind: string;
  size_bytes: number;
  pages: number;
  char_count: number;
  status: string;
  is_question_paper: boolean;
  summary: string;
  warning: string;
  created_at: string;
  preview?: string;
}

export interface LessonStep {
  title: string;
  detail: string;
  formula?: string;
}

export interface LessonExample {
  title: string;
  scenario: string;
  walkthrough: string;
  numbers?: string;
}

export interface Lesson {
  introduction: string;
  beginner_explanation: string;
  analogy: string;
  steps: LessonStep[];
  how_it_works: string;
  real_world_examples: LessonExample[];
  diagram: {
    caption: string;
    kind: string;
    nodes: string[];
    edges: { from: string; to: string; label?: string }[];
    rows: string[][];
  };
  checks: { question: string; answer: string; hint?: string }[];
  exam_answer: { short: string; medium: string; long: string };
  definitions: { term: string; definition: string }[];
  key_points: string[];
  common_mistakes: string[];
  simulation: { id: string; why: string };
  model?: string;
}

export interface ExamAnswers {
  definitions: { term: string; definition: string }[];
  questions: { marks: number; question: string; answer: string }[];
  frequently_asked: string[];
  diagram_advice: string;
  key_points: string[];
  topic: string;
}

export interface StudySession {
  id: number;
  plan_id: number;
  topic_id: number | null;
  topic_name?: string | null;
  title: string;
  date: string;
  kind: SessionKind;
  minutes: number;
  status: "PENDING" | "DONE" | "SKIPPED";
  order_index: number;
  detail: string;
}

export interface StudyPlan {
  id: number;
  subject_id: number | null;
  name: string;
  exam_date: string | null;
  start_date: string;
  daily_hours: number;
  is_active: boolean;
  created_at: string;
  notes: string[];
  sessions: StudySession[];
}

export interface ExamQuestion {
  id: string;
  type: "mcq" | "short" | "long";
  question: string;
  marks: number;
  topic: string;
  options: string[];
  answer_index?: number | null;
  answer?: string;
  model_answer?: string;
  marking_scheme?: string[];
}

export interface ExamResultQuestion {
  id: string;
  type: string;
  question: string;
  topic: string;
  marks: number;
  awarded: number;
  selected: number | null;
  correct_index?: number | null;
  options: string[];
  correct_answer: string;
  model_answer?: string;
  marking_scheme?: string[];
  feedback: string;
  concepts_hit: string[];
  concepts_missed: string[];
  mistakes: string;
}

export interface ExamResult {
  score: number;
  max_score: number;
  percentage: number;
  per_question: ExamResultQuestion[];
  topic_breakdown: { topic: string; earned: number; total: number; percentage: number }[];
  summary: string;
  weak_topics: string[];
  strong_topics: string[];
  recommended_revision: string[];
  grading_note: string;
}

export interface Exam {
  id: number;
  subject_id: number | null;
  title: string;
  mode: "EXAM" | "PRACTICE";
  difficulty: Difficulty;
  duration_minutes: number;
  total_marks: number;
  status: "READY" | "SUBMITTED";
  score: number;
  max_score: number;
  created_at: string;
  submitted_at: string | null;
  question_count: number;
  percentage: number;
  paper?: { questions: ExamQuestion[]; instructions: string };
  answers?: Record<string, string | number>;
  result?: ExamResult;
  config?: Record<string, unknown>;
  time_spent_seconds?: number;
}

export interface Note {
  id: number;
  subject_id: number | null;
  topic_id: number | null;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface MindNode {
  name: string;
  note: string;
  importance: Importance;
  children: MindNode[];
}

export interface MindMap {
  id: number;
  subject_id: number | null;
  topic_id: number | null;
  title: string;
  payload: { root: MindNode; model?: string };
  created_at: string;
  updated_at: string;
  root_name?: string;
  branch_count?: number;
}

export interface DashboardData {
  totals: {
    materials: number;
    subjects: number;
    topics: number;
    high_priority: number;
    completed: number;
    in_progress: number;
    progress: number;
    study_minutes: number;
    exams_taken: number;
    average_score: number;
  };
  upcoming_exams: { subject_id: number; subject: string; date: string; days_left: number; color: string }[];
  today_sessions: {
    id: number;
    title: string;
    kind: SessionKind;
    minutes: number;
    status: string;
    topic_id: number | null;
    topic_name?: string;
    detail: string;
  }[];
  plan_id: number | null;
  continue_learning: {
    id: number;
    name: string;
    subject_id: number;
    subject_name: string;
    importance: Importance;
    status: TopicStatus;
    progress: number;
  }[];
  weekly_study: { date: string; label: string; minutes: number }[];
  recent_materials: { id: number; name: string; kind: string; subject_id: number; pages: number; created_at: string; char_count: number }[];
  recent_exams: { id: number; title: string; score: number; max_score: number; percentage: number; submitted_at: string | null }[];
  subjects: {
    id: number;
    name: string;
    color: string;
    exam_date: string | null;
    topic_count: number;
    completed: number;
    in_progress: number;
    high_priority: number;
    progress: number;
    mastery: number;
    materials: number;
  }[];
}

export interface AnalyticsData {
  subjects: DashboardData["subjects"];
  priority_counts: Record<Importance, number>;
  status_counts: Record<TopicStatus, number>;
  weekly_study: { date: string; label: string; minutes: number }[];
  study_by_kind: { kind: string; minutes: number }[];
  exam_trend: { id: number; title: string; subject_id: number | null; percentage: number; score: number; max_score: number; date: string }[];
  weak_topics: { topic: string; exam: string; percentage: number }[];
  strong_topics: { topic: string; exam: string; percentage: number }[];
  low_mastery_topics: { id: number; name: string; subject_id: number; mastery: number; importance: Importance }[];
  totals: { study_minutes: number; topics: number; completed: number; exams: number; average_score: number };
}

export interface SimulationMeta {
  id: string;
  title: string;
  blurb: string;
  tags?: string;
  lab: string;
}

export interface DesignSpec {
  title: string;
  subtitle: string;
  theme: string;
  kind: string;
  sections: { heading: string; bullets: string[] }[];
  key_terms: { term: string; definition: string }[];
  flashcards: { front: string; back: string }[];
  slides: { title: string; bullets: string[]; notes: string }[];
  footer: string;
  topic?: string;
  subject?: string;
}
