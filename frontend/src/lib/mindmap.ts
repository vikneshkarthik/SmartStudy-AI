import type { MindNode } from "./types";

export interface LayoutNode {
  id: string;
  name: string;
  note: string;
  importance: string;
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  nameLines: string[];
  noteLines: string[];
  hasChildren: boolean;
  collapsed: boolean;
  childIds: string[];
}

const COLUMN_GAP = 52;
const ROW_GAP = 10;
const CHAR_WIDTH = 5.6;

export function wrapText(text: string, maxChars: number, maxLines = 3): string[] {
  const words = (text || "").split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if ((current + " " + word).trim().length > maxChars && current) {
      lines.push(current.trim());
      current = word;
    } else {
      current += ` ${word}`;
    }
    if (lines.length === maxLines) break;
  }
  if (current.trim() && lines.length < maxLines) lines.push(current.trim());
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length + 4) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(4, maxChars - 1))}…`;
  }
  return lines.length ? lines : [""];
}

export function layoutMindMap(root: MindNode, collapsed: Set<string>) {
  const nodes: LayoutNode[] = [];
  const edges: { from: LayoutNode; to: LayoutNode }[] = [];

  const build = (node: MindNode, id: string, depth: number): LayoutNode => {
    const isCollapsed = collapsed.has(id);
    const nameLines = wrapText(node.name, depth === 0 ? 24 : 26, 2);
    const noteLines = depth < 2 && node.note ? wrapText(node.note, 34, 2) : [];
    const width = depth === 0 ? 236 : 214;
    const height = Math.max(44, 22 + nameLines.length * 15 + noteLines.length * 12);
    const layoutNode: LayoutNode = {
      id,
      name: node.name,
      note: node.note,
      importance: node.importance,
      depth,
      x: depth * (width + COLUMN_GAP),
      y: 0,
      width,
      height,
      nameLines,
      noteLines,
      hasChildren: Boolean(node.children?.length),
      collapsed: isCollapsed,
      childIds: [],
    };
    nodes.push(layoutNode);
    if (!isCollapsed && node.children?.length) {
      node.children.forEach((child, index) => {
        const childNode = build(child, `${id}-${index}`, depth + 1);
        layoutNode.childIds.push(childNode.id);
        edges.push({ from: layoutNode, to: childNode });
      });
    }
    return layoutNode;
  };

  build(root, "0", 0);

  // Vertical placement: leaves get sequential slots, parents centre on children.
  let cursor = 0;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const place = (node: LayoutNode): number => {
    if (!node.childIds.length) {
      node.y = cursor;
      cursor += node.height + ROW_GAP;
      return node.y;
    }
    const children = node.childIds.map((id) => byId.get(id)!).filter(Boolean);
    const centres = children.map((child) => place(child));
    const top = Math.min(...centres);
    const bottom = Math.max(...children.map((child, index) => centres[index] + child.height));
    node.y = top;
    return (top + bottom) / 2;
  };
  place(byId.get("0")!);

  const maxX = Math.max(...nodes.map((node) => node.x + node.width));
  const maxY = Math.max(...nodes.map((node) => node.y + node.height));
  return { nodes, edges, width: maxX + 40, height: maxY + 40 };
}

const PALETTE = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6"];

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function buildMindMapSvg(root: MindNode, collapsed: Set<string>, options: { dark?: boolean; title?: string } = {}) {
  const { nodes, edges, width, height } = layoutMindMap(root, collapsed);
  const offsetX = 20;
  const offsetY = 62;
  const dark = options.dark ?? true;
  const background = dark ? "#0b1120" : "#ffffff";
  const ink = dark ? "#e9eefb" : "#0d1526";
  const muted = dark ? "#93a2bd" : "#5a6b85";
  const card = dark ? "#121b2f" : "#f8fafc";
  const line = dark ? "#2b3a56" : "#dbe3f0";
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const branchColor = (node: LayoutNode) => PALETTE[(node.depth === 1 ? nodes.filter((item) => item.depth === 1).indexOf(node) : node.depth) % PALETTE.length];

  const edgeMarkup = edges
    .map(({ from, to }) => {
      const x1 = from.x + from.width + offsetX;
      const y1 = from.y + offsetY + from.height / 2;
      const x2 = to.x + offsetX;
      const y2 = to.y + offsetY + to.height / 2;
      const mid = (x1 + x2) / 2;
      return `<path d="M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}" fill="none" stroke="${line}" stroke-width="1.6" opacity="0.9"/>`;
    })
    .join("");

  const nodeMarkup = nodes
    .map((node) => {
      const isRoot = node.depth === 0;
      const accent = branchColor(node);
      const fill = isRoot ? accent : card;
      const stroke = isRoot ? accent : node.importance === "HIGH" ? "#f87171" : line;
      const textColor = isRoot ? "#ffffff" : ink;
      const nameY = node.y + offsetY + 20;
      const nameSpans = node.nameLines
        .map((lineText, index) => `<tspan x="${node.x + offsetX + 13}" dy="${index === 0 ? 0 : 14}">${escapeXml(lineText)}</tspan>`)
        .join("");
      const noteSpans = node.noteLines
        .map((lineText, index) => `<tspan x="${node.x + offsetX + 13}" dy="${index === 0 ? 16 : 12}" fill="${isRoot ? "#e8ecff" : muted}">${escapeXml(lineText)}</tspan>`)
        .join("");
      return `<g>
        <rect x="${node.x + offsetX}" y="${node.y + offsetY}" width="${node.width}" height="${node.height}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="${isRoot ? 0 : 1.2}"/>
        ${isRoot ? `<rect x="${node.x + offsetX}" y="${node.y + offsetY}" width="4" height="${node.height}" rx="2" fill="#ffffff" opacity="0.4"/>` : `<rect x="${node.x + offsetX}" y="${node.y + offsetY}" width="3.5" height="${node.height}" rx="2" fill="${accent}"/>`}
        <text x="${node.x + offsetX + 13}" y="${nameY}" font-family="Inter, Segoe UI, sans-serif" font-size="${isRoot ? 13 : 11.5}" font-weight="600" fill="${textColor}">${nameSpans}</text>
        <text x="${node.x + offsetX + 13}" y="${nameY}" font-family="Inter, Segoe UI, sans-serif" font-size="9" fill="${isRoot ? "#e8ecff" : muted}">${noteSpans}</text>
      </g>`;
    })
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width + offsetX * 2}" height="${height + offsetY + 24}" viewBox="0 0 ${width + offsetX * 2} ${height + offsetY + 24}">
    <rect width="100%" height="100%" fill="${background}"/>
    <text x="${offsetX}" y="28" font-family="Inter, Segoe UI, sans-serif" font-size="15" font-weight="700" fill="${ink}">${escapeXml(options.title || root.name)}</text>
    <text x="${offsetX}" y="45" font-family="Inter, Segoe UI, sans-serif" font-size="9" fill="${muted}">SmartStudy AI mind map · ${nodes.length} concepts</text>
    ${edgeMarkup}
    ${nodeMarkup}
  </svg>`;
  return { svg, width: width + offsetX * 2, height: height + offsetY + 24, nodes, insets: { offsetX, offsetY } };
}

export { PALETTE, escapeXml };
