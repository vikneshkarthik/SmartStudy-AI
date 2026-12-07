import { useEffect, useMemo, useState } from "react";
import { SimFrame, Stepper } from "./SimFrame";
import type { SimProps } from "./types";

type Snapshot = { array: number[]; description: string; compare: number[]; sorted: number[] };

function buildSteps(input: number[], algorithm: string): Snapshot[] {
  const steps: Snapshot[] = [];
  const array = [...input];
  const push = (description: string, compare: number[], sorted: number[]) =>
    steps.push({ array: [...array], description, compare, sorted: [...sorted] });

  push("Initial array", [], []);

  if (algorithm === "Bubble") {
    for (let i = 0; i < array.length - 1; i += 1) {
      for (let j = 0; j < array.length - 1 - i; j += 1) {
        push(`Compare ${array[j]} and ${array[j + 1]}`, [j, j + 1], Array.from({ length: i }, (_, k) => array.length - 1 - k));
        if (array[j] > array[j + 1]) {
          [array[j], array[j + 1]] = [array[j + 1], array[j]];
          push(`Swap → ${array.join(", ")}`, [j, j + 1], Array.from({ length: i }, (_, k) => array.length - 1 - k));
        }
      }
    }
  } else if (algorithm === "Selection") {
    for (let i = 0; i < array.length - 1; i += 1) {
      let min = i;
      for (let j = i + 1; j < array.length; j += 1) {
        push(`Compare ${array[j]} with current minimum ${array[min]}`, [min, j], Array.from({ length: i }, (_, k) => k));
        if (array[j] < array[min]) min = j;
      }
      if (min !== i) {
        [array[i], array[min]] = [array[min], array[i]];
        push(`Place ${array[i]} at index ${i}`, [i, min], Array.from({ length: i + 1 }, (_, k) => k));
      }
    }
  } else if (algorithm === "Insertion") {
    for (let i = 1; i < array.length; i += 1) {
      const key = array[i];
      let j = i - 1;
      push(`Take ${key} into the sorted prefix`, [i], Array.from({ length: i }, (_, k) => k));
      while (j >= 0 && array[j] > key) {
        array[j + 1] = array[j];
        j -= 1;
        push(`${key} shifts left past ${array[j + 1]}`, [j + 1, i], Array.from({ length: i }, (_, k) => k));
      }
      array[j + 1] = key;
      push(`Insert ${key} at index ${j + 1}`, [j + 1], Array.from({ length: i + 1 }, (_, k) => k));
    }
  } else {
    const quick = (low: number, high: number) => {
      if (low >= high) {
        if (low === high) push(`Index ${low} is in final position`, [low], [low]);
        return;
      }
      const pivot = array[high];
      push(`Choose pivot ${pivot} at index ${high}`, [high], []);
      let smaller = low;
      for (let j = low; j < high; j += 1) {
        push(`Compare ${array[j]} with pivot ${pivot}`, [j, high], []);
        if (array[j] < pivot) {
          [array[smaller], array[j]] = [array[j], array[smaller]];
          push(`Move ${array[smaller]} into the left partition`, [smaller, j], []);
          smaller += 1;
        }
      }
      [array[smaller], array[high]] = [array[high], array[smaller]];
      push(`Pivot ${pivot} lands at index ${smaller}`, [smaller], [smaller]);
      quick(low, smaller - 1);
      quick(smaller + 1, high);
    };
    quick(0, array.length - 1);
  }

  push("Array sorted", [], array.map((_, index) => index));
  return steps;
}

export function Sorting({ onExplain }: SimProps) {
  const [text, setText] = useState("42, 17, 93, 8, 61, 25, 74");
  const [algorithm, setAlgorithm] = useState("Bubble");
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  const values = useMemo(
    () =>
      text
        .split(/[,\s]+/)
        .map((item) => Number(item))
        .filter((value) => Number.isFinite(value))
        .slice(0, 12),
    [text],
  );
  const steps = useMemo(() => (values.length ? buildSteps(values, algorithm) : []), [values, algorithm]);
  const current = steps[Math.min(step, Math.max(0, steps.length - 1))];

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setStep((value) => {
        if (value >= steps.length - 1) {
          setPlaying(false);
          return value;
        }
        return value + 1;
      });
    }, 650);
    return () => clearInterval(timer);
  }, [playing, steps.length]);

  useEffect(() => {
    setStep(0);
    setPlaying(false);
  }, [algorithm, text]);

  const max = Math.max(1, ...(current?.array ?? values));
  const comparisons = steps.slice(0, step + 1).filter((item) => item.description.startsWith("Compare")).length;
  const swaps = steps.slice(0, step + 1).filter((item) => item.description.includes("Swap") || item.description.includes("Move") || item.description.includes("Place")).length;

  const reset = () => {
    setText("42, 17, 93, 8, 61, 25, 74");
    setAlgorithm("Bubble");
    setStep(0);
    setPlaying(false);
  };

  return (
    <SimFrame
      title="Sorting algorithm stepper"
      blurb="Edit the array, choose the algorithm and watch every comparison and swap."
      details={`${algorithm} sort on [${values.join(", ")}]. Current array [${(current?.array ?? []).join(", ")}]. Step ${step + 1} of ${steps.length}: ${current?.description}. Comparisons so far ${comparisons}, swaps ${swaps}.`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {["Bubble", "Selection", "Insertion", "Quick"].map((name) => (
              <button
                key={name}
                onClick={() => setAlgorithm(name)}
                className={`rounded-lg border px-2.5 py-1 text-[10.5px] font-semibold ${
                  algorithm === name ? "border-brand bg-brand text-white" : "border-line bg-card2 text-muted hover:text-ink"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
          <input
            className="w-full rounded-lg border border-line bg-card px-2.5 py-1.5 font-mono text-[11px] text-ink"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="8, 3, 5, 1, 9"
          />
          <Stepper index={Math.min(step, Math.max(0, steps.length - 1))} total={steps.length} onChange={setStep} playing={playing} onPlay={() => setPlaying((value) => !value)} />
        </div>
      }
      output={
        <div className="space-y-3">
          <div className="flex h-40 items-end justify-center gap-1.5">
            {(current?.array ?? []).map((value, index) => {
              const isCompare = current?.compare.includes(index);
              const isSorted = current?.sorted.includes(index);
              return (
                <div key={index} className="flex flex-1 flex-col items-center justify-end gap-1">
                  <span className="font-mono text-[9px] text-muted">{value}</span>
                  <div
                    className={`w-full max-w-[44px] rounded-t-md transition-all duration-300 ${
                      isCompare ? "bg-warn" : isSorted ? "bg-success" : "bg-brand/70"
                    }`}
                    style={{ height: `${Math.max(6, (value / max) * 128)}px` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-card2/50 px-2.5 py-1.5">
            <span className="text-[10.5px] text-ink/85">{current?.description}</span>
            <span className="font-mono text-[9.5px] text-muted">comp {comparisons} · swaps {swaps}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            {[
              { label: "Bubble", value: "O(n²)" },
              { label: "Selection", value: "O(n²)" },
              { label: "Quick (avg)", value: "O(n log n)" },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-line bg-card2/40 px-1 py-1">
                <div className="text-[8px] tracking-wide text-muted uppercase">{item.label}</div>
                <div className="font-mono text-[10.5px] font-bold text-ink">{item.value}</div>
              </div>
            ))}
          </div>
        </div>
      }
    />
  );
}
