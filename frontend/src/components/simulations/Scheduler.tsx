import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { SimFrame, Stepper } from "./SimFrame";
import type { SimProps } from "./types";

type Process = { id: number; name: string; arrival: number; burst: number };
type Slice = { name: string; start: number; end: number; pid: number };

const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];
const ALGOS = ["FCFS", "SJF", "ROUND ROBIN"] as const;

function schedule(processes: Process[], algo: string, quantum: number): Slice[] {
  const slices: Slice[] = [];
  if (algo === "ROUND ROBIN") {
    const remaining = processes.map((process) => ({ ...process, left: process.burst }));
    let time = Math.min(...remaining.map((process) => process.arrival));
    const queue: typeof remaining = [];
    const pending = [...remaining].sort((a, b) => a.arrival - b.arrival || a.id - b.id);
    let index = 0;
    while (index < pending.length && pending[index].arrival <= time) queue.push(pending[index++]);
    while (queue.length || index < pending.length) {
      if (!queue.length) {
        time = pending[index].arrival;
        while (index < pending.length && pending[index].arrival <= time) queue.push(pending[index++]);
      }
      const current = queue.shift()!;
      const runFor = Math.min(quantum, current.left);
      slices.push({ name: current.name, start: time, end: time + runFor, pid: current.id });
      time += runFor;
      current.left -= runFor;
      while (index < pending.length && pending[index].arrival <= time) queue.push(pending[index++]);
      if (current.left > 0) queue.push(current);
    }
    return slices;
  }

  const remaining = [...processes];
  let time = Math.min(...remaining.map((process) => process.arrival), 0);
  while (remaining.length) {
    const available = remaining.filter((process) => process.arrival <= time);
    if (!available.length) {
      time = Math.min(...remaining.map((process) => process.arrival));
      continue;
    }
    const pick =
      algo === "SJF"
        ? available.reduce((best, item) => (item.burst < best.burst || (item.burst === best.burst && item.arrival < best.arrival) ? item : best), available[0])
        : available.reduce((best, item) => (item.arrival < best.arrival || (item.arrival === best.arrival && item.id < best.id) ? item : best), available[0]);
    slices.push({ name: pick.name, start: time, end: time + pick.burst, pid: pick.id });
    time += pick.burst;
    remaining.splice(remaining.indexOf(pick), 1);
  }
  return slices;
}

