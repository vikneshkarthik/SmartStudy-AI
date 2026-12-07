import { useMemo, useState } from "react";

export function BarChart({
  data,
  height = 150,
  tone = "var(--brand)",
  suffix = "",
}: {
  data: { label: string; value: number }[];
  height?: number;
  tone?: string;
  suffix?: string;
}) {
  const max = Math.max(1, ...data.map((item) => item.value));
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div className="w-full">
      <div className="flex items-end gap-1.5" style={{ height }}>
        {data.map((item, index) => {
          const ratio = item.value / max;
          return (
            <div
              key={`${item.label}-${index}`}
              className="group relative flex h-full flex-1 flex-col justify-end"
              onMouseEnter={() => setHover(index)}
              onMouseLeave={() => setHover(null)}
            >
              {hover === index ? (
                <div className="absolute -top-6 left-1/2 z-10 -translate-x-1/2 rounded-md border border-line bg-card px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-ink shadow">
                  {item.value}
                  {suffix}
                </div>
              ) : null}
              <div
                className="w-full rounded-t-md transition-all duration-500"
                style={{
                  height: `${Math.max(3, ratio * 100)}%`,
                  background: item.value ? tone : "var(--line)",
                  opacity: hover === null || hover === index ? 1 : 0.55,
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1.5">
        {data.map((item, index) => (
          <div key={`${item.label}-label-${index}`} className="flex-1 truncate text-center text-[9px] text-muted">
            {item.label}
          </div>
        ))}
      </div>
    </div>
  );
}

export function LineChart({
  data,
  height = 160,
  tone = "var(--brand)",
  suffix = "m",
}: {
  data: { label: string; value: number }[];
  height?: number;
  tone?: string;
  suffix?: string;
}) {
  const width = 600;
  const padding = { top: 14, right: 8, bottom: 22, left: 8 };
  const max = Math.max(1, ...data.map((item) => item.value));
  const innerWidth = width - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;
  const points = useMemo(
    () =>
      data.map((item, index) => ({
        x: padding.left + (data.length === 1 ? innerWidth / 2 : (index / (data.length - 1)) * innerWidth),
        y: padding.top + innerHeight - (item.value / max) * innerHeight,
        ...item,
      })),
    [data, innerHeight, innerWidth, max],
  );
  const path = points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const area = `${path} L${points[points.length - 1]?.x ?? 0},${padding.top + innerHeight} L${points[0]?.x ?? 0},${padding.top + innerHeight} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ height }} preserveAspectRatio="none">
      <defs>
        <linearGradient id="lineFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tone} stopOpacity="0.28" />
          <stop offset="100%" stopColor={tone} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75, 1].map((fraction) => (
        <line
          key={fraction}
          x1={padding.left}
          x2={width - padding.right}
          y1={padding.top + innerHeight * (1 - fraction)}
          y2={padding.top + innerHeight * (1 - fraction)}
          stroke="var(--line)"
          strokeDasharray="3 5"
        />
      ))}
      {points.length > 1 ? <path d={area} fill="url(#lineFill)" /> : null}
      <path d={path} fill="none" stroke={tone} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {points.map((point, index) => (
        <g key={index}>
          <circle cx={point.x} cy={point.y} r={3} fill="var(--card)" stroke={tone} strokeWidth="2" />
          {data.length <= 12 ? (
            <text x={point.x} y={height - 6} textAnchor="middle" fill="var(--muted)" fontSize="9">
              {point.label}
            </text>
          ) : null}
        </g>
      ))}
      <text x={width - padding.right} y={padding.top + 8} textAnchor="end" fill="var(--muted)" fontSize="9">
        max {max}
        {suffix}
      </text>
    </svg>
  );
}

export function HBars({ data, suffix = "" }: { data: { label: string; value: number; tone?: string }[]; suffix?: string }) {
  const max = Math.max(1, ...data.map((item) => item.value));
  return (
    <div className="space-y-2.5">
      {data.map((item) => (
        <div key={item.label}>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="truncate pr-2 font-medium text-ink/85">{item.label}</span>
            <span className="shrink-0 text-muted">
              {item.value}
              {suffix}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-card2">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${(item.value / max) * 100}%`, background: item.tone ?? "var(--brand)" }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Donut({ segments, size = 148 }: { segments: { label: string; value: number; color: string }[]; size?: number }) {
  const total = segments.reduce((sum, item) => sum + item.value, 0) || 1;
  const radius = 54;
  const stroke = 14;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="flex items-center gap-4">
      <svg width={size} height={size} viewBox="0 0 140 140" className="-rotate-90">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        {segments.map((segment) => {
          const length = (segment.value / total) * circumference;
          const circle = (
            <circle
              key={segment.label}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={segment.color}
              strokeWidth={stroke}
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
            />
          );
          offset += length;
          return circle;
        })}
      </svg>
      <div className="space-y-1.5">
        {segments.map((segment) => (
          <div key={segment.label} className="flex items-center gap-2 text-[11px]">
            <span className="h-2 w-2 rounded-full" style={{ background: segment.color }} />
            <span className="text-muted">{segment.label}</span>
            <span className="font-semibold text-ink">{segment.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
