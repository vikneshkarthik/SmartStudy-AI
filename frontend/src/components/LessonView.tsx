import { useState } from "react";
import { ArrowRight, CheckCircle2, Eye, FlaskConical, Lightbulb, ListChecks, NotebookPen, RefreshCw, Workflow } from "lucide-react";
import type { Lesson } from "../lib/types";
import { Badge, Button, Card, SectionHeader } from "./ui";

function Diagram({ diagram }: { diagram: Lesson["diagram"] }) {
  if (!diagram) return null;
  if (diagram.kind === "table" && diagram.rows?.length) {
    return (
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-[11px]">
          <tbody className="divide-y divide-line">
            {diagram.rows.map((row, index) => (
              <tr key={index} className={index === 0 ? "bg-card2 font-semibold text-ink" : "text-ink/85"}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="px-3 py-2">{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (!diagram.nodes?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-card2/40 p-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {diagram.nodes.map((node, index) => (
          <div key={`${node}-${index}`} className="flex items-center gap-2">
            <div className="rounded-lg border border-brand/30 bg-card px-3 py-1.5 text-[11px] font-medium text-ink shadow-sm">{node}</div>
            {index < diagram.nodes.length - 1 ? <ArrowRight size={12} className="text-brand/60" /> : null}
          </div>
        ))}
      </div>
      {diagram.edges?.length ? (
        <div className="mt-3 space-y-1 border-t border-line pt-2">
          {diagram.edges.slice(0, 8).map((edge, index) => (
            <div key={index} className="text-[10px] text-muted">
              <span className="font-medium text-ink/80">{edge.from}</span> → <span className="font-medium text-ink/80">{edge.to}</span>
              {edge.label ? ` (${edge.label})` : ""}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function LessonView({
  lesson,
  onRegenerate,
  onLab,
  onNote,
  onAnswers,
  busy,
}: {
  lesson: Lesson;
  onRegenerate: () => void;
  onLab: () => void;
  onNote: () => void;
  onAnswers: () => void;
  busy?: boolean;
}) {
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [mark, setMark] = useState<"short" | "medium" | "long">("short");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="border-brand/25 bg-brandsoft text-brand">Lesson ready</Badge>
          {lesson.model ? <Badge>{lesson.model}</Badge> : null}
          <Badge>{lesson.steps.length} steps</Badge>
          <Badge>{lesson.real_world_examples.length} real-world examples</Badge>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="ghost" icon={<RefreshCw size={12} />} onClick={onRegenerate} loading={busy}>Regenerate</Button>
          <Button size="sm" variant="ghost" icon={<NotebookPen size={12} />} onClick={onNote}>Save as note</Button>
        </div>
      </div>

      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-16 -right-10 h-40 w-40 rounded-full bg-brand/10 blur-2xl" />
        <div className="relative">
          <div className="eyebrow mb-1.5">01 · Introduction</div>
          <p className="text-[13.5px] leading-7 text-ink/90">{lesson.introduction}</p>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="eyebrow mb-1.5">02 · Beginner explanation</div>
          <p className="text-[13px] leading-7 text-ink/90">{lesson.beginner_explanation}</p>
          {lesson.analogy ? (
            <div className="mt-3 flex gap-2 rounded-xl border border-warn/25 bg-warn/5 p-3">
              <Lightbulb size={15} className="mt-0.5 shrink-0 text-warn" />
              <p className="text-[11.5px] leading-relaxed text-ink/85">
                <span className="font-semibold text-warn">Think of it like: </span>
                {lesson.analogy}
              </p>
            </div>
          ) : null}
        </Card>

        <Card>
          <div className="eyebrow mb-1.5">04 · How it works</div>
          <p className="text-[13px] leading-7 text-ink/90">{lesson.how_it_works}</p>
        </Card>
      </div>

      <Card>
        <SectionHeader title="03 · Step-by-step breakdown" subtitle="Follow the sequence in order" icon={<Workflow size={16} />} />
        <div className="space-y-2.5">
          {lesson.steps.map((step, index) => (
            <div key={index} className="flex gap-3 rounded-xl border border-line bg-card2/40 p-3">
              <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-brand text-[11px] font-bold text-white">{index + 1}</div>
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-ink">{step.title}</div>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{step.detail}</p>
                {step.formula ? <code className="mt-1.5 inline-block rounded-md bg-brandsoft px-2 py-0.5 font-mono text-[10.5px] text-brand">{step.formula}</code> : null}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <SectionHeader title="05 · Practical real-world examples" subtitle="Where this concept actually lives" icon={<FlaskConical size={16} />} />
        <div className="grid gap-2.5 md:grid-cols-2">
          {lesson.real_world_examples.map((example, index) => (
            <div key={index} className="rounded-xl border border-line bg-gradient-to-br from-card2/70 to-transparent p-3">
              <div className="text-[12px] font-semibold text-ink">{example.title}</div>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{example.scenario}</p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink/85">{example.walkthrough}</p>
              {example.numbers ? <div className="mt-1.5 font-mono text-[10px] text-brand">{example.numbers}</div> : null}
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/25 bg-brandsoft/40 p-3">
          <div className="text-[11px] leading-relaxed text-ink/85">
            <span className="font-semibold text-brand">Now try it yourself.</span> The interactive lab for this topic has editable inputs and step-by-step execution.
          </div>
          <Button size="sm" icon={<FlaskConical size={13} />} onClick={onLab}>Open interactive lab</Button>
        </div>
      </Card>

      {lesson.diagram?.nodes?.length || lesson.diagram?.rows?.length ? (
        <Card>
          <SectionHeader title="07 · Visual explanation" subtitle={lesson.diagram.caption} icon={<Eye size={16} />} />
          <Diagram diagram={lesson.diagram} />
        </Card>
      ) : null}

      <Card>
        <SectionHeader title="08 · Understanding checks" subtitle="Answer before revealing — that is what makes it stick" icon={<ListChecks size={16} />} />
        <div className="space-y-2">
          {lesson.checks.map((check, index) => (
            <div key={index} className="rounded-xl border border-line bg-card2/40 p-3">
              <div className="text-[12px] font-medium text-ink">{index + 1}. {check.question}</div>
              {check.hint && !revealed[index] ? <div className="mt-1 text-[10.5px] text-muted">Hint: {check.hint}</div> : null}
              {revealed[index] ? (
                <div className="animate-rise mt-2 flex gap-2 rounded-lg border border-success/25 bg-success/5 p-2.5">
                  <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-success" />
                  <p className="text-[11px] leading-relaxed text-ink/85">{check.answer}</p>
                </div>
              ) : (
                <button onClick={() => setRevealed({ ...revealed, [index]: true })} className="mt-1.5 text-[10.5px] font-semibold text-brand hover:underline">
                  Reveal model answer
                </button>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <SectionHeader
          title="09 · Exam-ready answers"
          subtitle="Written in the length your paper expects"
          icon={<CheckCircle2 size={16} />}
          action={
            <div className="flex gap-1 rounded-lg border border-line bg-card2/60 p-0.5">
              {([
                { id: "short", label: "2m" },
                { id: "medium", label: "5m" },
                { id: "long", label: "10m" },
              ] as const).map((option) => (
                <button
                  key={option.id}
                  onClick={() => setMark(option.id)}
                  className={`rounded-md px-2 py-1 text-[10px] font-semibold ${mark === option.id ? "bg-card text-ink shadow-sm" : "text-muted"}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          }
        />
        <div className="rounded-xl border border-line bg-card2/30 p-3.5">
          <p className="text-[12.5px] leading-7 whitespace-pre-wrap text-ink/90">{lesson.exam_answer[mark] || "No answer generated for this mark band."}</p>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button size="sm" variant="soft" onClick={onAnswers}>Generate 2 / 5 / 10 / 16 mark answers</Button>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <SectionHeader title="Key points to remember" icon={<ListChecks size={15} />} />
          <ul className="space-y-1.5">
            {lesson.key_points.map((point, index) => (
              <li key={index} className="flex gap-2 text-[11.5px] leading-relaxed text-ink/85">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" />
                {point}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <SectionHeader title="Common mistakes" icon={<Lightbulb size={15} />} />
          <ul className="space-y-1.5">
            {lesson.common_mistakes.map((mistake, index) => (
              <li key={index} className="flex gap-2 text-[11.5px] leading-relaxed text-ink/85">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-danger" />
                {mistake}
              </li>
            ))}
          </ul>
          {lesson.definitions.length ? (
            <div className="mt-3 space-y-1 border-t border-line pt-2.5">
              {lesson.definitions.slice(0, 4).map((definition) => (
                <div key={definition.term} className="text-[10.5px] leading-relaxed">
                  <span className="font-semibold text-ink">{definition.term}: </span>
                  <span className="text-muted">{definition.definition}</span>
                </div>
              ))}
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
