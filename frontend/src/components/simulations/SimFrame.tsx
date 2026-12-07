import { useState, type ReactNode } from "react";
import { Loader2, RotateCcw, Sparkles } from "lucide-react";
import type { ExplainFn } from "./types";
import { Markdown } from "../../lib/markdown";
import { cn } from "../../lib/utils";

export function SimFrame({
  title,
  blurb,
  details,
  onExplain,
  onReset,
  children,
  controls,
  output,
  footerNote,
}: {
  title: string;
  blurb: string;
  details: string;
  onExplain: ExplainFn;
  onReset: () => void;
  children?: ReactNode;
  controls?: ReactNode;
  output?: ReactNode;
  footerNote?: string;
}) {
  const [explanation, setExplanation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const explain = async () => {
    setBusy(true);
    setError("");
    try {
      const text = await onExplain(details);
      setExplanation(text);
    } catch {
      setError("Could not generate the explanation. Check the AI connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold tracking-tight text-ink">{title}</h3>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{blurb}</p>
        </div>
        <button onClick={onReset} className="btn-ghost px-2.5 py-1.5 text-[11px]">
          <RotateCcw size={12} /> Reset
        </button>
      </div>

      {children}

      {controls ? (
        <div className="rounded-xl border border-line bg-card2/40 p-3">
          <div className="eyebrow mb-2">Controls</div>
          {controls}
        </div>
      ) : null}

      {output ? (
        <div className="rounded-xl border border-line bg-card p-3">
          <div className="eyebrow mb-2">Output</div>
          {output}
        </div>
      ) : null}

      <div className="rounded-xl border border-brand/25 bg-brandsoft/30 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-semibold tracking-wide text-brand uppercase">What happened</div>
            <div className="mt-0.5 text-[11px] leading-relaxed text-ink/80">
              {footerNote || "Run the simulation, then ask the AI to explain the mechanism behind the output."}
            </div>
          </div>
          <button onClick={explain} disabled={busy} className="btn-primary px-2.5 py-1.5 text-[11px]">
            {busy ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            Explain this output
          </button>
        </div>
        {explanation ? (
          <div className={cn("animate-rise mt-2.5 rounded-lg border border-line bg-card p-3")}>
            <Markdown text={explanation} />
          </div>
        ) : null}
        {error ? <div className="mt-2 text-[10.5px] text-danger">{error}</div> : null}
      </div>
    </div>
  );
}

export function BitToggle({ value, onChange, label }: { value: number; onChange: (value: number) => void; label?: string }) {
  return (
    <button
      onClick={() => onChange(value ? 0 : 1)}
      className={cn(
        "grid h-8 w-8 place-items-center rounded-lg border font-mono text-sm font-bold transition-colors",
        value ? "border-brand bg-brand text-white" : "border-line bg-card2 text-muted hover:border-brand/40",
      )}
      title={label}
    >
      {value}
    </button>
  );
}

export function Stepper({
  index,
  total,
  onChange,
  playing,
  onPlay,
}: {
  index: number;
  total: number;
  onChange: (index: number) => void;
  playing?: boolean;
  onPlay?: () => void;
}) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {onPlay ? (
        <button onClick={onPlay} className="btn-soft px-2.5 py-1 text-[11px]">
          {playing ? "Pause" : "Replay"}
        </button>
      ) : null}
      <button onClick={() => onChange(Math.max(0, index - 1))} disabled={index <= 0} className="btn-ghost px-2 py-1 text-[11px]">
        ◀ Prev
      </button>
      <button onClick={() => onChange(Math.min(total - 1, index + 1))} disabled={index >= total - 1} className="btn-ghost px-2 py-1 text-[11px]">
        Next ▶
      </button>
      <div className="ml-1 flex flex-1 items-center gap-2">
        <input
          type="range"
          min={0}
          max={Math.max(0, total - 1)}
          value={index}
          onChange={(event) => onChange(Number(event.target.value))}
          className="min-w-[80px] flex-1"
        />
        <span className="font-mono text-[10px] text-muted">
          step {Math.min(index + 1, total)} / {total}
        </span>
      </div>
    </div>
  );
}
