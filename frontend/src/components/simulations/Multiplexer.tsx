import { useState } from "react";
import { BitToggle, SimFrame } from "./SimFrame";
import type { SimProps } from "./types";

export function Multiplexer({ onExplain }: SimProps) {
  const [data, setData] = useState([1, 0, 1, 1]);
  const [select, setSelect] = useState(1);

  const output = data[select];
  const selectBits = [(select >> 1) & 1, select & 1];
  const reset = () => {
    setData([1, 0, 1, 1]);
    setSelect(1);
  };

  return (
    <SimFrame
      title="4-to-1 Multiplexer — channel selection"
      blurb="Toggle the data inputs, then change the select lines and watch which channel reaches Y."
      details={`4-to-1 MUX with data inputs D0=${data[0]}, D1=${data[1]}, D2=${data[2]}, D3=${data[3]} and select bits S1S0=${selectBits.join("")} (channel ${select}). Output Y=${output}. The Boolean expression is Y = S1'S0'D0 + S1'S0D1 + S1S0'D2 + S1S0D3.`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[10px] font-semibold tracking-wide text-muted uppercase">Data inputs</span>
            {data.map((bit, index) => (
              <div key={index} className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] text-muted">D{index}</span>
                <BitToggle
                  value={bit}
                  onChange={(value) => {
                    const next = [...data];
                    next[index] = value;
                    setData(next);
                  }}
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold tracking-wide text-muted uppercase">Select</span>
            {[0, 1, 2, 3].map((channel) => (
              <button
                key={channel}
                onClick={() => setSelect(channel)}
                className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                  select === channel ? "border-brand bg-brand text-white" : "border-line bg-card2 text-muted hover:text-ink"
                }`}
              >
                {channel.toString(2).padStart(2, "0")}
              </button>
            ))}
          </div>
        </div>
      }
      output={
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {data.map((bit, index) => (
              <div
                key={index}
                className={`rounded-xl border p-2.5 text-center transition-all ${
                  index === select ? "border-brand bg-brandsoft shadow-sm" : "border-line bg-card2/40 opacity-60"
                }`}
              >
                <div className="font-mono text-[9px] text-muted">D{index}</div>
                <div className={`font-mono text-xl font-bold ${index === select ? "text-brand" : "text-ink/70"}`}>{bit}</div>
                {index === select ? <div className="text-[8.5px] font-semibold tracking-wide text-brand uppercase">selected</div> : <div className="text-[8.5px] text-transparent">—</div>}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-center gap-3 rounded-xl border border-brand/30 bg-brandsoft/50 py-3">
            <span className="font-mono text-[11px] text-muted">S1 S0 = {selectBits.join(" ")}</span>
            <span className="text-muted">→</span>
            <span className="rounded-lg bg-brand px-3 py-1 font-mono text-base font-bold text-white">Y = {output}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-center text-[10.5px]">
              <thead className="text-muted">
                <tr>
                  <td className="py-1">S1</td><td>S0</td><td>Y</td><td className="text-left pl-3">Y =</td>
                </tr>
              </thead>
              <tbody className="font-mono">
                {[0, 1, 2, 3].map((channel) => {
                  const bits = [(channel >> 1) & 1, channel & 1];
                  return (
                    <tr key={channel} className={channel === select ? "bg-brandsoft text-brand" : "text-ink/75"}>
                      <td className="py-1">{bits[0]}</td>
                      <td>{bits[1]}</td>
                      <td>{data[channel]}</td>
                      <td className="pl-3 text-left">D{channel}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] leading-relaxed text-muted">
            A 2ⁿ-to-1 multiplexer needs n select lines. Data routing, bus steering and function generation all use the same
            selection principle: the select word decides which source becomes visible at the output.
          </p>
        </div>
      }
    />
  );
}
