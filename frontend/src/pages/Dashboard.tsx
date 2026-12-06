import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Flame,
  GraduationCap,
  Layers,
  Play,
  Sparkles,
  Target,
  TrendingUp,
  Upload,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { DashboardData } from "../lib/types";
import { Badge, Button, EmptyState, Progress, ProgressRing, SectionHeader, Stat, useToast } from "../components/ui";
import { BarChart } from "../components/Charts";
import { useApp } from "../context/AppContext";
import { cn, daysUntil, formatDate, formatMinutes, KIND_LABEL, KIND_TONE } from "../lib/utils";

export function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busySession, setBusySession] = useState<number | null>(null);
  const navigate = useNavigate();
  const { setContext, setChatOpen } = useApp();
  const toast = useToast();

  const load = () => {
    setLoading(true);
    api
      .dashboard()
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the dashboard."))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const openTopic = (topicId: number, subjectId: number, name: string, subjectName: string) => {
    setContext({ topicId, topicName: name, subjectId, subjectName });
    navigate(`/teacher/${topicId}`);
  };

  const completeSession = async (id: number) => {
    setBusySession(id);
    try {
      await api.completeSession(id);
      toast.push("Session logged. Progress updated.", "success");
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not update the session.", "error");
    } finally {
      setBusySession(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="grid gap-4">
        <div className="h-48 animate-pulse rounded-2xl bg-card" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-24 animate-pulse rounded-2xl bg-card" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return <EmptyState icon={<Flame size={18} />} title="Dashboard unavailable" description={error} action={<Button onClick={load}>Retry</Button>} />;
  }

  const totals = data!.totals;
  const upcoming = data!.upcoming_exams[0];
  const nextExamDays = upcoming ? upcoming.days_left : null;

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-3xl border border-line bg-card p-5 sm:p-7">
        <div className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-brand/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brandsoft px-2.5 py-1 text-[10px] font-semibold tracking-wide text-brand">
              <Sparkles size={11} /> Your personal AI professor
            </div>
            <h1 className="text-[26px] leading-tight font-bold tracking-tight text-ink sm:text-[30px]">
              Welcome back. <span className="text-brand">Let&apos;s learn smarter.</span>
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Learn Smarter. Understand Deeper. Score Higher. Upload your college material and I will map the examinable
              topics, teach them with working simulations, and build the revision plan.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Link to="/analyzer">
                <Button icon={<Upload size={14} />}>Upload material</Button>
              </Link>
              <Link to="/teacher">
                <Button variant="ghost" icon={<GraduationCap size={14} />}>
                  Open AI Teacher
                </Button>
              </Link>
              <Button variant="ghost" icon={<Sparkles size={14} />} onClick={() => setChatOpen(true)}>
                Ask a doubt
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-5 rounded-2xl border border-line bg-card2/70 px-4 py-3">
            <ProgressRing value={totals.progress} label="syllabus" />
            <div className="space-y-1.5 text-[11px]">
              <div className="flex items-center gap-2 text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-success" /> {totals.completed} topics completed
              </div>
              <div className="flex items-center gap-2 text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-brand" /> {totals.in_progress} in progress
              </div>
              <div className="flex items-center gap-2 text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-warn" /> {formatMinutes(totals.study_minutes)} logged
              </div>
              {nextExamDays !== null ? (
                <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-danger/10 px-2 py-1 text-[10px] font-semibold text-danger">
                  <CalendarClock size={11} /> {upcoming.subject}: {nextExamDays} day{nextExamDays === 1 ? "" : "s"} left
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Uploaded materials" value={totals.materials} hint="PDF · PPT · PPTX" icon={<FileText size={13} />} />
        <Stat label="Total subjects" value={totals.subjects} hint="across your semester" icon={<BookOpen size={13} />} tone="text-cyan-500" />
        <Stat label="Identified topics" value={totals.topics} hint={`${totals.high_priority} high priority`} icon={<Layers size={13} />} tone="text-violet-500" />
        <Stat label="Completed topics" value={totals.completed} hint={`${totals.progress}% of your syllabus`} icon={<CheckCircle2 size={13} />} tone="text-success" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <section className="card p-5">
            <SectionHeader
              title="Today's study schedule"
              subtitle={data!.plan_id ? "From your active study plan" : "Create a study plan to see today's sessions"}
              icon={<Clock size={16} />}
              action={
                <Link to="/planner" className="text-[11px] font-semibold text-brand hover:underline">
                  Open planner
                </Link>
              }
            />
            {data!.today_sessions.length === 0 ? (
              <EmptyState
                icon={<CalendarClock size={16} />}
                title="Nothing scheduled for today"
                description="Generate a study plan from your exam date and daily hours, and your day will be laid out here."
                action={
                  <Link to="/planner">
                    <Button size="sm" variant="soft">Build my plan</Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-2">
                {data!.today_sessions.map((session) => (
                  <div
                    key={session.id}
                    className={cn(
                      "flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card2/50 px-3 py-2.5",
                      session.status === "DONE" && "opacity-60",
                    )}
                  >
                    <Badge tone={KIND_TONE[session.kind]}>{KIND_LABEL[session.kind]}</Badge>
                    <div className="min-w-0 flex-1">
                      <div className={cn("truncate text-[12.5px] font-medium text-ink", session.status === "DONE" && "line-through")}>
                        {session.title}
                      </div>
                      <div className="truncate text-[10px] text-muted">{session.minutes} min · {session.detail}</div>
                    </div>
                    {session.status !== "DONE" ? (
                      <Button size="sm" variant="ghost" loading={busySession === session.id} onClick={() => completeSession(session.id)}>
                        Done
                      </Button>
                    ) : (
                      <CheckCircle2 size={16} className="text-success" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <SectionHeader
              title="Continue learning"
              subtitle="Pick up where you stopped"
              icon={<Play size={16} />}
              action={
                <Link to="/teacher" className="text-[11px] font-semibold text-brand hover:underline">
                  All topics
                </Link>
              }
            />
            {data!.continue_learning.length === 0 ? (
              <EmptyState
                icon={<GraduationCap size={16} />}
                title="No topics yet"
                description="Upload a PDF or PPTX in Material Analyzer and the AI will build your topic map."
                action={
                  <Link to="/analyzer">
                    <Button size="sm">Analyse my material</Button>
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {data!.continue_learning.map((topic) => (
                  <button
                    key={topic.id}
                    onClick={() => openTopic(topic.id, topic.subject_id, topic.name, topic.subject_name)}
                    className="group flex flex-col gap-1.5 rounded-xl border border-line bg-card2/40 p-3 text-left transition-colors hover:border-brand/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[12px] font-semibold text-ink">{topic.name}</span>
                      <ArrowRight size={13} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                    </div>
                    <div className="truncate text-[10px] text-muted">{topic.subject_name}</div>
                    <div className="flex items-center gap-2">
                      <Progress value={topic.progress} className="flex-1" />
                      <span className={cn("text-[9px] font-bold", topic.importance === "HIGH" ? "text-danger" : "text-muted")}>
                        {topic.importance}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <SectionHeader title="Weekly study time" subtitle="Minutes logged per day" icon={<TrendingUp size={16} />} />
            <BarChart data={data!.weekly_study.map((day) => ({ label: day.label, value: day.minutes }))} suffix="m" />
          </section>
        </div>

        <div className="space-y-4">
          <section className="card p-5">
            <SectionHeader title="Upcoming examinations" icon={<Target size={16} />} />
            {data!.upcoming_exams.length === 0 ? (
              <p className="text-[11.5px] leading-relaxed text-muted">
                Add an exam date to a subject (My Subjects → open subject → edit) and a plan, and the countdown appears here.
              </p>
            ) : (
              <div className="space-y-2">
                {data!.upcoming_exams.map((exam) => (
                  <div key={exam.subject_id} className="rounded-xl border border-line bg-card2/50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="truncate text-[12px] font-semibold text-ink">{exam.subject}</span>
                      <Badge tone={exam.days_left <= 7 ? "border-danger/30 bg-danger/10 text-danger" : "border-line bg-card text-muted"}>
                        {exam.days_left}d
                      </Badge>
                    </div>
                    <div className="mt-1 text-[10px] text-muted">{formatDate(exam.date)}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <SectionHeader title="Subject progress" icon={<BookOpen size={16} />} />
            {data!.subjects.length === 0 ? (
              <p className="text-[11.5px] text-muted">No subjects yet.</p>
            ) : (
              <div className="space-y-3">
                {data!.subjects.map((subject) => (
                  <Link key={subject.id} to={`/subjects/${subject.id}`} className="block group">
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: subject.color }} />
                        <span className="truncate font-medium text-ink group-hover:text-brand">{subject.name}</span>
                      </span>
                      <span className="shrink-0 text-muted">{subject.progress}%</span>
                    </div>
                    <Progress value={subject.progress} />
                    <div className="mt-1 text-[9.5px] text-muted">
                      {subject.completed}/{subject.topic_count} topics · {subject.high_priority} high priority
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <SectionHeader
              title="Recent mock exams"
              icon={<ClipboardCheck size={16} />}
              action={
                <Link to="/exam" className="text-[11px] font-semibold text-brand hover:underline">
                  Take one
                </Link>
              }
            />
            {data!.recent_exams.length === 0 ? (
              <p className="text-[11.5px] text-muted">No attempts yet. Your scores and weak topics will appear here.</p>
            ) : (
              <div className="space-y-2">
                {data!.recent_exams.map((exam) => (
                  <Link key={exam.id} to={`/exam/${exam.id}`} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-card2/50 px-3 py-2 hover:border-brand/40">
                    <div className="min-w-0">
                      <div className="truncate text-[11.5px] font-medium text-ink">{exam.title}</div>
                      <div className="text-[9.5px] text-muted">{formatDate(exam.submitted_at)}</div>
                    </div>
                    <Badge tone={exam.percentage >= 60 ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger"}>
                      {exam.percentage}%
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <SectionHeader
              title="Recent materials"
              icon={<FileText size={16} />}
              action={
                <Link to="/analyzer" className="text-[11px] font-semibold text-brand hover:underline">
                  Upload
                </Link>
              }
            />
            {data!.recent_materials.length === 0 ? (
              <p className="text-[11.5px] text-muted">No documents uploaded yet.</p>
            ) : (
              <div className="space-y-1.5">
                {data!.recent_materials.map((material) => (
                  <div key={material.id} className="flex items-center gap-2 rounded-lg px-1 py-1">
                    <FileText size={13} className="shrink-0 text-brand" />
                    <span className="min-w-0 flex-1 truncate text-[11px] text-ink/85">{material.name}</span>
                    <span className="shrink-0 text-[9px] text-muted uppercase">{material.kind}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
