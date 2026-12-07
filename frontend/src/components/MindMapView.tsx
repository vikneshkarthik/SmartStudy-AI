import { useEffect, useRef, useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import type { MindNode } from "../lib/types";
import { layoutMindMap, PALETTE } from "../lib/mindmap";

export function MindMapView({
  root,
  collapsed,
  onToggle,
  highlight,
}: {
  root: MindNode;
  collapsed: Set<string>;
  onToggle: (id: string) => void;
  highlight: boolean;
}) {
  const { nodes, edges, width, height } = layoutMindMap(root, collapsed);
  const [zoom, setZoom] = useState(0.9);
  const [pan, setPan] = useState({ x: 24, y: 20 });
  const dragging = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const branchColor = (node: (typeof nodes)[number]) =>
    PALETTE[(node.depth <= 1 ? nodes.filter((item) => item.depth === 1).indexOf(node) : node.depth) % PALETTE.length];

  useEffect(() => {
    setZoom(0.9);
    setPan({ x: 24, y: 20 });
  }, [root.name]);

  const fit = () => {
    const element = containerRef.current;
    if (!element) return;
    const scale = Math.min(1.2, Math.max(0.32, (element.clientWidth - 48) / width));
    setZoom(scale);
    setPan({ x: 20, y: 20 });
  };

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className="h-[460px] w-full cursor-grab overflow-hidden rounded-xl border border-line bg-card2/30 active:cursor-grabbing"
        onWheel={(event) => {
          event.preventDefault();
          const delta = event.deltaY > 0 ? -0.08 : 0.08;
          setZoom((value) => Math.min(2.2, Math.max(0.25, value + delta)));
        }}
        onPointerDown={(event) => {
          dragging.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
          (event.target as Element).setPointerCapture?.(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!dragging.current) return;
          setPan({ x: dragging.current.panX + (event.clientX - dragging.current.x), y: dragging.current.panY + (event.clientY - dragging.current.y) });
        }}
        onPointerUp={() => {
          dragging.current = null;
        }}
        onPointerLeave={() => {
          dragging.current = null;
        }}
      >
        <svg width="100%" height="100%" viewBox={`0 0 ${width + 60} ${height + 60}`}>
          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {edges.map(({ from, to }, index) => {
              const x1 = from.x + from.width;
              const y1 = from.y + from.height / 2;
              const x2 = to.x;
              const y2 = to.y + to.height / 2;
              const mid = (x1 + x2) / 2;
              return (
                <path
                  key={index}
                  d={`M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`}
                  fill="none"
                  stroke="var(--line-strong)"
                  strokeWidth={1.4 / zoom}
                  opacity={highlight && to.importance !== "HIGH" ? 0.3 : 0.85}
                />
              );
            })}
            {nodes.map((node) => {
              const accent = branchColor(node);
              const isRoot = node.depth === 0;
              const dim = highlight && node.importance !== "HIGH";
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  opacity={dim ? 0.35 : 1}
                  className={node.hasChildren ? "cursor-pointer" : "cursor-default"}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (node.hasChildren) onToggle(node.id);
                  }}
                >
                  <rect
                    width={node.width}
                    height={node.height}
                    rx={10}
                    fill={isRoot ? accent : "var(--card)"}
                    stroke={isRoot ? accent : node.importance === "HIGH" ? "rgba(239,68,68,0.55)" : "var(--line)"}
                    strokeWidth={1}
                  />
                  {!isRoot ? <rect width={3} height={node.height} rx={2} fill={accent} /> : null}
                  <text x={13} y={20} fill={isRoot ? "#fff" : "var(--ink)"} fontSize={isRoot ? 12.5 : 11} fontWeight={600} fontFamily="Inter, sans-serif">
                    {node.nameLines.map((line, index) => (
                      <tspan key={index} x={13} dy={index === 0 ? 0 : 13}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                  {node.noteLines.length ? (
                    <text x={13} y={20} fill={isRoot ? "rgba(255,255,255,0.85)" : "var(--muted)"} fontSize={8.5} fontFamily="Inter, sans-serif">
                      {node.noteLines.map((line, index) => (
                        <tspan key={index} x={13} dy={index === 0 ? 22 : 11}>
                          {line}
                        </tspan>
                      ))}
                    </text>
                  ) : null}
                  {node.hasChildren ? (
                    <g transform={`translate(${node.width - 16}, ${node.height - 13})`}>
                      <circle r={7} fill={node.collapsed ? "var(--brand)" : "var(--card2)"} stroke="var(--line)" strokeWidth={0.8} />
                      <text textAnchor="middle" y={3} fontSize={8} fill={node.collapsed ? "#fff" : "var(--muted)"}>
                        {node.collapsed ? "+" : "−"}
                      </text>
                    </g>
                  ) : null}
                  {node.importance === "HIGH" ? <circle cx={node.width - 9} cy={9} r={2.6} fill="#ef4444" /> : null}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      <div className="absolute right-2 bottom-2 flex items-center gap-1 rounded-lg border border-line bg-card/95 p-1 shadow-sm">
        <button onClick={() => setZoom((value) => Math.max(0.25, value - 0.12))} className="rounded p-1 text-muted hover:text-ink" title="Zoom out">
          <Minus size={13} />
        </button>
        <span className="w-8 text-center font-mono text-[9px] text-muted">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((value) => Math.min(2.2, value + 0.12))} className="rounded p-1 text-muted hover:text-ink" title="Zoom in">
          <Plus size={13} />
        </button>
        <button onClick={fit} className="rounded p-1 text-muted hover:text-ink" title="Fit to screen">
          <Maximize2 size={13} />
        </button>
      </div>
      <div className="absolute top-2 left-2 rounded-md bg-card/90 px-2 py-1 text-[9px] text-muted">
        {byId.size} nodes · drag to pan · click a branch to collapse
      </div>
    </div>
  );
}
