import { useEffect, useState } from "react";
import { SimFrame } from "./SimFrame";
import type { SimProps } from "./types";

export function PacketRoute({ onExplain }: SimProps) {
  const [hops, setHops] = useState(5);
  const [ttl, setTtl] = useState(4);
  const [delay, setDelay] = useState(12);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setPosition((value) => {
        if (value >= hops) {
          setPlaying(false);
          return value;
        }
        return value + 1;
      });
    }, 520);
    return () => clearInterval(timer);
  }, [playing, hops]);

  const dropped = position >= ttl;
  const arrived = position >= hops && !dropped;
  const remaining = Math.max(0, ttl - position);
  const latency = position * delay;
  const reset = () => {
    setHops(5);
    setTtl(4);
    setDelay(12);
    setPosition(0);
    setPlaying(false);
  };

  const path = Array.from({ length: hops + 1 }, (_, index) => index);

  return (
    <SimFrame
      title="Packet routing across a network"
      blurb="Send a packet across routers and watch TTL, latency and delivery change hop by hop."
      details={`Sending one packet across ${hops} routers with TTL ${ttl} and ${delay} ms per link. Packet reached hop ${position} of ${hops}; TTL remaining ${remaining}; accumulated latency ${latency} ms. Status: ${dropped ? "DROPPED — TTL expired before delivery" : arrived ? "DELIVERED to destination" : "in transit"}.`}
      onExplain={onExplain}
      onReset={reset}
      controls={
        <div className="space-y-2.5">
          {[
            { label: "Routers", value: hops, min: 1, max: 8, set: (value: number) => { setHops(value); setPosition(0); } },
            { label: "TTL", value: ttl, min: 1, max: 10, set: (value: number) => { setTtl(value); setPosition(0); } },
            { label: "Link delay (ms)", value: delay, min: 1, max: 60, set: setDelay },
          ].map((control) => (
            <label key={control.label} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-[10.5px] text-muted">{control.label}</span>
              <input type="range" min={control.min} max={control.max} value={control.value} onChange={(event) => control.set(Number(event.target.value))} className="flex-1" />
              <span className="w-7 text-right font-mono text-[10.5px] text-ink">{control.value}</span>
            </label>
          ))}
          <div className="flex gap-1.5">
            <button onClick={() => setPlaying((value) => !value)} className="btn-primary px-2.5 py-1 text-[11px]">
              {playing ? "Pause" : position >= hops || dropped ? "Replay" : "Send packet"}
            </button>
            <button
              onClick={() => {
                setPosition(0);
                setPlaying(false);
              }}
              className="btn-ghost px-2.5 py-1 text-[11px]"
            >
              Reset packet
            </button>
          </div>
        </div>
      }
      output={
        <div className="space-y-3">
          <div className="relative flex items-center justify-between rounded-xl border border-line bg-card2/40 px-3 py-5">
            <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-line" />
            <div className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-brand transition-all duration-500" style={{ left: 12, width: `calc(${(position / Math.max(1, hops)) * 100}% - ${(position / Math.max(1, hops)) * 24}px)` }} />
            {path.map((index) => {
              const isRouter = index > 0 && index < hops;
              const reached = index <= position;
              const isCurrent = index === position;
              return (
                <div key={index} className="relative z-10 flex flex-col items-center gap-1">
                  <div
                    className={`grid h-7 w-7 place-items-center rounded-full border text-[9px] font-bold transition-all ${
                      isCurrent && dropped ? "border-danger bg-danger text-white"
                        : reached ? "border-brand bg-brand text-white"
                          : "border-linestrong bg-card text-muted"
                    }`}
                  >
                    {index === hops ? "💻" : index === 0 ? "S" : `R${index}`}
                  </div>
                  <span className="text-[8px] text-muted">{index === 0 ? "source" : index === hops ? "host" : `hop ${index}`}</span>
                  {isCurrent ? <span className={`absolute -top-4 rounded px-1 py-0.5 text-[7.5px] font-bold ${dropped ? "bg-danger text-white" : "bg-brand text-white"}`}>{dropped ? "TTL=0" : "PKT"}</span> : null}
                </div>
              );
            })}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[10px]">
              <thead className="text-muted">
                <tr><td className="py-1">hop</td><td>device</td><td>TTL left</td><td>latency</td><td>result</td></tr>
              </thead>
              <tbody className="divide-y divide-line font-mono">
                {path.map((index) => {
                  const reached = index <= position;
                  const expired = reached && index >= ttl;
                  return (
                    <tr key={index} className={reached && !expired ? "text-ink/85" : "text-muted/60"}>
                      <td className="py-0.5">{index}</td>
                      <td>{index === 0 ? "source" : index === hops ? "destination" : `router-${index}`}</td>
                      <td>{Math.max(0, ttl - index)}</td>
                      <td>{index * delay} ms</td>
                      <td className={expired ? "text-danger" : reached ? "text-success" : ""}>{expired ? "dropped" : reached ? "forwarded" : "pending"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className={`rounded-lg border p-2.5 text-[10.5px] leading-relaxed ${
            dropped ? "border-danger/30 bg-danger/5 text-danger" : arrived ? "border-success/30 bg-success/5 text-success" : "border-line bg-card2/40 text-muted"
          }`}>
            {dropped
              ? "The packet expired: each router decrements TTL by one, and a TTL of zero discards the packet and sends ICMP time exceeded."
              : arrived
                ? `Delivered in ${hops} hops with ${latency} ms of link latency. Real networks add queueing delay at every router.`
                : "Each hop costs one TTL and one link delay. Send the packet to see the route resolve."}
          </div>
        </div>
      }
    />
  );
}
