import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  GraduationCap,
  Loader2,
  MessageCircle,
  NotebookPen,
  Search,
  Sparkles,
  Target,
  Timer,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { ExamAnswers, Lesson, SubjectDetail, Topic } from "../lib/types";
import { Badge, Button, Card, EmptyState, ImportanceBadge, SectionHeader, Spinner, StatusBadge, Tabs, useToast } from "../components/ui";
import { LessonView } from "../components/LessonView";
import { Markdown } from "../lib/markdown";
import { cn, formatMinutes } from "../lib/utils";
import { useApp } from "../context/AppContext";

type Tab = "lesson" | "answers" | "ask" | "practice";

const MARKS = [2, 5, 10, 16];

export function Teacher() {
  const { topicId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { setContext, context } = useApp();

  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [subjectId, setSubjectId] = useState<number | null>(context.subjectId);
  const [detail, setDetail] = useState<SubjectDetail | null>(null);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [lessonBusy, setLessonBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("lesson");
  const [search, setSearch] = useState("");

  const [marks, setMarks] = useState<number[]>([2, 5, 10, 16]);
  const [answers, setAnswers] = useState<ExamAnswers | null>(null);
  const [answersBusy, setAnswersBusy] = useState(false);

  const [question, setQuestion] = useState("");
  const [thread, setThread] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [askBusy, setAskBusy] = useState(false);

  const [mastery, setMastery] = useState(0);
  const [researchBusy, setResearchBusy] = useState(false);

  const id = topicId ? Number(topicId) : null;

  useEffect(() => {
    api
      .subjects()
      .then(async (list) => {
        const details = await Promise.all(list.map((subject) => api.subject(subject.id)));
        setSubjects(details);
        if (!subjectId && details.length) setSubjectId(details[0].id);
      })
      .catch(() => toast.push("Could not load your subjects", "error"));
  }, []);

  useEffect(() => {
    if (!subjectId) return;
    api
      .subject(subjectId)
      .then(setDetail)
      .catch(() => setDetail(null));
  }, [subjectId]);

  useEffect(() => {
    if (!id) {
      setTopic(null);
      setLesson(null);
      return;
    }
    setLesson(null);
    setAnswers(null);
    setThread([]);
    setTab("lesson");
    api
      .topic(id)
      .then((data) => {
        setTopic(data);
        setMastery(data.mastery);
        setSubjectId(data.subject_id);
        setContext({ topicId: data.id, topicName: data.name, subjectId: data.subject_id, subjectName: data.subject_name });
        return api.lesson(id);
      })
      .then((response) => setLesson(response.lesson))
      .catch((err) => toast.push(err instanceof ApiError ? err.message : "Could not open the topic", "error"));
  }, [id]);

  const topics = useMemo(() => {
    if (!detail) return [];
    const all = [...detail.modules.flatMap((module) => module.topics), ...detail.unassigned_topics];
    if (!search.trim()) return all;
    const needle = search.toLowerCase();
    return all.filter((item) => item.name.toLowerCase().includes(needle) || item.summary.toLowerCase().includes(needle));
  }, [detail, search]);

  const generateLesson = async (refresh = false) => {
    if (!topic) return;
    setLessonBusy(true);
    try {
      const response = await api.generateLesson(topic.id, refresh);
      setLesson(response.lesson);
      toast.push(refresh ? "Lesson regenerated from your material." : "Lesson built from your material.", "success");
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Lesson generation failed", "error");
    } finally {
      setLessonBusy(false);
    }
  };

  const generateAnswers = async () => {
    if (!topic) return;
    setAnswersBusy(true);
    try {
      const response = await api.answers(topic.id, marks);
      setAnswers(response);
      toast.push("Exam answers generated.", "success");
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not generate answers", "error");
    } finally {
      setAnswersBusy(false);
    }
  };

  const ask = async () => {
    if (!topic || !question.trim() || askBusy) return;
    const text = question.trim();
    setQuestion("");
    setThread((current) => [...current, { role: "user", content: text }]);
    setAskBusy(true);
    try {
      const history = thread.map((item) => ({ role: item.role, content: item.content }));
      const response = await api.ask(topic.id, text, history);
      setThread((current) => [...current, { role: "assistant", content: response.answer }]);
    } catch (err) {
      setThread((current) => [...current, { role: "assistant", content: err instanceof ApiError ? err.message : "The professor is unavailable right now." }]);
    } finally {
      setAskBusy(false);
    }
  };

  const updateImportance = async (importance: Topic["importance"]) => {
    if (!topic) return;
    try {
      const updated = await api.updateTopic(topic.id, { importance });
      setTopic({ ...topic, importance: updated.importance });
      toast.push(`Priority set to ${importance}. Your manual choice overrides the AI estimate.`, "success");
      if (subjectId) api.subject(subjectId).then(setDetail).catch(() => undefined);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not change priority", "error");
    }
  };

  const updateStatus = async (status: Topic["status"]) => {
    if (!topic) return;
    try {
      const updated = await api.updateTopic(topic.id, { status });
      setTopic(updated);
      toast.push(status === "COMPLETED" ? "Marked complete. Progress updated." : "Status updated.", "success");
      if (subjectId) api.subject(subjectId).then(setDetail).catch(() => undefined);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not update status", "error");
    }
  };

  const saveMastery = async () => {
    if (!topic) return;
    try {
      await api.updateTopic(topic.id, { mastery });
      toast.push("Mastery saved.", "success");
    } catch {
      toast.push("Could not save mastery", "error");
    }
  };

  const findSources = async () => {
    if (!topic) return;
    setResearchBusy(true);
    try {
      const response = await api.research(topic.id);
      if (response.warning) toast.push(response.warning, "info");
      else toast.push("Grounded sources attached.", "success");
      const refreshed = await api.topic(topic.id);
      setTopic({ ...topic, source_references: refreshed.source_references });
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Research unavailable", "error");
    } finally {
      setResearchBusy(false);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="card h-fit max-h-[calc(100vh-120px)] overflow-hidden xl:sticky xl:top-[72px]">
        <div className="border-b border-line p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="eyebrow">Topic navigator</span>
            <Badge>{topics.length}</Badge>
          </div>
          <select className="input mb-2 text-xs" value={subjectId ?? ""} onChange={(event) => setSubjectId(Number(event.target.value))}>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>{subject.name}</option>
            ))}
          </select>
          <div className="relative">
            <Search size={13} className="absolute top-2.5 left-2.5 text-muted" />
            <input className="input pl-8 text-xs" placeholder="Search topics" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
        </div>
        <div className="max-h-[calc(100vh-320px)] overflow-y-auto p-2">
          {topics.length === 0 ? (
            <div className="p-3 text-[11px] leading-relaxed text-muted">
              No topics yet. Analyse a document in the Material Analyzer first.
            </div>
          ) : (
            detail?.modules.map((module) => {
              const moduleTopics = topics.filter((item) => item.module_id === module.id);
              if (!moduleTopics.length) return null;
              return (
                <div key={module.id} className="mb-2">
                  <div className="px-2 py-1 text-[9px] font-bold tracking-[0.1em] text-muted/80 uppercase">{module.name}</div>
                  {moduleTopics.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => navigate(`/teacher/${item.id}`)}
                      className={cn(
                        "group mb-0.5 flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition-colors",
                        id === item.id ? "bg-brandsoft" : "hover:bg-card2",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                          item.importance === "HIGH" ? "bg-danger" : item.importance === "MEDIUM" ? "bg-warn" : "bg-success",
                        )}
                      />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-[11.5px] font-medium", id === item.id ? "text-brand" : "text-ink/85")}>{item.name}</span>
                        <span className="block text-[9px] text-muted">{item.status === "COMPLETED" ? "Completed" : formatMinutes(item.recommended_minutes)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              );
            })
          )}
        </div>
      </aside>

      <div className="min-w-0 space-y-4">
        {!topic ? (
          <EmptyState
            icon={<GraduationCap size={22} />}
            title="Choose a topic to start learning"
            description="Pick a topic from the navigator. Every topic becomes a full teaching workspace: sequenced lesson, real-world examples, a working simulation, understanding checks and exam answers."
          />
        ) : (
          <>
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                    <span>{topic.subject_name}</span>
                    {topic.module_name ? <><span>·</span><span>{topic.module_name}</span></> : null}
                  </div>
                  <h1 className="text-[21px] leading-tight font-bold tracking-tight text-ink">{topic.name}</h1>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <ImportanceBadge value={topic.importance} />
                    <StatusBadge value={topic.status} />
                    <Badge><Timer size={10} /> {formatMinutes(topic.recommended_minutes)}</Badge>
                    <Badge>{topic.difficulty}</Badge>
                    {topic.pyq_references.length ? <Badge tone="border-brand/25 bg-brandsoft text-brand"><ClipboardList size={10} /> {topic.pyq_references.length} PYQ</Badge> : null}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="ghost" icon={<FlaskConical size={13} />} onClick={() => navigate(`/lab/${topic.id}`)}>Lab</Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<NotebookPen size={13} />}
                    onClick={async () => {
                      try {
                        await api.noteFromTopic(topic.id);
                        toast.push("Lesson saved to My Notes.", "success");
                      } catch {
                        toast.push("Could not create the note", "error");
                      }
                    }}
                  >
                    Note
                  </Button>
                  <Button size="sm" icon={<Sparkles size={13} />} loading={lessonBusy && !lesson} onClick={() => generateLesson(false)}>
                    {lesson ? "Regenerate" : "Teach me"}
                  </Button>
                </div>
              </div>

              <p className="mt-3 text-[12.5px] leading-relaxed text-ink/85">{topic.summary}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card2/40 px-3 py-2">
                <span className="text-[10px] font-semibold tracking-wide text-muted uppercase">Why it matters</span>
                <span className="min-w-0 flex-1 text-[11px] text-ink/80">{topic.importance_reason || "Importance not yet analysed."}</span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(["NOT_STARTED", "IN_PROGRESS", "COMPLETED"] as const).map((status) => (
                    <button
                      key={status}
                      onClick={() => updateStatus(status)}
                      className={cn(
                        "rounded-lg border px-2.5 py-1 text-[10px] font-semibold transition-colors",
                        topic.status === status ? "border-brand bg-brand text-white" : "border-line bg-card text-muted hover:text-ink",
                      )}
                    >
                      {status.replace("_", " ")}
                    </button>
                  ))}
                </div>
                <span className="h-4 w-px bg-line" />
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[9px] font-semibold tracking-wide text-muted uppercase">Priority</span>
                  {(["HIGH", "MEDIUM", "LOW"] as const).map((level) => (
                    <button
                      key={level}
                      onClick={() => updateImportance(level)}
                      className={cn(
                        "rounded-lg border px-2 py-1 text-[9.5px] font-semibold transition-colors",
                        topic.importance === level
                          ? level === "HIGH"
                            ? "border-danger/40 bg-danger/15 text-danger"
                            : level === "MEDIUM"
                              ? "border-warn/40 bg-warn/15 text-warn"
                              : "border-success/40 bg-success/15 text-success"
                          : "border-line bg-card text-muted hover:text-ink",
                      )}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>
            </Card>

            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { id: "lesson", label: "Lesson", icon: <BookOpen size={12} /> },
                { id: "answers", label: "Exam answers", icon: <ClipboardList size={12} /> },
                { id: "ask", label: "Ask professor", icon: <MessageCircle size={12} /> },
                { id: "practice", label: "Practice & evidence", icon: <Target size={12} /> },
              ]}
            />

            {tab === "lesson" ? (
              lesson ? (
                <LessonView
                  lesson={lesson}
                  busy={lessonBusy}
                  onRegenerate={() => generateLesson(true)}
                  onLab={() => navigate(`/lab/${topic.id}`)}
                  onAnswers={() => {
                    setTab("answers");
                    if (!answers) void generateAnswers();
                  }}
                  onNote={async () => {
                    try {
                      await api.noteFromTopic(topic.id);
                      toast.push("Lesson saved to My Notes.", "success");
                    } catch {
                      toast.push("Could not create the note", "error");
                    }
                  }}
                />
              ) : lessonBusy ? (
                <Card><Spinner label="Building your lesson from the uploaded material — this takes 20–60 seconds…" /></Card>
              ) : (
                <EmptyState
                  icon={<GraduationCap size={20} />}
                  title="Your lesson is not generated yet"
                  description="The AI teacher writes an introduction, beginner explanation, step-by-step mechanism, real-world examples, a visual explanation, understanding checks and exam-ready answers — all grounded in your uploaded material."
                  action={<Button onClick={() => generateLesson(false)} icon={<Sparkles size={14} />}>Teach me this topic</Button>}
                />
              )
            ) : null}

            {tab === "answers" ? (
              <div className="space-y-4">
                <Card>
                  <SectionHeader title="Exam answer generator" subtitle="Choose the mark bands you need" icon={<ClipboardList size={16} />} />
                  <div className="flex flex-wrap items-center gap-2">
                    {MARKS.map((value) => (
                      <button
                        key={value}
                        onClick={() => setMarks((current) => (current.includes(value) ? current.filter((item) => item !== value) : [...current, value].sort((a, b) => a - b)))}
                        className={cn(
                          "rounded-lg border px-3 py-1.5 text-[11px] font-semibold",
                          marks.includes(value) ? "border-brand bg-brand text-white" : "border-line bg-card text-muted",
                        )}
                      >
                        {value} marks
                      </button>
                    ))}
                    <Button size="sm" loading={answersBusy} onClick={generateAnswers} icon={<Sparkles size={12} />}>Generate answers</Button>
                  </div>
                </Card>

                {answers ? (
                  <div className="space-y-3">
                    {answers.questions.map((item, index) => (
                      <Card key={index}>
                        <div className="mb-1.5 flex flex-wrap items-center gap-2">
                          <Badge tone="border-brand/25 bg-brandsoft text-brand">{item.marks} marks</Badge>
                          <span className="text-[12.5px] font-semibold text-ink">{item.question}</span>
                        </div>
                        <p className="text-[12.5px] leading-7 whitespace-pre-wrap text-ink/90">{item.answer}</p>
                      </Card>
                    ))}
                    <div className="grid gap-3 md:grid-cols-2">
                      <Card>
                        <SectionHeader title="Important definitions" icon={<BookOpen size={15} />} />
                        <div className="space-y-1.5">
                          {answers.definitions.map((definition) => (
                            <div key={definition.term} className="text-[11px] leading-relaxed">
                              <span className="font-semibold text-ink">{definition.term}: </span>
                              <span className="text-muted">{definition.definition}</span>
                            </div>
                          ))}
                        </div>
                      </Card>
                      <Card>
                        <SectionHeader title="Frequently asked" icon={<Target size={15} />} />
                        <ul className="space-y-1.5">
                          {answers.frequently_asked.map((item, index) => (
                            <li key={index} className="flex gap-2 text-[11px] leading-relaxed text-ink/85">
                              <ArrowRight size={11} className="mt-1 shrink-0 text-brand" /> {item}
                            </li>
                          ))}
                        </ul>
                        {answers.diagram_advice ? <p className="mt-2 border-t border-line pt-2 text-[10.5px] text-muted">Diagram: {answers.diagram_advice}</p> : null}
                      </Card>
                    </div>
                  </div>
                ) : answersBusy ? (
                  <Card><Spinner label="Writing model answers for your selected mark bands…" /></Card>
                ) : null}
              </div>
            ) : null}

            {tab === "ask" ? (
              <Card>
                <SectionHeader title="Ask your professor" subtitle="Follow-up questions are supported — answers stay grounded in this topic" icon={<MessageCircle size={16} />} />
                <div className="mb-3 max-h-[52vh] space-y-2.5 overflow-y-auto">
                  {thread.length === 0 ? (
                    <div className="rounded-xl border border-line bg-card2/40 p-3 text-[11.5px] leading-relaxed text-muted">
                      Examples: “Why does this happen?”, “Show a numerical example”, “Explain it as if I missed the lecture”, “Turn this into a 10-mark answer”.
                    </div>
                  ) : null}
                  {thread.map((item, index) => (
                    <div key={index} className={cn("rounded-xl px-3 py-2.5", item.role === "user" ? "ml-auto max-w-[85%] bg-brand text-white" : "border border-line bg-card2/40")}>
                      {item.role === "user" ? <p className="text-[12px] whitespace-pre-wrap">{item.content}</p> : <Markdown text={item.content} />}
                    </div>
                  ))}
                  {askBusy ? <div className="flex items-center gap-2 text-[11px] text-muted"><Loader2 size={12} className="animate-spin text-brand" /> Professor is answering…</div> : null}
                </div>
                <div className="flex items-end gap-2 rounded-xl border border-line bg-card2/40 p-2">
                  <textarea
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        void ask();
                      }
                    }}
                    rows={2}
                    placeholder="Ask a question about this topic…"
                    className="flex-1 resize-none bg-transparent px-2 py-1 text-xs text-ink placeholder:text-muted focus:outline-none"
                  />
                  <Button size="sm" loading={askBusy} onClick={ask} disabled={!question.trim()}>Ask</Button>
                </div>
              </Card>
            ) : null}

            {tab === "practice" ? (
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <Card>
                    <SectionHeader title="Mastery check" subtitle="How confident are you now?" icon={<Target size={15} />} />
                    <input type="range" min={0} max={100} step={5} value={mastery} onChange={(event) => setMastery(Number(event.target.value))} className="w-full" />
                    <div className="mt-1 flex items-center justify-between text-[10px] text-muted">
                      <span>Not yet</span>
                      <span className="text-sm font-bold text-ink">{mastery}%</span>
                      <span>Exam ready</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Button size="sm" variant="soft" onClick={saveMastery}>Save mastery</Button>
                      <Button size="sm" variant="ghost" onClick={async () => { await api.logStudy(topic.id, 25); toast.push("25 minutes logged.", "success"); }}>Log 25 min</Button>
                      <Button size="sm" variant="ghost" icon={<FlaskConical size={12} />} onClick={() => navigate(`/lab/${topic.id}`)}>Practice in lab</Button>
                    </div>
                  </Card>

                  <Card>
                    <SectionHeader title="Learning objectives" subtitle="Tick these off as you go" icon={<CheckCircle2 size={15} />} />
                    <ul className="space-y-1.5">
                      {topic.learning_objectives.length ? topic.learning_objectives.map((objective, index) => (
                        <li key={index} className="flex gap-2 text-[11px] leading-relaxed text-ink/85">
                          <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-brand/70" /> {objective}
                        </li>
                      )) : <li className="text-[11px] text-muted">No objectives were extracted for this topic.</li>}
                    </ul>
                    {topic.keywords.length ? (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {topic.keywords.map((keyword) => <Badge key={keyword}>{keyword}</Badge>)}
                      </div>
                    ) : null}
                  </Card>
                </div>

                <Card>
                  <SectionHeader
                    title="Previous-year evidence"
                    subtitle="Only questions that literally appear in your uploaded papers"
                    icon={<ClipboardList size={15} />}
                  />
                  {topic.pyq_references.length ? (
                    <div className="space-y-2">
                      {topic.pyq_references.map((reference, index) => (
                        <div key={index} className="rounded-xl border border-line bg-card2/40 p-2.5">
                          <p className="text-[11.5px] leading-relaxed text-ink/85">“{reference.question}”</p>
                          <div className="mt-1 flex gap-2 text-[9.5px] text-muted">
                            {reference.marks ? <span>{reference.marks} marks</span> : null}
                            {reference.year ? <span>· {reference.year}</span> : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] leading-relaxed text-muted">
                      No matching previous-year question was found. Upload a question paper in the Material Analyzer to attach real evidence — nothing is invented.
                    </p>
                  )}
                </Card>

                <Card>
                  <SectionHeader
                    title="Source references"
                    subtitle="Grounded web results, when available"
                    icon={<BookOpen size={15} />}
                    action={<Button size="sm" variant="ghost" loading={researchBusy} onClick={findSources}>Find sources</Button>}
                  />
                  {topic.source_references.length ? (
                    <div className="space-y-1.5">
                      {topic.source_references.map((source, index) =>
                        source.url ? (
                          <a key={index} href={source.url} target="_blank" rel="noreferrer" className="block truncate rounded-lg border border-line bg-card2/40 px-2.5 py-2 text-[11px] text-brand hover:border-brand/40">
                            {source.title || source.url}
                          </a>
                        ) : (
                          <div key={index} className="text-[10.5px] text-muted">{source.title}</div>
                        ),
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted">No grounded sources attached yet. Research depends on the Gemini Search grounding quota.</p>
                  )}
                </Card>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