export function Scheduler({ onExplain }: SimProps) {
  const [processes, setProcesses] = useState<Process[]>([
    { id: 1, name: "P1", arrival: 0, burst: 6 },
    { id: 2, name: "P2", arrival: 1, burst: 3 },
    { id: 3, name: "P3", arrival: 2, burst: 8 },
    { id: 4, name: "P4", arrival: 4, burst: 2 },
  ]);
  const [algo, setAlgo] = useState<string>("FCFS");
  const [quantum, setQuantum] = useState(3);
  const [step, setStep] = useState(0);

  const slices = useMemo(() => schedule(processes, algo, quantum), [processes, algo, quantum]);
  const total = slices.length ? slices[slices.length - 1].end : 1;
  const active = Math.min(step, Math.max(0, slices.length - 1));

  const metrics = useMemo(
    () =>
      processes.map((process) => {
        const own = slices.filter((slice) => slice.pid === process.id);
        const completion = own.length ? own[own.length - 1].end : 0;
        const turnaround = completion - process.arrival;
        return { ...process, completion, turnaround, waiting: turnaround - process.burst };
      }),
    [processes, slices],
  );
  const avgWaiting = metrics.length ? metrics.reduce((sum, item) => sum + item.waiting, 0) / metrics.length : 0;
  const avgTurnaround = metrics.length ? metrics.reduce((sum, item) => sum + item.turnaround, 0) / metrics.length : 0;

  const reset = () => {
    setProcesses([
      { id: 1, name: "P1", arrival: 0, burst: 6 },
      { id: 2, name: "P2", arrival: 1, burst: 3 },
      { id: 3, name: "P3", arrival: 2, burst: 8 },
      { id: 4, name: "P4", arrival: 4, burst: 2 },
    ]);
    setAlgo("FCFS");
    setQuantum(3);
    setStep(0);
  };

  const update = (id: number, patch: Partial<Process>) => {
    setProcesses((current) => current.map((process) => (process.id === id ? { ...process, ...patch } : process)));
    setStep(0);
  };

  return (
    <SimFrame
      title="CPU scheduling simulator"
      blurb="Edit arrival and burst times, switch algorithms and step through the Gantt chart."
      details={`Algorithm ${algo}${algo === "ROUND ROBIN" ? ` with quantum ${quantum}` : ""}. Processes: ${processes
        .map((process) => `${process.name}(arrival ${process.arrival}, burst ${process.burst})`)
        .join(", ")}. Timeline: ${slices.map((slice) => `${slice.name}[${slice.start}-${slice.end}]`).join(" → ")}. Average waiting time ${avgWaiting.toFixed(2)}, average turnaround ${avgTurnaround.toFixed(2)}, makespan ${total}.`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {ALGOS.map((option) => (
              <button
                key={option}
                onClick={() => {
                  setAlgo(option);
                  setStep(0);
                }}
                className={`rounded-lg border px-2.5 py-1 text-[10.5px] font-semibold ${
                  algo === option ? "border-brand bg-brand text-white" : "border-line bg-card2 text-muted hover:text-ink"
                }`}
              >
                {option}
              </button>
            ))}
            {algo === "ROUND ROBIN" ? (
              <label className="ml-1 flex items-center gap-1.5 text-[10px] text-muted">
                quantum
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={quantum}
                  onChange={(event) => {
                    setQuantum(Math.max(1, Number(event.target.value) || 1));
                    setStep(0);
                  }}
                  className="w-14 rounded-md border border-line bg-card px-1.5 py-0.5 text-[11px] text-ink"
                />
              </label>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <div className="grid grid-cols-[1fr_64px_64px_24px] gap-1.5 text-[9px] font-semibold tracking-wide text-muted uppercase">
              <span>process</span><span>arrival</span><span>burst</span><span />
            </div>
            {processes.map((process) => (
              <div key={process.id} className="grid grid-cols-[1fr_64px_64px_24px] items-center gap-1.5">
                <input value={process.name} onChange={(event) => update(process.id, { name: event.target.value })} className="rounded-md border border-line bg-card px-2 py-1 text-[11px] text-ink" />
                <input type="number" min={0} value={process.arrival} onChange={(event) => update(process.id, { arrival: Math.max(0, Number(event.target.value) || 0) })} className="rounded-md border border-line bg-card px-2 py-1 text-[11px] text-ink" />
                <input type="number" min={1} value={process.burst} onChange={(event) => update(process.id, { burst: Math.max(1, Number(event.target.value) || 1) })} className="rounded-md border border-line bg-card px-2 py-1 text-[11px] text-ink" />
                <button onClick={() => setProcesses((current) => current.filter((item) => item.id !== process.id))} className="rounded p-1 text-muted hover:text-danger">
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
          <button
            onClick={() => setProcesses((current) => [...current, { id: Date.now(), name: `P${current.length + 1}`, arrival: 0, burst: 4 }])}
            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-brand"
          >
            <Plus size={11} /> Add process
          </button>
          <Stepper index={active} total={slices.length} onChange={setStep} />
        </div>
      }
      output={
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <div className="relative min-w-[420px]">
              <div className="flex h-9 overflow-hidden rounded-lg border border-line">
                {slices.map((slice, index) => {
                  const width = ((slice.end - slice.start) / total) * 100;
                  return (
                    <div
                      key={index}
                      className={`flex items-center justify-center border-r border-white/20 text-[9px] font-semibold text-white transition-opacity last:border-r-0 ${index <= active ? "opacity-100" : "opacity-35"}`}
                      style={{ width: `${width}%`, background: COLORS[(slice.pid - 1) % COLORS.length] }}
                      title={`${slice.name}: ${slice.start} → ${slice.end}`}
                    >
                      {width > 7 ? slice.name : ""}
                    </div>
                  );
                })}
              </div>
              <div className="mt-1 flex justify-between text-[9px] text-muted">
                <span>0</span>
                <span>{slices[active]?.start ?? 0}</span>
                <span>{total}</span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[10.5px]">
              <thead className="text-muted">
                <tr>
                  <td className="py-1">Process</td><td>Arrival</td><td>Burst</td><td>Completion</td><td>Turnaround</td><td>Waiting</td>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {metrics.map((item) => (
                  <tr key={item.id} className={item.id === slices[active]?.pid ? "bg-brandsoft/60 text-brand" : "text-ink/80"}>
                    <td className="py-1 font-semibold">{item.name}</td>
                    <td>{item.arrival}</td>
                    <td>{item.burst}</td>
                    <td>{item.completion}</td>
                    <td>{item.turnaround}</td>
                    <td className="font-semibold">{item.waiting}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Avg waiting", value: avgWaiting.toFixed(2) },
              { label: "Avg turnaround", value: avgTurnaround.toFixed(2) },
              { label: "CPU busy", value: `${Math.round((processes.reduce((sum, p) => sum + p.burst, 0) / Math.max(1, total)) * 100)}%` },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-line bg-card2/40 px-2 py-1.5 text-center">
                <div className="text-[8.5px] tracking-wide text-muted uppercase">{item.label}</div>
                <div className="font-mono text-[13px] font-bold text-ink">{item.value}</div>
              </div>
            ))}
          </div>
          <div className="text-[10px] leading-relaxed text-muted">
            Current slice: <span className="font-semibold text-ink">{slices[active]?.name}</span> running from{" "}
            {slices[active]?.start} to {slices[active]?.end}. SJF minimises average waiting time; Round Robin trades
            turnaround for fairness and responsiveness.
          </div>
        </div>
      }
    />
  );
}
