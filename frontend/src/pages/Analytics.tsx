import { useEffect, useState } from "react";
import { Activity, AlertTriangle, BarChart3, CheckCircle2, Clock, TrendingUp } from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { AnalyticsData } from "../lib/types";
import { Badge, Card, EmptyState, Progress, SectionHeader, Stat } from "../components/ui";
import { PageHeader } from "../components/Layout";
import { BarChart, Donut, HBars, LineChart } from "../components/Charts";
import { formatMinutes } from "../lib/utils";

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .analytics()
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load analytics"));
  }, []);

  if (error) return <EmptyState icon={<BarChart3 size={18} />} title="Analytics unavailable" description={error} />;
  if (!data) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-24 animate-pulse rounded-2xl bg-card" />
        ))}
      </div>
    );
  }

  if (data.totals.topics === 0) {
    return (
      <div>
        <PageHeader title="Progress Analytics" description="Evidence of what you have learned and where to spend the next hour." />
        <EmptyState
          icon={<BarChart3 size={22} />}
          title="No data to analyse yet"
          description="Analyse your first material, complete topics and take a mock exam — progress, weak areas and study-time trends will appear here."
        />
      </div>
    );
  }

  const weekly = data.weekly_study.slice(-14);
  const studyKinds = data.study_by_kind.map((item) => ({ label: item.kind, value: item.minutes }));

  return (
    <div className="space-y-4">
      <PageHeader title="Progress Analytics" description="Subject-wise progress, mock-exam performance, weak areas and study time — computed from your real activity." />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Syllabus complete" value={`${Math.round((data.totals.completed / Math.max(1, data.totals.topics)) * 100)}%`} hint={`${data.totals.completed} of ${data.totals.topics} topics`} icon={<CheckCircle2 size={13} />} tone="text-success" />
        <Stat label="Study time logged" value={formatMinutes(data.totals.study_minutes)} hint="all sessions and labs" icon={<Clock size={13} />} tone="text-cyan-500" />
        <Stat label="Mock exams" value={data.totals.exams} hint={`avg ${data.totals.average_score}%`} icon={<Activity size={13} />} tone="text-violet-500" />
        <Stat label="High-priority topics" value={data.priority_counts.HIGH ?? 0} hint="flagged by the AI analysis" icon={<AlertTriangle size={13} />} tone="text-danger" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <SectionHeader title="Study time — last 14 days" subtitle="Minutes logged per day" icon={<TrendingUp size={15} />} />
          <LineChart data={weekly.map((day) => ({ label: day.label, value: day.minutes }))} height={190} suffix="m" />
        </Card>

        <Card>
          <SectionHeader title="Topic priority mix" subtitle="Where the marks usually are" icon={<BarChart3 size={15} />} />
          <Donut
            segments={[
              { label: "High", value: data.priority_counts.HIGH ?? 0, color: "#ef4444" },
              { label: "Medium", value: data.priority_counts.MEDIUM ?? 0, color: "#f59e0b" },
              { label: "Low", value: data.priority_counts.LOW ?? 0, color: "#10b981" },
            ]}
          />
          <div className="mt-3 space-y-2 border-t border-line pt-3">
            <div className="mb-1 text-[10px] font-semibold tracking-wide text-muted uppercase">Completion status</div>
            <HBars
              data={[
                { label: "Completed", value: data.status_counts.COMPLETED ?? 0, tone: "#10b981" },
                { label: "In progress", value: data.status_counts.IN_PROGRESS ?? 0, tone: "#6366f1" },
                { label: "Not started", value: data.status_counts.NOT_STARTED ?? 0, tone: "#94a3b8" },
              ]}
            />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <SectionHeader title="Mock exam trend" subtitle="Score percentage per attempt" icon={<Activity size={15} />} />
          {data.exam_trend.length ? (
            <BarChart data={data.exam_trend.map((exam, index) => ({ label: `#${index + 1}`, value: exam.percentage }))} suffix="%" />
          ) : (
            <p className="text-[11px] text-muted">No submitted exams yet.</p>
          )}
          <div className="mt-3 space-y-1.5 border-t border-line pt-2.5">
            {data.exam_trend.slice(-4).reverse().map((exam) => (
              <div key={exam.id} className="flex items-center justify-between text-[10.5px]">
                <span className="truncate pr-2 text-ink/85">{exam.title}</span>
                <span className="shrink-0 text-muted">{exam.score}/{exam.max_score} · {exam.percentage}%</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionHeader title="Study time by activity" subtitle="Minutes per session type" icon={<Clock size={15} />} />
          {studyKinds.length ? (
            <HBars
              data={studyKinds.map((item) => ({
                label: item.label,
                value: item.value,
                tone: item.label === "LEARN" ? "#6366f1" : item.label === "PRACTICAL" ? "#0ea5e9" : item.label === "REVISION" ? "#10b981" : item.label === "EXAM" ? "#ef4444" : "#f59e0b",
              }))}
              suffix="m"
            />
          ) : (
            <p className="text-[11px] text-muted">Start a lesson or lab to log your first study time.</p>
          )}
          <div className="mt-3 rounded-lg border border-line bg-card2/40 p-2.5 text-[10px] leading-relaxed text-muted">
            Aim for a mix: initial learning, hands-on lab work and active-recall revision. Study time alone is not progress —
            mastery and exam scores matter more.
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <SectionHeader title="Subject-wise progress" subtitle="Completion and mastery per subject" icon={<BarChart3 size={15} />} />
          <div className="space-y-3">
            {data.subjects.map((subject) => (
              <div key={subject.id} className="rounded-xl border border-line bg-card2/30 p-2.5">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: subject.color }} />
                    <span className="truncate font-medium text-ink">{subject.name}</span>
                  </span>
                  <span className="shrink-0 text-muted">{subject.completed}/{subject.topic_count} · mastery {subject.mastery}%</span>
                </div>
                <Progress value={subject.progress} />
                <div className="mt-1 flex gap-1">
                  <Badge>{subject.high_priority} high</Badge>
                  <Badge>{subject.in_progress} in progress</Badge>
                  <Badge>{subject.materials} files</Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <SectionHeader title="Weak areas" subtitle="From mock examinations" icon={<AlertTriangle size={15} />} />
            {data.weak_topics.length ? (
              <div className="flex flex-wrap gap-1.5">
                {[...new Set(data.weak_topics.map((topic) => topic.topic))].slice(0, 8).map((topic) => (
                  <Badge key={topic} tone="border-danger/25 bg-danger/10 text-danger">{topic}</Badge>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted">Take a mock exam to surface weak topics.</p>
            )}
            {data.low_mastery_topics.length ? (
              <div className="mt-3 space-y-1.5 border-t border-line pt-2.5">
                <div className="mb-1 text-[9.5px] font-semibold tracking-wide text-muted uppercase">Low mastery</div>
                {data.low_mastery_topics.slice(0, 5).map((topic) => (
                  <div key={topic.id} className="flex items-center justify-between text-[10.5px]">
                    <span className="truncate pr-2 text-ink/85">{topic.name}</span>
                    <span className="shrink-0 text-danger">{topic.mastery}%</span>
                  </div>
                ))}
              </div>
            ) : null}
          </Card>

          <Card>
            <SectionHeader title="Strengths" subtitle="Keep them warm with revision" icon={<CheckCircle2 size={15} />} />
            {data.strong_topics.length ? (
              <div className="flex flex-wrap gap-1.5">
                {[...new Set(data.strong_topics.map((topic) => topic.topic))].slice(0, 8).map((topic) => (
                  <Badge key={topic} tone="border-success/25 bg-success/10 text-success">{topic}</Badge>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted">Strong topics appear after scoring well on an exam.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
