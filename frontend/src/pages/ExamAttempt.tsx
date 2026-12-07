import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Clock, Flag, Loader2, Send, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { Exam } from "../lib/types";
import { Badge, Button, Card, EmptyState, Modal, Progress, Spinner, useToast } from "../components/ui";
import { ExamResult } from "../components/ExamResult";
import { cn } from "../lib/utils";

function formatTime(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  const rest = Math.max(0, seconds) % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function ExamAttemptPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const id = Number(examId);

  const [exam, setExam] = useState<Exam | null>(null);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [savedAt, setSavedAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    api
      .exam(id)
      .then((data) => {
        setExam(data);
        if (data.status === "READY") {
          setAnswers(data.answers ?? {});
          setRemaining(data.duration_minutes * 60);
        }
      })
      .catch((err) => toast.push(err instanceof ApiError ? err.message : "Could not load the exam", "error"))
      .finally(() => setLoading(false));
  }, [id]);

  const questions = exam?.paper?.questions ?? [];
  const question = questions[index];
  const elapsed = exam ? exam.duration_minutes * 60 - remaining : 0;
  const answeredCount = questions.filter((item) => {
    const value = answers[item.id];
    return value !== undefined && String(value).trim() !== "";
  }).length;

  const submit = async (auto = false) => {
    if (!exam || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setConfirmOpen(false);
    try {
      const response = await api.submitExam(exam.id, answers, elapsed);
      setExam(response);
      toast.push(auto ? "Time is up — your paper was submitted automatically." : "Paper submitted. Review your feedback below.", "success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      submittedRef.current = false;
      toast.push(err instanceof ApiError ? err.message : "Submission failed — your answers are still saved locally.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!exam || exam.status !== "READY" || exam.mode !== "EXAM") return;
    const timer = setInterval(() => {
      setRemaining((value) => {
        if (value <= 1) {
          clearInterval(timer);
          void submit(true);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [exam?.id, exam?.status, exam?.mode]);

  useEffect(() => {
    if (!exam || exam.status !== "READY") return;
    const timer = setTimeout(async () => {
      setSaving(true);
      try {
        await api.autosaveExam(exam.id, answers, elapsed);
        setSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      } catch {
        /* autosave failures should not interrupt the attempt */
      } finally {
        setSaving(false);
      }
    }, 1400);
    return () => clearTimeout(timer);
  }, [answers, exam?.id, exam?.status]);

  const stats = useMemo(() => {
    const mcq = questions.filter((item) => item.type === "mcq");
    const descriptive = questions.filter((item) => item.type !== "mcq");
    return { mcq: mcq.length, descriptive: descriptive.length };
  }, [questions]);

  if (loading) return <Card><Spinner label="Loading your paper…" /></Card>;
  if (!exam) {
    return <EmptyState icon={<Clock size={18} />} title="Exam not found" description="It may have been deleted." action={<Button onClick={() => navigate("/exam")}>Back to exams</Button>} />;
  }
  if (exam.status === "SUBMITTED") return <ExamResult exam={exam} onRetake={() => navigate("/exam")} />;
  if (!question) return <EmptyState icon={<Clock size={18} />} title="This paper has no questions" description="Try generating a new paper." />;

  const answer = answers[question.id];
  const lowTime = exam.mode === "EXAM" && remaining < 60;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button onClick={() => navigate("/exam")} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted hover:text-ink">
          <ArrowLeft size={13} /> Leave exam
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{exam.mode === "PRACTICE" ? "Practice mode" : "Timed exam"}</Badge>
          <Badge>{stats.mcq} MCQ · {stats.descriptive} written</Badge>
          {exam.mode === "EXAM" ? (
            <span className={cn("inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[12px] font-bold", lowTime ? "border-danger/40 bg-danger/10 text-danger" : "border-line bg-card text-ink")}>
              <Clock size={12} /> {formatTime(remaining)}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1 text-[9.5px] text-muted">
            {saving ? <Loader2 size={10} className="animate-spin" /> : <ShieldCheck size={10} className="text-success" />}
            {saving ? "saving" : savedAt ? `saved ${savedAt}` : "autosave on"}
          </span>
        </div>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-[17px] font-bold tracking-tight text-ink">{exam.title}</h1>
            <p className="mt-0.5 max-w-2xl text-[11px] leading-relaxed text-muted">{exam.paper?.instructions}</p>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-semibold text-ink">{answeredCount} / {questions.length} answered</div>
            <div className="mt-1 w-28"><Progress value={(answeredCount / Math.max(1, questions.length)) * 100} /></div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="border-brand/25 bg-brandsoft text-brand">Q{index + 1} / {questions.length}</Badge>
              <Badge>{question.type === "mcq" ? "Multiple choice" : question.type === "long" ? "Long answer" : "Short answer"}</Badge>
              <Badge>{question.marks} marks</Badge>
              {question.topic ? <Badge>{question.topic}</Badge> : null}
            </div>
            <button
              onClick={() =>
                setMarked((current) => {
                  const next = new Set(current);
                  if (next.has(question.id)) next.delete(question.id);
                  else next.add(question.id);
                  return next;
                })
              }
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold",
                marked.has(question.id) ? "border-warn/40 bg-warn/10 text-warn" : "border-line bg-card text-muted hover:text-ink",
              )}
            >
              <Flag size={11} /> {marked.has(question.id) ? "Marked for review" : "Mark for review"}
            </button>
          </div>

          <p className="mb-3 text-[13.5px] leading-relaxed font-medium text-ink">{question.question}</p>

          {question.type === "mcq" ? (
            <div className="space-y-1.5">
              {question.options.map((option, optionIndex) => {
                const selected = Number(answer) === optionIndex;
                return (
                  <button
                    key={optionIndex}
                    onClick={() => setAnswers((current) => ({ ...current, [question.id]: optionIndex }))}
                    className={cn(
                      "flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[12px] transition-colors",
                      selected ? "border-brand bg-brandsoft text-ink" : "border-line bg-card2/30 text-ink/85 hover:border-brand/40",
                    )}
                  >
                    <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] font-bold", selected ? "border-brand bg-brand text-white" : "border-linestrong text-muted")}>
                      {String.fromCharCode(65 + optionIndex)}
                    </span>
                    <span>{option}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div>
              <textarea
                value={typeof answer === "string" ? answer : ""}
                onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))}
                rows={10}
                placeholder="Structure your answer: definition, mechanism, worked example, diagram description, conclusion."
                className="w-full resize-y rounded-xl border border-line bg-card2/30 p-3 text-[12.5px] leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none"
              />
              <div className="mt-1 flex items-center justify-between text-[9.5px] text-muted">
                <span>{(typeof answer === "string" ? answer : "").trim().split(/\s+/).filter(Boolean).length} words</span>
                <span>Marks are awarded for concepts covered, not wording.</span>
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => setIndex((value) => Math.max(0, value - 1))} icon={<ArrowLeft size={13} />}>Previous</Button>
            <div className="flex gap-1.5">
              {index < questions.length - 1 ? (
                <Button size="sm" onClick={() => setIndex((value) => Math.min(questions.length - 1, value + 1))}>
                  Next <ArrowRight size={13} />
                </Button>
              ) : (
                <Button size="sm" onClick={() => setConfirmOpen(true)} icon={<Send size={13} />}>Submit paper</Button>
              )}
            </div>
          </div>
        </Card>

        <Card className="h-fit p-3.5">
          <div className="mb-2 text-[10px] font-semibold tracking-wide text-muted uppercase">Question palette</div>
          <div className="grid grid-cols-5 gap-1.5">
            {questions.map((item, itemIndex) => {
              const done = answers[item.id] !== undefined && String(answers[item.id]).trim() !== "";
              return (
                <button
                  key={item.id}
                  onClick={() => setIndex(itemIndex)}
                  className={cn(
                    "relative grid h-8 place-items-center rounded-lg border text-[10.5px] font-semibold transition-colors",
                    itemIndex === index ? "border-brand bg-brand text-white" : done ? "border-brand/30 bg-brandsoft text-brand" : "border-line bg-card2/50 text-muted",
                  )}
                >
                  {itemIndex + 1}
                  {marked.has(item.id) ? <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-warn" /> : null}
                </button>
              );
            })}
          </div>
          <div className="mt-3 space-y-1 text-[9.5px] text-muted">
            <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded bg-brand" /> current</div>
            <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded bg-brandsoft ring-1 ring-brand/40" /> answered</div>
            <div className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-warn" /> marked for review</div>
          </div>
          <Button className="mt-3 w-full" size="sm" onClick={() => setConfirmOpen(true)} icon={<Send size={12} />} loading={submitting}>Submit examination</Button>
          <p className="mt-2 text-[9px] leading-relaxed text-muted">
            You can submit with unanswered questions; they are scored zero. Descriptive answers get concept-based partial credit.
          </p>
        </Card>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit this paper?"
        description={`${answeredCount} of ${questions.length} questions answered · ${marked.size} marked for review.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>Keep working</Button>
            <Button loading={submitting} onClick={() => submit(false)} icon={<Check size={14} />}>Submit &amp; grade</Button>
          </>
        }
      >
        <p className="text-[11.5px] leading-relaxed text-muted">
          Grading uses the paper's marking scheme: MCQs are scored exactly, and descriptive answers are evaluated for concept
          coverage by the AI. This is a study estimate, not official university marking.
        </p>
      </Modal>
    </div>
  );
}
