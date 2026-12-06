import { useState } from "react";
import { BitToggle, SimFrame } from "./SimFrame";
import type { SimProps } from "./types";

const GATES = {
  AND: { expr: "Y = A · B", fn: (a: number, b: number) => a & b },
  OR: { expr: "Y = A + B", fn: (a: number, b: number) => a | b },
  XOR: { expr: "Y = A ⊕ B", fn: (a: number, b: number) => a ^ b },
  NAND: { expr: "Y = (A · B)'", fn: (a: number, b: number) => (a & b ? 0 : 1) },
  NOR: { expr: "Y = (A + B)'", fn: (a: number, b: number) => (a | b ? 0 : 1) },
  XNOR: { expr: "Y = (A ⊕ B)'", fn: (a: number, b: number) => (a ^ b ? 0 : 1) },
  NOT: { expr: "Y = A'", fn: (a: number, _b: number) => (a ? 0 : 1) },
} as const;

type GateName = keyof typeof GATES;

export function LogicGate({ onExplain }: SimProps) {
  const [gate, setGate] = useState<GateName>("AND");
  const [a, setA] = useState(1);
  const [b, setB] = useState(0);

  const config = GATES[gate];
  const output = config.fn(a, b);
  const reset = () => {
    setGate("AND");
    setA(1);
    setB(0);
  };

  const rows = [0, 1].flatMap((left) => [0, 1].map((right) => ({ left, right, out: config.fn(left, right) })));

  return (
    <SimFrame
      title="Logic gate & truth table explorer"
      blurb="Switch gates and toggle inputs; the truth table highlights the row you are observing."
      details={`Gate ${gate} (${config.expr}) with A=${a}, B=${b} gives Y=${output}. Truth table: ${rows
        .map((row) => `A=${row.left},B=${row.right}→${row.out}`)
        .join("; ")}.`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(GATES) as GateName[]).map((name) => (
              <button
                key={name}
                onClick={() => setGate(name)}
                className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                  gate === name ? "border-brand bg-brand text-white" : "border-line bg-card2 text-muted hover:text-ink"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[10px] text-muted">A</span>
              <BitToggle value={a} onChange={setA} />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[10px] text-muted">B</span>
              <BitToggle value={b} onChange={setB} />
            </div>
          </div>
        </div>
      }
      output={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-line bg-card2/40 py-3">
            <div className="flex flex-col items-center gap-1">
              <span className="font-mono text-[10px] text-muted">A={a}</span>
              <span className="font-mono text-[10px] text-muted">B={b}</span>
            </div>
            <div className="rounded-lg border border-brand/40 bg-brand px-3 py-1.5 font-mono text-xs font-bold text-white">{gate}</div>
            <div className="text-muted">→</div>
            <div className={`rounded-lg px-3 py-1.5 font-mono text-lg font-bold ${output ? "bg-success/15 text-success" : "bg-card2 text-muted"}`}>
              Y={output}
            </div>
          </div>
          <div className="text-center font-mono text-[10.5px] text-muted">{config.expr}</div>
          <table className="w-full text-center text-[10.5px]">
            <thead className="text-muted">
              <tr><td className="py-1">A</td><td>B</td><td>Y</td><td className="text-left pl-3">Observation</td></tr>
            </thead>
            <tbody className="font-mono">
              {rows.map((row) => {
                const active = row.left === a && row.right === b;
                return (
                  <tr key={`${row.left}-${row.right}`} className={active ? "bg-brandsoft text-brand" : "text-ink/75"}>
                    <td className="py-1">{row.left}</td>
                    <td>{row.right}</td>
                    <td className="font-bold">{row.out}</td>
                    <td className="pl-3 text-left text-[9.5px] text-muted">
                      {active ? "current input" : row.out ? "output HIGH" : "output LOW"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-[10px] leading-relaxed text-muted">
            De Morgan's laws let you rewrite NAND/NOR: (A·B)' = A' + B' and (A+B)' = A'·B'. That is why NAND alone can build
            every other gate.
          </p>
        </div>
      }
    />
  );
}
