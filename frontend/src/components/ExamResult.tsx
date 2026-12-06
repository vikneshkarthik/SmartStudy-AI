import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Target, TrendingUp, XCircle } from "lucide-react";
import type { Exam } from "../lib/types";
import { Badge, Button, Card, Progress, SectionHeader } from "./ui";
import { cn, formatDate } from "../lib/utils";

export function ExamResult({ exam, onRetake }: { exam: Exam; onRetake?: () => void }) {
  const result = exam.result;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (!result) return null;

  return (
    <div className="space-y-4">
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-20 -right-10 h-52 w-52 rounded-full bg-brand/15 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="eyebrow mb-1">Result · {exam.mode === "PRACTICE" ? "Practice mode" : "Timed examination"}</div>
            <h2 className="text-xl font-bold tracking-tight text-ink">{exam.title}</h2>
            <p className="mt-1 text-[11px] text-muted">
              Submitted {formatDate(exam.submitted_at)} · {exam.paper?.questions.length ?? 0} questions · {Math.round((exam.time_spent_seconds ?? 0) / 60)} minutes spent
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {result.weak_topics.slice(0, 4).map((topic) => (
                <Badge key={topic} tone="border-danger/30 bg-danger/10 text-danger">{topic}</Badge>
              ))}
              {result.strong_topics.slice(0, 3).map((topic) => (
                <Badge key={topic} tone="border-success/30 bg-success/10 text-success">{topic}</Badge>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[30px] leading-none font-bold tracking-tight text-ink">{result.percentage}%</div>
              <div className="text-[10px] text-muted">{result.score} / {result.max_score} marks</div>
            </div>
            <div className="w-28">
              <Progress value={result.percentage} tone={result.percentage >= 60 ? "bg-success" : "bg-danger"} />
              <div className="mt-1 text-right text-[9px] text-muted">{result.percentage >= 60 ? "passing range" : "needs revision"}</div>
            </div>
          </div>
        </div>
        {result.summary ? <p className="relative mt-3 rounded-xl border border-line bg-card2/40 p-3 text-[11.5px] leading-relaxed text-ink/85">{result.summary}</p> : null}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <SectionHeader title="Topic breakdown" subtitle="Where the marks came from" icon={<Target size={15} />} />
          <div className="space-y-2">
            {result.topic_breakdown.map((item) => (
              <div key={item.topic}>
                <div className="mb-0.5 flex items-center justify-between text-[10.5px]">
                  <span className="truncate pr-2 text-ink/85">{item.topic}</span>
                  <span className="shrink-0 text-muted">{item.earned}/{item.total} ({item.percentage}%)</span>
                </div>
                <Progress value={item.percentage} tone={item.percentage >= 60 ? "bg-success" : item.percentage >= 35 ? "bg-warn" : "bg-danger"} />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionHeader title="Recommended revision" icon={<TrendingUp size={15} />} />
          <ul className="space-y-1.5">
            {result.recommended_revision.length ? result.recommended_revision.map((item, index) => (
              <li key={index} className="flex gap-2 text-[11px] leading-relaxed text-ink/85">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" /> {item}
              </li>
            )) : <li className="text-[11px] text-muted">Revise the topics listed as weak.</li>}
          </ul>
          {onRetake ? (
            <Button size="sm" variant="soft" className="mt-3 w-full" onClick={onRetake}>Generate another paper</Button>
          ) : null}
        </Card>
      </div>

      <Card>
        <SectionHeader title="Question-wise feedback" subtitle="Model answers, marking points and explanations" icon={<CheckCircle2 size={15} />} />
        <div className="space-y-1.5">
          {result.per_question.map((question, index) => {
            const isOpen = open[question.id] ?? false;
            const perfect = question.awarded >= question.marks;
            return (
              <div key={question.id} className="overflow-hidden rounded-xl border border-line">
                <button
                  onClick={() => setOpen({ ...open, [question.id]: !isOpen })}
                  className="flex w-full items-start gap-2.5 bg-card2/40 px-3 py-2.5 text-left hover:bg-card2"
                >
                  <span
                    className={cn(
                      "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[9px] font-bold",
                      perfect ? "bg-success/15 text-success" : question.awarded > 0 ? "bg-warn/15 text-warn" : "bg-danger/15 text-danger",
                    )}
                  >
                    {question.awarded > 0 ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11.5px] font-medium text-ink">{index + 1}. {question.question}</span>
                    <span className="mt-0.5 block text-[9.5px] text-muted">
                      {question.topic} · {question.awarded} / {question.marks} marks
                    </span>
                  </span>
                  <ChevronDown size={13} className={cn("mt-1 shrink-0 text-muted transition-transform", isOpen && "rotate-180")} />
                </button>
                {isOpen ? (
                  <div className="space-y-2 px-3 py-2.5">
                    {question.type === "mcq" ? (
                      <div className="space-y-1">
                        {question.options.map((option, optionIndex) => (
                          <div
                            key={optionIndex}
                            className={cn(
                              "rounded-lg border px-2 py-1 text-[10.5px]",
                              optionIndex === question.correct_index
                                ? "border-success/40 bg-success/10 text-success"
                                : optionIndex === question.selected
                                  ? "border-danger/40 bg-danger/10 text-danger"
                                  : "border-line text-muted",
                            )}
                          >
                            {option}
                            {optionIndex === question.correct_index ? " ✓ correct" : optionIndex === question.selected ? " ✗ your answer" : ""}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <p className="rounded-lg border border-line bg-card p-2 text-[11px] leading-relaxed text-ink/85">{question.feedback}</p>
                    {question.concepts_missed.length ? (
                      <div className="flex flex-wrap gap-1">
                        {question.concepts_missed.map((concept) => (
                          <Badge key={concept} tone="border-danger/25 bg-danger/10 text-danger">missed: {concept}</Badge>
                        ))}
                      </div>
                    ) : null}
                    {question.model_answer ? (
                      <div className="rounded-lg border border-success/25 bg-success/5 p-2">
                        <div className="mb-0.5 text-[9px] font-bold tracking-wide text-success uppercase">Model answer</div>
                        <p className="text-[11px] leading-relaxed whitespace-pre-wrap text-ink/85">{question.model_answer}</p>
                      </div>
                    ) : null}
                    {question.marking_scheme?.length ? (
                      <div>
                        <div className="mb-1 text-[9px] font-bold tracking-wide text-muted uppercase">Marking points</div>
                        <ul className="space-y-0.5">
                          {question.marking_scheme.map((point, pointIndex) => (
                            <li key={pointIndex} className="flex gap-1.5 text-[10px] text-muted">
                              <span className="text-brand">•</span> {point}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {question.mistakes ? <p className="text-[10px] text-warn">Error: {question.mistakes}</p> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-card2/40 p-2.5">
          <AlertTriangle size={12} className="mt-0.5 shrink-0 text-warn" />
          <p className="text-[10px] leading-relaxed text-muted">{result.grading_note}</p>
        </div>
      </Card>
    </div>
  );
}
