import { useEffect, useMemo, useState } from "react";
import { SimFrame, Stepper } from "./SimFrame";
import type { SimProps } from "./types";

const FUNCTIONS = {
  quadratic: { label: "f(x) = (x − 3)² + 2", f: (x: number) => (x - 3) ** 2 + 2, df: (x: number) => 2 * (x - 3), min: 3, range: [-2, 9] },
  quartic: { label: "f(x) = x⁴ − 4x² + 5", f: (x: number) => x ** 4 - 4 * x ** 2 + 5, df: (x: number) => 4 * x ** 3 - 8 * x, min: 1.41, range: [-3, 3] },
  steep: { label: "f(x) = 0.2x² + 4x + 7", f: (x: number) => 0.2 * x ** 2 + 4 * x + 7, df: (x: number) => 0.4 * x + 4, min: -10, range: [-24, 6] },
} as const;

type FunctionKey = keyof typeof FUNCTIONS;

export function GradientDescent({ onExplain }: SimProps) {
  const [fnKey, setFnKey] = useState<FunctionKey>("quadratic");
  const [lr, setLr] = useState(0.1);
  const [start, setStart] = useState(8);
  const [iterations, setIterations] = useState(12);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  const config = FUNCTIONS[fnKey];

  const path = useMemo(() => {
    let x = start;
    const trail: { iteration: number; x: number; cost: number; gradient: number }[] = [{ iteration: 0, x, cost: config.f(x), gradient: config.df(x) }];
    for (let i = 1; i <= iterations; i += 1) {
      const gradient = config.df(x);
      x = x - lr * gradient;
      if (!Number.isFinite(x) || Math.abs(x) > 1e6) {
        trail.push({ iteration: i, x, cost: Number.POSITIVE_INFINITY, gradient });
        break;
      }
      trail.push({ iteration: i, x, cost: config.f(x), gradient });
    }
    return trail;
  }, [fnKey, lr, start, iterations, config]);

  const current = path[Math.min(step, path.length - 1)];
  const diverged = !Number.isFinite(current?.x) || Math.abs(current?.x ?? 0) > 1e5;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setStep((value) => {
        if (value >= path.length - 1) {
          setPlaying(false);
          return value;
        }
        return value + 1;
      });
    }, 480);
    return () => clearInterval(timer);
  }, [playing, path.length]);

  useEffect(() => {
    setStep(0);
    setPlaying(false);
  }, [fnKey, lr, start, iterations]);

  const width = 440;
  const height = 220;
  const pad = 24;
  const [xMin, xMax] = config.range;
  const samples = Array.from({ length: 120 }, (_, index) => {
    const x = xMin + ((xMax - xMin) * index) / 119;
    return { x, y: config.f(x) };
  });
  const yMax = Math.max(...samples.map((sample) => sample.y), 1);
  const yMin = Math.min(...samples.map((sample) => sample.y), 0);
  const scaleX = (x: number) => pad + ((x - xMin) / (xMax - xMin)) * (width - pad * 2);
  const scaleY = (y: number) => height - pad - ((Math.min(yMax, y) - yMin) / (yMax - yMin)) * (height - pad * 2);
  const curve = samples.map((sample, index) => `${index === 0 ? "M" : "L"}${scaleX(sample.x).toFixed(1)},${scaleY(sample.y).toFixed(1)}`).join(" ");

  const reset = () => {
    setFnKey("quadratic");
    setLr(0.1);
    setStart(8);
    setIterations(12);
    setStep(0);
    setPlaying(false);
  };

  return (
    <SimFrame
      title="Gradient descent lab"
      blurb="Tune the learning rate and iterations to watch the optimiser walk down the cost curve."
      details={`Optimising ${config.label} with learning rate ${lr}, start x=${start}, ${iterations} iterations. Current iteration ${current?.iteration}: x=${Number.isFinite(current?.x ?? NaN) ? (current?.x ?? 0).toFixed(4) : "∞"}, gradient=${Number.isFinite(current?.gradient ?? NaN) ? (current?.gradient ?? 0).toFixed(3) : "∞"}, cost=${Number.isFinite(current?.cost ?? NaN) ? (current?.cost ?? 0).toFixed(4) : "∞"}. True minimum near x=${config.min}. ${diverged ? "The run diverged: the learning rate is too large for this curvature." : "The run is converging."}`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(FUNCTIONS) as FunctionKey[]).map((key) => (
              <button
                key={key}
                onClick={() => setFnKey(key)}
                className={`rounded-lg border px-2 py-1 font-mono text-[9.5px] font-semibold ${
                  fnKey === key ? "border-brand bg-brand text-white" : "border-line bg-card2 text-muted hover:text-ink"
                }`}
              >
                {FUNCTIONS[key].label}
              </button>
            ))}
          </div>
          {[
            { label: "Learning rate", value: lr, min: 0.01, max: 1.1, step: 0.01, set: setLr },
            { label: "Start x", value: start, min: config.range[0], max: config.range[1], step: 0.5, set: setStart },
            { label: "Iterations", value: iterations, min: 1, max: 30, step: 1, set: setIterations },
          ].map((control) => (
            <label key={control.label} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-[10.5px] text-muted">{control.label}</span>
              <input type="range" min={control.min} max={control.max} step={control.step} value={control.value} onChange={(event) => control.set(Number(event.target.value))} className="flex-1" />
              <span className="w-9 text-right font-mono text-[10.5px] text-ink">{control.value}</span>
            </label>
          ))}
          <Stepper index={Math.min(step, path.length - 1)} total={path.length} onChange={setStep} playing={playing} onPlay={() => setPlaying((value) => !value)} />
        </div>
      }
      output={
        <div className="space-y-2">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full rounded-lg border border-line bg-card2/30">
            <path d={curve} fill="none" stroke="var(--linestrong)" strokeWidth="2" />
            {path.slice(0, step + 1).map((point, index) => {
              if (!Number.isFinite(point.x) || point.x < xMin || point.x > xMax) return null;
              return (
                <circle key={index} cx={scaleX(point.x)} cy={scaleY(point.cost)} r={index === Math.min(step, path.length - 1) ? 5 : 2.5} fill={index === Math.min(step, path.length - 1) ? "#ef4444" : "var(--brand)"} opacity={0.4 + (0.6 * (index + 1)) / (step + 1)} />
              );
            })}
            <line x1={scaleX(config.min)} x2={scaleX(config.min)} y1={pad} y2={height - pad} stroke="var(--success)" strokeDasharray="3 4" />
            <text x={scaleX(config.min) + 4} y={pad + 8} fontSize="7" fill="var(--success)">minimum ≈ {config.min}</text>
            {current && Number.isFinite(current.x) && current.x >= xMin && current.x <= xMax ? (
              <line x1={scaleX(current.x)} x2={scaleX(current.x)} y1={scaleY(current.cost)} y2={height - pad} stroke="#ef4444" strokeWidth="1" strokeDasharray="2 3" />
            ) : null}
          </svg>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { label: "iteration", value: current?.iteration ?? 0 },
              { label: "x", value: diverged ? "∞" : (current?.x ?? 0).toFixed(3) },
              { label: "cost", value: diverged ? "∞" : (current?.cost ?? 0).toFixed(3) },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-line bg-card2/40 px-1.5 py-1 text-center">
                <div className="text-[8px] tracking-wide text-muted uppercase">{item.label}</div>
                <div className={`font-mono text-[11px] font-bold ${diverged ? "text-danger" : "text-ink"}`}>{item.value}</div>
              </div>
            ))}
          </div>
          <div className={`rounded-lg border p-2 text-[10px] leading-relaxed ${diverged ? "border-danger/30 bg-danger/5 text-danger" : "border-line bg-card2/40 text-muted"}`}>
            {diverged
              ? "The step size exceeds what this curvature can absorb, so each update overshoots and the cost explodes. Lower the learning rate."
              : `Each iteration takes a step proportional to the negative gradient: x ← x − ${lr} · f'(x). A small rate is slow but safe; too large and the run diverges.`}
          </div>
        </div>
      }
    />
  );
}
