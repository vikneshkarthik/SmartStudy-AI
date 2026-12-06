import { useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { SimFrame } from "./SimFrame";
import type { SimProps } from "./types";

const PHASES = [
  { title: "Restate the idea", prompt: "In one sentence, what is this concept for?", hint: "Focus on the problem it solves, not the definition." },
  { title: "Break it down", prompt: "List the parts or steps involved, in order.", hint: "If you cannot order them, you do not know the mechanism yet." },
  { title: "Apply it", prompt: "Describe a real situation where this appears, with numbers if you can.", hint: "Concrete examples beat abstract descriptions in exams." },
  { title: "Find the limits", prompt: "When does it fail, and what is the trade-off?", hint: "Examiners award marks for limitations." },
  { title: "Exam framing", prompt: "Write the opening line of a 10-mark answer.", hint: "Define, then promise the structure you will follow." },
];

export function ConceptWalkthrough({ onExplain, lessonSteps, topicName }: SimProps) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>(Array(PHASES.length).fill(""));
  const phases = lessonSteps?.length
    ? lessonSteps.slice(0, 5).map((step, position) => ({
        title: step.title,
        prompt: position === 0 ? `Explain "${step.title}" in your own words.` : `What does this step do, and why does it come here?`,
        hint: step.detail.slice(0, 160),
      }))
    : PHASES;
  const filled = answers.filter((answer) => answer.trim().length > 20).length;

  const reset = () => {
    setIndex(0);
    setAnswers(Array(phases.length).fill(""));
  };

  return (
    <SimFrame
      title="Guided concept walkthrough"
      blurb="No single formula fits this topic, so build the understanding in your own words and get feedback."
      details={`Student is working through "${topicName}" using the guided walkthrough. Phase ${index + 1} of ${phases.length}: ${phases[index]?.title}. Completed explanations: ${filled}. Draft notes: ${answers
        .map((answer, position) => (answer.trim() ? `${phases[position]?.title}: ${answer}` : ""))
        .filter(Boolean)
        .join(" | ")}`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1">
            {phases.map((phase, position) => (
              <button
                key={position}
                onClick={() => setIndex(position)}
                className={`rounded-lg border px-2 py-1 text-[9.5px] font-semibold ${
                  position === index ? "border-brand bg-brand text-white" : answers[position].trim() ? "border-success/30 bg-success/10 text-success" : "border-line bg-card text-muted"
                }`}
              >
                {position + 1}. {phase.title}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <button onClick={() => setIndex((value) => Math.max(0, value - 1))} disabled={index === 0} className="btn-ghost px-2 py-1 text-[10.5px]">Previous</button>
            <button onClick={() => setIndex((value) => Math.min(phases.length - 1, value + 1))} className="btn-soft px-2 py-1 text-[10.5px]">
              Next phase <ArrowRight size={11} />
            </button>
          </div>
          <div className="text-[10px] text-muted">{filled} / {phases.length} phases explained</div>
        </div>
      }
      output={
        <div className="space-y-2">
          <div className="rounded-lg border border-line bg-card2/40 p-2.5">
            <div className="text-[11.5px] font-semibold text-ink">{phases[index]?.title}</div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink/85">{phases[index]?.prompt}</p>
            {phases[index]?.hint ? <p className="mt-1 text-[10px] text-muted">Hint: {phases[index].hint}</p> : null}
          </div>
          <textarea
            value={answers[index] ?? ""}
            onChange={(event) => setAnswers((current) => current.map((answer, position) => (position === index ? event.target.value : answer)))}
            rows={4}
            placeholder="Write your explanation here — the AI will critique it when you press Explain."
            className="w-full resize-none rounded-lg border border-line bg-card p-2.5 text-[11px] leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none"
          />
          {answers[index]?.trim().length > 20 ? (
            <div className="flex items-center gap-1.5 text-[10px] text-success">
              <CheckCircle2 size={11} /> Saved for this session. Keep going — exam recall improves with each explanation.
            </div>
          ) : null}
        </div>
      }
    />
  );
}
