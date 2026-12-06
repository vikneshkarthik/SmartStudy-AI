import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { SimFrame } from "./SimFrame";
import type { SimProps } from "./types";

type Point = { x: number; y: number };

const WIDTH = 420;
const HEIGHT = 240;
const PAD = 26;
const X_MAX = 10;
const Y_MAX = 100;

export function Regression({ onExplain }: SimProps) {
  const [points, setPoints] = useState<Point[]>([
    { x: 1, y: 22 },
    { x: 2, y: 31 },
    { x: 3, y: 38 },
    { x: 4, y: 52 },
    { x: 5, y: 55 },
    { x: 6, y: 68 },
    { x: 7, y: 71 },
    { x: 8, y: 86 },
  ]);

  const stats = useMemo(() => {
    const n = points.length;
    if (n < 2) return { slope: 0, intercept: 0, r2: 0, meanX: 0, meanY: 0 };
    const meanX = points.reduce((sum, point) => sum + point.x, 0) / n;
    const meanY = points.reduce((sum, point) => sum + point.y, 0) / n;
    const sxx = points.reduce((sum, point) => sum + (point.x - meanX) ** 2, 0);
    const sxy = points.reduce((sum, point) => sum + (point.x - meanX) * (point.y - meanY), 0);
    const slope = sxx ? sxy / sxx : 0;
    const intercept = meanY - slope * meanX;
    const ssTot = points.reduce((sum, point) => sum + (point.y - meanY) ** 2, 0);
    const ssRes = points.reduce((sum, point) => sum + (point.y - (slope * point.x + intercept)) ** 2, 0);
    return { slope, intercept, r2: ssTot ? 1 - ssRes / ssTot : 0, meanX, meanY };
  }, [points]);

  const scaleX = (value: number) => PAD + (value / X_MAX) * (WIDTH - PAD * 2);
  const scaleY = (value: number) => HEIGHT - PAD - (value / Y_MAX) * (HEIGHT - PAD * 2);

  const lineStart = { x: 0, y: stats.intercept };
  const lineEnd = { x: X_MAX, y: stats.slope * X_MAX + stats.intercept };

  const reset = () => {
    setPoints([
      { x: 1, y: 22 },
      { x: 2, y: 31 },
      { x: 3, y: 38 },
      { x: 4, y: 52 },
      { x: 5, y: 55 },
      { x: 6, y: 68 },
      { x: 7, y: 71 },
      { x: 8, y: 86 },
    ]);
  };

  const addPoint = (event: React.MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * WIDTH;
    const y = ((event.clientY - rect.top) / rect.height) * HEIGHT;
    const dataX = Math.round(((x - PAD) / (WIDTH - PAD * 2)) * X_MAX * 10) / 10;
    const dataY = Math.round(((HEIGHT - PAD - y) / (HEIGHT - PAD * 2)) * Y_MAX);
    if (dataX < 0 || dataX > X_MAX || dataY < 0 || dataY > Y_MAX) return;
    setPoints((current) => [...current, { x: dataX, y: dataY }]);
  };

  return (
    <SimFrame
      title="Least-squares regression explorer"
      blurb="Move the data points — numerically or by clicking the plot — and watch the fitted line respond."
      details={`Dataset of ${points.length} points: ${points.map((point) => `(${point.x}, ${point.y})`).join(", ")}. Least-squares fit y = ${stats.slope.toFixed(3)}x + ${stats.intercept.toFixed(3)}, R² = ${stats.r2.toFixed(4)}, mean x = ${stats.meanX.toFixed(2)}, mean y = ${stats.meanY.toFixed(2)}.`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-2">
          <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
            {points.map((point, index) => (
              <div key={index} className="flex items-center gap-1.5 text-[10.5px]">
                <span className="w-5 text-muted">#{index + 1}</span>
                <label className="flex items-center gap-1">
                  x
                  <input
                    type="number"
                    step={0.5}
                    value={point.x}
                    onChange={(event) => setPoints((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, x: Number(event.target.value) } : item)))}
                    className="w-14 rounded border border-line bg-card px-1 py-0.5 font-mono text-ink"
                  />
                </label>
                <label className="flex items-center gap-1">
                  y
                  <input
                    type="number"
                    value={point.y}
                    onChange={(event) => setPoints((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, y: Number(event.target.value) } : item)))}
                    className="w-16 rounded border border-line bg-card px-1 py-0.5 font-mono text-ink"
                  />
                </label>
                <button onClick={() => setPoints((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="ml-auto rounded p-0.5 text-muted hover:text-danger">
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
          <button onClick={() => setPoints((current) => [...current, { x: 5, y: 50 }])} className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-brand">
            <Plus size={11} /> Add point
          </button>
        </div>
      }
      output={
        <div className="space-y-2">
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full cursor-crosshair rounded-lg border border-line bg-card2/30" onClick={addPoint}>
            {[0, 25, 50, 75, 100].map((tick) => (
              <g key={tick}>
                <line x1={PAD} x2={WIDTH - PAD} y1={scaleY(tick)} y2={scaleY(tick)} stroke="var(--line)" strokeDasharray="3 5" />
                <text x={4} y={scaleY(tick) + 3} fontSize="7" fill="var(--muted)">{tick}</text>
              </g>
            ))}
            {[0, 2, 4, 6, 8, 10].map((tick) => (
              <text key={tick} x={scaleX(tick)} y={HEIGHT - 8} fontSize="7" fill="var(--muted)" textAnchor="middle">{tick}</text>
            ))}
            <line
              x1={scaleX(lineStart.x)}
              y1={scaleY(lineStart.y)}
              x2={scaleX(lineEnd.x)}
              y2={scaleY(lineEnd.y)}
              stroke="var(--brand)"
              strokeWidth="2"
            />
            {points.map((point, index) => (
              <g key={index}>
                <circle cx={scaleX(point.x)} cy={scaleY(point.y)} r="4" fill="var(--brand)" opacity="0.85" />
                <circle cx={scaleX(point.x)} cy={scaleY(point.y)} r="1.6" fill="#fff" />
              </g>
            ))}
          </svg>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { label: "Slope", value: stats.slope.toFixed(3) },
              { label: "Intercept", value: stats.intercept.toFixed(2) },
              { label: "R²", value: stats.r2.toFixed(3) },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-line bg-card2/40 px-1.5 py-1 text-center">
                <div className="text-[8px] tracking-wide text-muted uppercase">{item.label}</div>
                <div className="font-mono text-[11px] font-bold text-ink">{item.value}</div>
              </div>
            ))}
          </div>
          <div className="text-[10px] leading-relaxed text-muted">
            Click anywhere in the plot to add a point. R² near 1 means the line explains most of the variance; drag a point far
            off the line and watch R² fall.
          </div>
        </div>
      }
    />
  );
}
