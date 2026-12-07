import type { ReactNode } from "react";

function inline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|==[^=]+==|\*[^*]+\*|\[[^\]]+\]\((https?:[^)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${index++}`;
    if (token.startsWith("**")) nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith("`")) nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    else if (token.startsWith("==")) nodes.push(<mark key={key} className="rounded bg-warn/25 px-1 text-ink">{token.slice(2, -2)}</mark>);
    else if (token.startsWith("[")) {
      const label = token.slice(1, token.indexOf("]"));
      nodes.push(
        <a key={key} href={match[2]} target="_blank" rel="noreferrer" className="font-medium text-brand underline underline-offset-2">
          {label}
        </a>,
      );
    } else nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

export function Markdown({ text, className = "prose-soft" }: { text: string; className?: string }) {
  const lines = (text || "").replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flush = (key: string) => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(
      <Tag key={key}>
        {list.items.map((item, index) => (
          <li key={index}>{inline(item, `${key}-${index}`)}</li>
        ))}
      </Tag>,
    );
    list = null;
  };

  lines.forEach((raw, index) => {
    const line = raw.trimEnd();
    const key = `l${index}`;
    if (!line.trim()) {
      flush(`${key}-flush`);
      return;
    }
    const checklist = line.match(/^\s*[-*]\s\[( |x|X)\]\s+(.*)$/);
    if (checklist) {
      flush(`${key}-flush`);
      blocks.push(
        <div key={key} className="mb-1.5 flex items-start gap-2 text-[13.5px] text-ink/90">
          <span
            className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border text-[10px] ${
              checklist[1].toLowerCase() === "x" ? "border-success bg-success text-white" : "border-linestrong"
            }`}
          >
            {checklist[1].toLowerCase() === "x" ? "✓" : ""}
          </span>
          <span>{inline(checklist[2], key)}</span>
        </div>,
      );
      return;
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flush(`${key}-flush`);
      const level = heading[1].length;
      blocks.push(
        <h4 key={key} className={level <= 2 ? "mt-5 mb-2 text-base font-bold text-ink" : "mt-4 mb-1.5 text-sm font-bold text-ink"}>
          {inline(heading[2], key)}
        </h4>,
      );
      return;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      if (!list || list.ordered) flush(`${key}-flush`);
      list = list ?? { ordered: false, items: [] };
      list.items.push(line.replace(/^\s*[-*]\s+/, ""));
      return;
    }
    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ordered) {
      if (!list || !list.ordered) flush(`${key}-flush`);
      list = list ?? { ordered: true, items: [] };
      list.items.push(ordered[1]);
      return;
    }
    flush(`${key}-flush`);
    if (line.startsWith(">")) {
      blocks.push(
        <blockquote key={key} className="my-3 border-l-2 border-brand/50 bg-brandsoft/40 py-2 pl-3 text-[13px] text-ink/80">
          {inline(line.replace(/^>\s?/, ""), key)}
        </blockquote>,
      );
      return;
    }
    blocks.push(<p key={key}>{inline(line, key)}</p>);
  });
  flush("flush-end");

  return <div className={className}>{blocks}</div>;
}
