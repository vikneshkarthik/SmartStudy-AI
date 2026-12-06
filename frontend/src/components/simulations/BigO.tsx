import { useMemo, useState } from "react";
import { SimFrame } from "./SimFrame";
import type { SimProps } from "./types";

const COMPLEXITIES = [
  { key: "O(1)", fn: () => 1, color: "#10b981" },
  { key: "O(log n)", fn: (n: number) => Math.log2(n), color: "#14b8a6" },
  { key: "O(n)", fn: (n: number) => n, color: "#6366f1" },
  { key: "O(n log n)", fn: (n: number) => n * Math.log2(n), color: "#8b5cf6" },
  { key: "O(n²)", fn: (n: number) => n * n, color: "#f59e0b" },
  { key: "O(2ⁿ)", fn: (n: number) => 2 ** n, color: "#ef4444" },
];

export function BigO({ onExplain }: SimProps) {
  const [n, setN] = useState(16);
  const [selected, setSelected] = useState<string[]>(["O(n)", "O(n log n)", "O(n²)"]);

  const rows = useMemo(
    () =>
      COMPLEXITIES.map((complexity) => ({
        ...complexity,
        operations: Math.round(complexity.fn(n)),
        visible: selected.includes(complexity.key),
      })),
    [n, selected],
  );
  const max = Math.max(...rows.filter((row) => row.visible).map((row) => row.operations), 1);
  const reset = () => {
    setN(16);
    setSelected(["O(n)", "O(n log n)", "O(n²)"]);
  };

  return (
    <SimFrame
      title="Big-O growth bench"
      blurb="Grow the input size and compare how many operations each complexity class performs."
      details={`n = ${n}. Operations: ${rows.map((row) => `${row.key} = ${row.operations.toLocaleString()}`).join(", ")}. Ratio between O(n²) and O(n): ${(n * n / Math.max(1, n)).toFixed(1)}×.`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-2.5">
          <label className="flex items-center gap-3">
            <span className="w-16 shrink-0 text-[10.5px] text-muted">input n</span>
            <input type="range" min={2} max={64} value={n} onChange={(event) => setN(Number(event.target.value))} className="flex-1" />
            <span className="w-8 text-right font-mono text-[10.5px] text-ink">{n}</span>
          </label>
          <div className="flex flex-wrap gap-1">
            {COMPLEXITIES.map((complexity) => (
              <button
                key={complexity.key}
                onClick={() =>
                  setSelected((current) =>
                    current.includes(complexity.key) ? current.filter((item) => item !== complexity.key) : [...current, complexity.key],
                  )
                }
                className={`rounded-lg border px-2 py-1 font-mono text-[9.5px] font-semibold ${
                  selected.includes(complexity.key) ? "border-brand bg-brandsoft text-brand" : "border-line bg-card text-muted"
                }`}
              >
                {complexity.key}
              </button>
            ))}
          </div>
        </div>
      }
      output={
        <div className="space-y-3">
          <div className="space-y-1.5">
            {rows.filter((row) => row.visible).map((row) => (
              <div key={row.key}>
                <div className="mb-0.5 flex items-center justify-between font-mono text-[9.5px]">
                  <span className="text-ink/80">{row.key}</span>
                  <span className="text-muted">{row.operations.toLocaleString()} ops</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-card2">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(1, (Math.log2(row.operations + 1) / Math.log2(max + 1)) * 100)}%`, background: row.color }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-[9.5px]">
              <thead className="text-muted"><tr><td className="py-1">class</td><td>n=8</td><td>n=16</td><td>n=32</td></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.filter((row) => row.visible).map((row) => (
                  <tr key={row.key} className="text-ink/80">
                    <td className="py-0.5">{row.key}</td>
                    {[8, 16, 32].map((value) => (
                      <td key={value}>{Math.round(COMPLEXITIES.find((item) => item.key === row.key)!.fn(value)).toLocaleString()}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-[10px] leading-relaxed text-muted">
            Bars use a logarithmic scale so the fast classes stay visible. Doubling n doubles O(n) work, but quadruples O(n²):
            that difference decides which algorithm survives real input sizes.
          </div>
        </div>
      }
    />
  );
}
