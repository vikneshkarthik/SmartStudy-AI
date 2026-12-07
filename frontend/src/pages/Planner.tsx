import { useEffect, useMemo, useState } from "react";
import { CalendarRange, Check, CheckCircle2, Clock, RefreshCw, Sparkles, X } from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { StudyPlan, Subject } from "../lib/types";
import { Badge, Button, Card, EmptyState, Field, Progress, SectionHeader, useToast } from "../components/ui";
import { PageHeader } from "../components/Layout";
import { formatDate, formatMinutes, KIND_LABEL, KIND_TONE, todayIso } from "../lib/utils";

export function PlannerPage() {
  const toast = useToast();
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ subject_id: "" as number | "", exam_date: "", daily_hours: 3 });
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "DONE">("ALL");

  const load = () =>
    api
      .plan()
      .then((data) => {
        setPlan(data.plan);
        setNotes(data.plan?.notes ?? []);
      })
      .catch(() => toast.push("Could not load the active plan", "error"))
      .finally(() => setLoading(false));

  useEffect(() => {
    void load();
    api.subjects().then(setSubjects).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (subjects.length && !form.subject_id) setForm((current) => ({ ...current, subject_id: subjects[0].id }));
  }, [subjects]);

  const generate = async (regenerate = false) => {
    if (!plan?.exam_date && !form.exam_date) {
      toast.push("Choose the examination date first.", "error");
      return;
    }
    setBusy(true);
    try {
      const response = await api.generatePlan({
        subject_id: form.subject_id === "" ? null : Number(form.subject_id),
        exam_date: form.exam_date || plan!.exam_date!,
        daily_hours: form.daily_hours,
      });
      setPlan(response.plan);
      setNotes(response.plan.notes);
      toast.push(regenerate ? "Plan regenerated." : "Study plan created.", "success");
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not build the plan", "error");
    } finally {
      setBusy(false);
    }
  };

  const complete = async (id: number) => {
    try {
      await api.completeSession(id);
      setPlan((current) =>
        current ? { ...current, sessions: current.sessions.map((session) => (session.id === id ? { ...session, status: "DONE" } : session)) } : current,
      );
      toast.push("Session complete — progress logged.", "success");
    } catch {
      toast.push("Could not update the session", "error");
    }
  };

  const shift = async (id: number, days: number, currentDate: string) => {
    const date = new Date(`${currentDate}T00:00:00`);
    date.setDate(date.getDate() + days);
    const iso = date.toISOString().slice(0, 10);
    try {
      await api.updateSession(id, { date: iso });
      setPlan((current) =>
        current ? { ...current, sessions: current.sessions.map((session) => (session.id === id ? { ...session, date: iso } : session)) } : current,
      );
    } catch {
      toast.push("Could not move the session", "error");
    }
  };

  const skip = async (id: number) => {
    try {
      await api.updateSession(id, { status: "SKIPPED" });
      setPlan((current) =>
        current ? { ...current, sessions: current.sessions.map((session) => (session.id === id ? { ...session, status: "SKIPPED" } : session)) } : current,
      );
    } catch {
      toast.push("Could not skip the session", "error");
    }
  };

  const grouped = useMemo(() => {
    if (!plan) return [];
    const sessions = plan.sessions.filter((session) => filter === "ALL" || session.status === filter);
    const byDate = new Map<string, StudyPlan["sessions"]>();
    sessions.forEach((session) => {
      const list = byDate.get(session.date) ?? [];
      list.push(session);
      byDate.set(session.date, list);
    });
    return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [plan, filter]);

  const stats = useMemo(() => {
    if (!plan) return { total: 0, done: 0, minutes: 0, remaining: 0 };
    const done = plan.sessions.filter((session) => session.status === "DONE");
    return {
      total: plan.sessions.length,
      done: done.length,
      minutes: plan.sessions.reduce((sum, session) => sum + session.minutes, 0),
      remaining: plan.sessions.filter((session) => session.status === "PENDING").reduce((sum, session) => sum + session.minutes, 0),
    };
  }, [plan]);

  return (
    <div>
      <PageHeader
        title="Smart Study Planner"
        description="A realistic timetable built from your exam date, daily hours and topic priorities — high-priority topics first, with labs, practice and revision blocks."
        actions={
          plan ? (
            <Button variant="ghost" icon={<RefreshCw size={14} />} loading={busy} onClick={() => generate(true)}>
              Regenerate
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <SectionHeader title={plan ? "Adjust the plan" : "Build a plan"} subtitle="Scheduling is deterministic and editable" icon={<CalendarRange size={15} />} />
            <div className="space-y-2.5">
              <Field label="Subject">
                <select className="input text-xs" value={form.subject_id} onChange={(event) => setForm({ ...form, subject_id: event.target.value ? Number(event.target.value) : "" })}>
                  <option value="">All subjects</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>{subject.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Examination date">
                <input type="date" className="input text-xs" value={form.exam_date || plan?.exam_date || ""} onChange={(event) => setForm({ ...form, exam_date: event.target.value })} />
              </Field>
              <Field label="Available study hours per day">
                <input
                  type="number"
                  min={0.5}
                  max={16}
                  step={0.5}
                  className="input text-xs"
                  value={form.daily_hours}
                  onChange={(event) => setForm({ ...form, daily_hours: Number(event.target.value) || 3 })}
                />
              </Field>
              <Button className="w-full" loading={busy} onClick={() => generate(false)} icon={<Sparkles size={13} />}>
                {plan ? "Apply & rebuild" : "Generate study plan"}
              </Button>
              <p className="text-[9.5px] leading-relaxed text-muted">
                Only 80% of each day is scheduled, so a delayed session does not break the plan. Completed topics get quick
                revision blocks instead of full study blocks.
              </p>
            </div>
          </Card>

          {plan ? (
            <Card>
              <SectionHeader title="Plan summary" icon={<Clock size={15} />} />
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted">Sessions complete</span>
                  <span className="font-semibold text-ink">{stats.done}/{stats.total}</span>
                </div>
                <Progress value={stats.total ? (stats.done / stats.total) * 100 : 0} />
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <div className="rounded-lg border border-line bg-card2/40 px-2 py-1.5">
                    <div className="text-[8.5px] tracking-wide text-muted uppercase">Planned</div>
                    <div className="text-[12px] font-bold text-ink">{formatMinutes(stats.minutes)}</div>
                  </div>
                  <div className="rounded-lg border border-line bg-card2/40 px-2 py-1.5">
                    <div className="text-[8.5px] tracking-wide text-muted uppercase">Remaining</div>
                    <div className="text-[12px] font-bold text-ink">{formatMinutes(stats.remaining)}</div>
                  </div>
                </div>
                {notes.map((note, index) => (
                  <p key={index} className="rounded-lg bg-brandsoft/40 px-2 py-1.5 text-[10px] leading-relaxed text-ink/80">{note}</p>
                ))}
              </div>
            </Card>
          ) : null}
        </div>

        {loading ? (
          <Card><div className="h-64 animate-pulse rounded-xl bg-card2" /></Card>
        ) : !plan ? (
          <Card>
            <EmptyState
              icon={<CalendarRange size={22} />}
              title="No study plan yet"
              description="Enter your examination date and available hours. Topics are ordered by priority and difficulty, and each topic gets study, lab, practice and revision blocks."
              action={<Button onClick={() => generate(false)} loading={busy} icon={<Sparkles size={14} />}>Generate my timetable</Button>}
            />
          </Card>
        ) : (
          <Card className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-bold text-ink">{plan.name}</h3>
                <p className="text-[10px] text-muted">
                  {formatDate(plan.start_date)} → {formatDate(plan.exam_date)} · {plan.daily_hours}h/day
                </p>
              </div>
              <div className="flex gap-1 rounded-lg border border-line bg-card2/60 p-0.5">
                {(["ALL", "PENDING", "DONE"] as const).map((option) => (
                  <button
                    key={option}
                    onClick={() => setFilter(option)}
                    className={`rounded-md px-2 py-1 text-[10px] font-semibold ${filter === option ? "bg-card text-ink shadow-sm" : "text-muted"}`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[calc(100vh-260px)] space-y-4 overflow-y-auto pr-1">
              {grouped.map(([day, sessions]) => {
                const isToday = day === todayIso();
                const done = sessions.filter((session) => session.status === "DONE").length;
                return (
                  <div key={day}>
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className={`text-[11.5px] font-semibold ${isToday ? "text-brand" : "text-ink"}`}>
                        {formatDate(day, { weekday: "long", day: "numeric", month: "short" })}
                      </span>
                      {isToday ? <Badge tone="border-brand/30 bg-brandsoft text-brand">Today</Badge> : null}
                      <span className="text-[9px] text-muted">{done}/{sessions.length} done · {sessions.reduce((sum, session) => sum + session.minutes, 0)} min</span>
                    </div>
                    <div className="space-y-1.5">
                      {sessions.map((session) => (
                        <div
                          key={session.id}
                          className={`group flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card2/40 px-2.5 py-2 ${
                            session.status === "DONE" ? "opacity-55" : session.status === "SKIPPED" ? "opacity-40" : ""
                          }`}
                        >
                          <Badge tone={KIND_TONE[session.kind]}>{KIND_LABEL[session.kind]}</Badge>
                          <div className="min-w-0 flex-1">
                            <div className={`truncate text-[11.5px] font-medium text-ink ${session.status === "DONE" ? "line-through" : ""}`}>{session.title}</div>
                            <div className="truncate text-[9px] text-muted">{session.minutes} min · {session.detail}</div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button onClick={() => shift(session.id, -1, session.date)} className="rounded px-1 text-[10px] text-muted hover:text-ink" title="Move earlier">←</button>
                            <button onClick={() => shift(session.id, 1, session.date)} className="rounded px-1 text-[10px] text-muted hover:text-ink" title="Move later">→</button>
                            {session.status === "PENDING" ? (
                              <>
                                <button onClick={() => complete(session.id)} className="rounded-lg bg-success/10 p-1 text-success hover:bg-success/20" title="Mark complete">
                                  <Check size={12} />
                                </button>
                                <button onClick={() => skip(session.id)} className="rounded-lg p-1 text-muted hover:text-danger" title="Skip">
                                  <X size={12} />
                                </button>
                              </>
                            ) : (
                              <CheckCircle2 size={13} className={session.status === "DONE" ? "text-success" : "text-muted"} />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
              {grouped.length === 0 ? <p className="text-[11px] text-muted">No sessions match this filter.</p> : null}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
