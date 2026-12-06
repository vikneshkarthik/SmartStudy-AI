import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, ClipboardCheck, Clock, Plus, Sparkles, Trash2 } from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { Exam, SubjectDetail } from "../lib/types";
import { Badge, Button, Card, EmptyState, Field, Progress, SectionHeader, useToast } from "../components/ui";
import { PageHeader } from "../components/Layout";
import { formatDate } from "../lib/utils";

export function ExamPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    subject_id: "" as number | "",
    module_ids: [] as number[],
    difficulty: "MEDIUM",
    duration: 60,
    marks: 50,
    mode: "EXAM" as "EXAM" | "PRACTICE",
  });

  useEffect(() => {
    api
      .subjects()
      .then(async (list) => {
        const details = await Promise.all(list.map((subject) => api.subject(subject.id)));
        setSubjects(details);
        if (details.length) setForm((current) => ({ ...current, subject_id: details[0].id }));
      })
      .catch(() => toast.push("Could not load subjects", "error"));
    api.exams().then(setExams).catch(() => undefined);
  }, []);

  const subject = useMemo(() => subjects.find((item) => item.id === form.subject_id), [subjects, form.subject_id]);

  const generate = async () => {
    if (!form.subject_id) {
      toast.push("Choose a subject first.", "error");
      return;
    }
    setBusy(true);
    try {
      const exam = await api.generateExam({
        subject_id: Number(form.subject_id),
        module_ids: form.module_ids,
        difficulty: form.difficulty,
        duration_minutes: form.duration,
        total_marks: form.marks,
        mode: form.mode,
      });
      toast.push("Question paper generated from your material.", "success");
      navigate(`/exam/${exam.id}`);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not generate the paper", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    try {
      await api.deleteExam(id);
      setExams((current) => current.filter((exam) => exam.id !== id));
      toast.push("Exam attempt deleted.", "success");
    } catch {
      toast.push("Could not delete the attempt", "error");
    }
  };

  return (
    <div>
      <PageHeader
        title="Smart Exam"
        description="Generate a mock paper from your uploaded material, sit it under timed conditions and get concept-level feedback with model answers."
      />

      <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
        <Card>
          <SectionHeader title="Build a paper" subtitle="MCQs, short answers and long answers" icon={<Sparkles size={15} />} />
          <div className="space-y-2.5">
            <Field label="Subject">
              <select
                className="input text-xs"
                value={form.subject_id}
                onChange={(event) => setForm({ ...form, subject_id: event.target.value ? Number(event.target.value) : "", module_ids: [] })}
              >
                <option value="">Select a subject…</option>
                {subjects.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </Field>

            {subject?.modules.length ? (
              <div>
                <span className="label">Modules / units</span>
                <div className="max-h-32 space-y-1 overflow-y-auto rounded-xl border border-line bg-card2/30 p-2">
                  {subject.modules.map((module) => (
                    <label key={module.id} className="flex items-center gap-2 text-[10.5px] text-ink/85">
                      <input
                        type="checkbox"
                        checked={form.module_ids.includes(module.id)}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            module_ids: event.target.checked ? [...current.module_ids, module.id] : current.module_ids.filter((id) => id !== module.id),
                          }))
                        }
                        className="accent-[var(--brand)]"
                      />
                      <span className="truncate">{module.name}</span>
                      <span className="ml-auto text-[9px] text-muted">{module.topics.length}</span>
                    </label>
                  ))}
                </div>
                <span className="mt-1 block text-[9.5px] text-muted">Leave all unchecked to use the whole subject.</span>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <Field label="Difficulty">
                <select className="input text-xs" value={form.difficulty} onChange={(event) => setForm({ ...form, difficulty: event.target.value })}>
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
              </Field>
              <Field label="Duration (min)">
                <input type="number" min={5} max={300} className="input text-xs" value={form.duration} onChange={(event) => setForm({ ...form, duration: Number(event.target.value) || 60 })} />
              </Field>
            </div>

            <Field label="Total marks">
              <div className="flex flex-wrap gap-1.5">
                {[25, 50, 75, 100].map((marks) => (
                  <button
                    key={marks}
                    onClick={() => setForm({ ...form, marks })}
                    className={`rounded-lg border px-2.5 py-1 text-[10.5px] font-semibold ${form.marks === marks ? "border-brand bg-brand text-white" : "border-line bg-card text-muted"}`}
                  >
                    {marks}
                  </button>
                ))}
                <input type="number" min={10} max={200} value={form.marks} onChange={(event) => setForm({ ...form, marks: Number(event.target.value) || 50 })} className="w-16 rounded-lg border border-line bg-card px-2 py-1 text-[10.5px] text-ink" />
              </div>
            </Field>

            <div className="flex gap-1.5">
              {(["EXAM", "PRACTICE"] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setForm({ ...form, mode })}
                  className={`flex-1 rounded-lg border px-2 py-1.5 text-[10.5px] font-semibold ${form.mode === mode ? "border-brand bg-brandsoft text-brand" : "border-line bg-card text-muted"}`}
                >
                  {mode === "EXAM" ? "Timed exam" : "Practice (no timer)"}
                </button>
              ))}
            </div>

            <Button className="w-full" loading={busy} onClick={generate} icon={<ClipboardCheck size={14} />}>Generate question paper</Button>
            <p className="text-[9.5px] leading-relaxed text-muted">
              Papers are generated from your own documents. Descriptive answers are graded against concept coverage and the
              marking scheme, not official university standards.
            </p>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <SectionHeader title="Attempts" subtitle={`${exams.length} papers`} icon={<Clock size={15} />} />
            {exams.length === 0 ? (
              <EmptyState icon={<ClipboardCheck size={18} />} title="No exams yet" description="Generate your first paper to start practising under exam conditions." />
            ) : (
              <div className="space-y-1.5">
                {exams.map((exam) => (
                  <div key={exam.id} className="group flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card2/40 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <Link to={`/exam/${exam.id}`} className="block truncate text-[12px] font-medium text-ink hover:text-brand">{exam.title}</Link>
                      <div className="text-[9.5px] text-muted">
                        {exam.difficulty} · {exam.duration_minutes} min · {exam.question_count} questions · {exam.mode === "PRACTICE" ? "practice" : "timed"}
                        {exam.submitted_at ? ` · submitted ${formatDate(exam.submitted_at)}` : " · not attempted"}
                      </div>
                    </div>
                    {exam.status === "SUBMITTED" ? (
                      <>
                        <div className="w-20"><Progress value={exam.percentage} tone={exam.percentage >= 60 ? "bg-success" : "bg-danger"} /></div>
                        <Badge tone={exam.percentage >= 60 ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger"}>{exam.percentage}%</Badge>
                      </>
                    ) : (
                      <Badge tone="border-brand/25 bg-brandsoft text-brand">ready</Badge>
                    )}
                    <Link to={`/exam/${exam.id}`}>
                      <Button size="sm" variant="ghost">{exam.status === "SUBMITTED" ? "Review" : "Start"}</Button>
                    </Link>
                    <button onClick={() => remove(exam.id)} className="rounded p-1 text-muted opacity-0 group-hover:opacity-100 hover:text-danger">
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <SectionHeader title="Exam conditions guide" icon={<AlertTriangle size={15} />} />
            <ul className="space-y-1.5 text-[11px] leading-relaxed text-muted">
              <li>• Timer runs from the moment you open a timed paper; answers autosave every few seconds.</li>
              <li>• Mark questions for review and revisit them before submitting.</li>
              <li>• MCQs are scored exactly; descriptive answers receive partial credit for concepts hit.</li>
              <li>• Use Practice mode to think without a clock — the same feedback is generated.</li>
            </ul>
            <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-line bg-card2/40 px-2 py-1.5 text-[10px] text-muted">
              <Plus size={11} className="text-brand" /> Tip: sit one paper per module before the real exam.
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
