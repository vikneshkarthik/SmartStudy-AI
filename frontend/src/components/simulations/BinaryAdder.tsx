import { useMemo, useState } from "react";
import { BitToggle, SimFrame, Stepper } from "./SimFrame";
import type { SimProps } from "./types";

const BITS = 4;

function toBits(value: number): number[] {
  return Array.from({ length: BITS }, (_, index) => (value >> (BITS - 1 - index)) & 1);
}

export function BinaryAdder({ onExplain }: SimProps) {
  const [a, setA] = useState([1, 0, 1, 1]);
  const [b, setB] = useState([0, 1, 1, 0]);
  const [step, setStep] = useState(0);

  const steps = useMemo(() => {
    const rows: { index: number; a: number; b: number; cin: number; sum: number; cout: number; note: string }[] = [];
    let carry = 0;
    for (let index = BITS - 1; index >= 0; index -= 1) {
      const total = a[index] + b[index] + carry;
      const sum = total % 2;
      const cout = Math.floor(total / 2);
      rows.push({
        index,
        a: a[index],
        b: b[index],
        cin: carry,
        sum,
        cout,
        note: `${a[index]} + ${b[index]} + carry ${carry} = ${total} → sum ${sum}, carry ${cout}`,
      });
      carry = cout;
    }
    return rows;
  }, [a, b]);

  const current = steps[Math.min(step, steps.length - 1)];
  const resultBits = [...steps].reverse().map((row) => row.sum);
  const finalCarry = steps[steps.length - 1]?.cout ?? 0;
  const decimalA = parseInt(a.join(""), 2);
  const decimalB = parseInt(b.join(""), 2);
  const resultValue = parseInt(`${finalCarry}${resultBits.join("")}`, 2);

  const reset = () => {
    setA([1, 0, 1, 1]);
    setB([0, 1, 1, 0]);
    setStep(0);
  };

  return (
    <SimFrame
      title="Binary Adder — carry propagation"
      blurb="Click the bits of A and B, then step through the adder from the least significant bit."
      details={`Adding A=${a.join("")} (${decimalA}) and B=${b.join("")} (${decimalB}) with a 4-bit ripple carry adder. Current bit position ${current?.index ?? 0}: A=${current?.a}, B=${current?.b}, Cin=${current?.cin}, Sum=${current?.sum}, Cout=${current?.cout}. Final result = ${finalCarry}${resultBits.join("")} binary (${resultValue}). Carry chain: ${steps.map((row) => row.cout).join("→")}.`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-3">
          {[
            { label: "A", bits: a, set: setA },
            { label: "B", bits: b, set: setB },
          ].map((row) => (
            <div key={row.label} className="flex items-center gap-2">
              <span className="w-4 font-mono text-xs font-bold text-ink">{row.label}</span>
              {row.bits.map((bit, index) => (
                <BitToggle
                  key={index}
                  value={bit}
                  label={`bit ${BITS - 1 - index}`}
                  onChange={(value) => {
                    const next = [...row.bits];
                    next[index] = value;
                    row.set(next);
                    setStep(0);
                  }}
                />
              ))}
              <span className="ml-1 font-mono text-[10px] text-muted">= {parseInt(row.bits.join(""), 2)}</span>
            </div>
          ))}
          <Stepper index={Math.min(step, steps.length - 1)} total={steps.length} onChange={setStep} />
        </div>
      }
      output={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 font-mono text-sm">
            <span className="text-muted">{a.join("")}</span>
            <span className="text-muted">+</span>
            <span className="text-muted">{b.join("")}</span>
            <span className="text-muted">=</span>
            <span className="rounded-md bg-brand px-2 py-0.5 font-bold text-white">
              {finalCarry}
              {resultBits.join("")}
            </span>
            <span className="text-[10px] text-muted">({resultValue} in decimal)</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-center font-mono text-[11px]">
              <thead>
                <tr className="text-muted">
                  <td className="px-1 py-1 text-left">bit</td>
                  {steps.map((row) => (
                    <td key={row.index} className="px-1 py-1">b{row.index}</td>
                  ))}
                </tr>
              </thead>
              <tbody>
                {["a", "b", "cin", "sum", "cout"].map((key) => (
                  <tr key={key}>
                    <td className="px-1 py-1 text-left text-muted">{key}</td>
                    {steps.map((row, index) => {
                      const active = index === step;
                      const value = row[key as "a" | "b" | "cin" | "sum" | "cout"];
                      return (
                        <td key={row.index} className="px-1 py-1">
                          <span
                            className={`inline-grid h-6 w-6 place-items-center rounded ${active ? "bg-brand text-white" : key === "cout" && value ? "bg-warn/20 text-warn" : "bg-card2 text-ink/80"}`}
                          >
                            {value}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border border-line bg-card2/50 p-2.5 text-[11px] leading-relaxed text-ink/85">
            <span className="font-semibold text-brand">Step {Math.min(step + 1, steps.length)}: </span>
            {current?.note}. {current?.cout ? "A carry moves to the next more significant stage." : "No carry leaves this stage."}
          </div>
          <div className="text-[10px] text-muted">
            Carry look-ahead removes this ripple delay by computing all carries from generate (G = A·B) and propagate (P = A⊕B) signals in parallel.
          </div>
        </div>
      }
    />
  );
}
