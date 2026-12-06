import type { DesignSpec } from "./types";
import { escapeXml } from "./mindmap";

export interface DesignPage {
  svg: string;
  width: number;
  height: number;
  label: string;
}

const THEMES: Record<string, { primary: string; soft: string; ink: string; accent: string }> = {
  indigo: { primary: "#4f46e5", soft: "#eef2ff", ink: "#111827", accent: "#818cf8" },
  emerald: { primary: "#047857", soft: "#ecfdf5", ink: "#0f172a", accent: "#34d399" },
  amber: { primary: "#b45309", soft: "#fffbeb", ink: "#1f2937", accent: "#fbbf24" },
  rose: { primary: "#be123c", soft: "#fff1f2", ink: "#1f2937", accent: "#fb7185" },
  slate: { primary: "#334155", soft: "#f1f5f9", ink: "#0f172a", accent: "#94a3b8" },
};

function themeOf(spec: DesignSpec) {
  return THEMES[spec.theme] ?? THEMES.indigo;
}

function wrapText(text: string, maxChars: number): string[] {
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
  }
  if (current.trim()) lines.push(current.trim());
  return lines.length ? lines : [""];
}

function font(size: number, weight = 400, color = "#111827") {
  return `font-family="Inter, Segoe UI, sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}"`;
}

function headerBlock(spec: DesignSpec, width: number, height: number, continued: boolean, theme: ReturnType<typeof themeOf>) {
  const titleLines = wrapText(continued ? `${spec.title} (continued)` : spec.title, Math.floor(width / 30));
  const parts: string[] = [];
  parts.push(`<rect width="${width}" height="${height}" fill="#f8fafc"/>`);
  parts.push(`<rect width="${width}" height="${continued ? 150 : 250}" fill="${theme.primary}"/>`);
  parts.push(`<rect x="0" y="${(continued ? 150 : 250) - 8}" width="${width}" height="8" fill="${theme.accent}" opacity="0.5"/>`);
  titleLines.slice(0, 3).forEach((line, index) => {
    parts.push(`<text x="70" y="${100 + index * 56}" ${font(continued ? 34 : 52, 800, "#ffffff")}>${escapeXml(line)}</text>`);
  });
  if (!continued && spec.subtitle) {
    parts.push(`<text x="70" y="${100 + titleLines.slice(0, 3).length * 56 + 8}" ${font(23, 400, "#eef2ff")}>${escapeXml(wrapText(spec.subtitle, 70)[0])}</text>`);
  }
  parts.push(`<text x="${width - 70}" y="${continued ? 40 : 44}" text-anchor="end" ${font(15, 700, "#ffffff")}>SMARTSTUDY AI</text>`);
  if (spec.topic) {
    parts.push(`<text x="${width - 70}" y="${continued ? 64 : 70}" text-anchor="end" ${font(13, 500, "#e0e7ff")}>${escapeXml(wrapText(spec.topic, 44)[0])}</text>`);
  }
  return parts;
}

function footerBlock(theme: ReturnType<typeof themeOf>, width: number, height: number, spec: DesignSpec, pageNumber: number, total: number) {
  const parts: string[] = [];
  parts.push(`<rect x="70" y="${height - 96}" width="${width - 140}" height="1.5" fill="#e2e8f0"/>`);
  parts.push(`<text x="70" y="${height - 62}" ${font(14, 600, theme.primary)}>${escapeXml(wrapText(spec.footer || "Learn Smarter. Understand Deeper. Score Higher.", 96)[0])}</text>`);
  parts.push(`<text x="${width - 70}" y="${height - 62}" text-anchor="end" ${font(12, 500, "#64748b")}>SmartStudy AI · page ${pageNumber} / ${total}</text>`);
  return parts;
}

export function buildDesignPages(spec: DesignSpec): DesignPage[] {
  if (spec.kind === "flashcards") return buildFlashcards(spec);
  if (spec.kind === "slides") return buildSlides(spec);
  return buildPoster(spec);
}

function buildPoster(spec: DesignSpec): DesignPage[] {
  const width = 1240;
  const height = 1754;
  const theme = themeOf(spec);
  const margin = 70;
  const contentWidth = width - margin * 2;
  const pages: string[][] = [];
  let current: string[] = [];
  let y = 300;

  const startPage = (continued: boolean) => {
    current = headerBlock(spec, width, height, continued, theme);
    y = continued ? 200 : 300;
    pages.push(current);
  };
  startPage(false);

  const addSection = (heading: string, bullets: string[]) => {
    const bulletLines = bullets.map((bullet) => wrapText(bullet, 74));
    const blockHeight = 62 + bulletLines.reduce((sum, lines) => sum + lines.length * 26 + 8, 0) + 20;
    if (y + blockHeight > height - 140) {
      startPage(true);
    }
    current.push(`<rect x="${margin}" y="${y}" width="${contentWidth}" height="${blockHeight}" rx="18" fill="#ffffff" stroke="#e2e8f0"/>`);
    current.push(`<rect x="${margin}" y="${y}" width="6" height="${blockHeight}" rx="3" fill="${theme.primary}"/>`);
    current.push(`<text x="${margin + 28}" y="${y + 40}" ${font(26, 700, theme.ink)}>${escapeXml(heading)}</text>`);
    let bulletY = y + 72;
    bulletLines.forEach((lines) => {
      current.push(`<circle cx="${margin + 36}" cy="${bulletY - 6}" r="4" fill="${theme.accent}"/>`);
      lines.forEach((line, lineIndex) => {
        current.push(`<text x="${margin + 52}" y="${bulletY + lineIndex * 26}" ${font(20, 400, "#334155")}>${escapeXml(line)}</text>`);
      });
      bulletY += lines.length * 26 + 8;
    });
    y += blockHeight + 18;
  };

  spec.sections.forEach((section) => addSection(section.heading || "Key idea", section.bullets.length ? section.bullets : [""]));

  if (spec.key_terms.length) {
    const lines: string[] = [];
    spec.key_terms.forEach((term) => {
      const text = `${term.term} — ${term.definition}`;
      wrapText(text, 66).forEach((line) => lines.push(line));
    });
    const blockHeight = 70 + lines.length * 27 + 24;
    if (y + blockHeight > height - 140) startPage(true);
    current.push(`<rect x="${margin}" y="${y}" width="${contentWidth}" height="${blockHeight}" rx="18" fill="${theme.soft}" stroke="${theme.accent}" stroke-opacity="0.4"/>`);
    current.push(`<text x="${margin + 28}" y="${y + 44}" ${font(25, 800, theme.primary)}>Key terms</text>`);
    lines.forEach((line, index) => {
      current.push(`<text x="${margin + 28}" y="${y + 82 + index * 27}" ${font(19, 400, theme.ink)}>${escapeXml(line)}</text>`);
    });
    y += blockHeight + 18;
  }

  return pages.map((parts, index) => {
    const total = pages.length;
    const markup = [...parts, ...footerBlock(theme, width, height, spec, index + 1, total)].join("\n");
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${markup}</svg>`,
      width,
      height,
      label: `${spec.kind === "poster" ? "Poster" : spec.kind === "infographic" ? "Infographic" : "Sheet"} ${index + 1}`,
    };
  });
}

function buildFlashcards(spec: DesignSpec): DesignPage[] {
  const width = 1240;
  const height = 1754;
  const theme = themeOf(spec);
  const cards = spec.flashcards.length
    ? spec.flashcards
    : spec.key_terms.map((term) => ({ front: term.term, back: term.definition }));
  const chunks: typeof cards[] = [];
  for (let index = 0; index < cards.length; index += 6) chunks.push(cards.slice(index, index + 6));
  if (!chunks.length) chunks.push([{ front: "Add content", back: "Generate flashcards from a topic." }]);

  return chunks.map((chunk, pageIndex) => {
    const parts = headerBlock(spec, width, height, pageIndex > 0, theme);
    const cardWidth = 520;
    const cardHeight = 430;
    const gap = 30;
    chunk.forEach((card, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const x = 70 + column * (cardWidth + gap);
      const y = (pageIndex > 0 ? 200 : 300) + row * (cardHeight + gap);
      parts.push(`<rect x="${x}" y="${y}" width="${cardWidth}" height="${cardHeight}" rx="20" fill="#ffffff" stroke="#e2e8f0"/>`);
      parts.push(`<rect x="${x}" y="${y}" width="${cardWidth}" height="8" rx="4" fill="${pageIndex % 2 ? theme.accent : theme.primary}"/>`);
      parts.push(`<text x="${x + 26}" y="${y + 42}" ${font(12, 700, "#94a3b8")}>CARD ${pageIndex * 6 + index + 1}</text>`);
      wrapText(card.front, 26)
        .slice(0, 4)
        .forEach((line, lineIndex) => {
          parts.push(`<text x="${x + 26}" y="${y + 92 + lineIndex * 34}" ${font(27, 700, theme.ink)}>${escapeXml(line)}</text>`);
        });
      parts.push(`<rect x="${x + 26}" y="${y + 232}" width="${cardWidth - 52}" height="1.5" fill="#e2e8f0"/>`);
      wrapText(card.back, 40)
        .slice(0, 5)
        .forEach((line, lineIndex) => {
          parts.push(`<text x="${x + 26}" y="${y + 268 + lineIndex * 27}" ${font(19, 400, "#475569")}>${escapeXml(line)}</text>`);
        });
    });
    const markup = [...parts, ...footerBlock(theme, width, height, spec, pageIndex + 1, chunks.length)].join("\n");
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${markup}</svg>`,
      width,
      height,
      label: `Flashcards ${pageIndex + 1}`,
    };
  });
}

function buildSlides(spec: DesignSpec): DesignPage[] {
  const width = 1600;
  const height = 900;
  const theme = themeOf(spec);
  const slides = spec.slides.length
    ? spec.slides
    : spec.sections.map((section) => ({ title: section.heading, bullets: section.bullets, notes: "" }));

  const cover: DesignPage = (() => {
    const parts: string[] = [`<rect width="${width}" height="${height}" fill="${theme.primary}"/>`];
    parts.push(`<circle cx="${width - 160}" cy="120" r="260" fill="${theme.accent}" opacity="0.22"/>`);
    parts.push(`<text x="110" y="150" ${font(20, 700, "#e0e7ff")}>SMARTSTUDY AI · REVISION DECK</text>`);
    wrapText(spec.title, 34).slice(0, 3).forEach((line, index) => {
      parts.push(`<text x="110" y="${330 + index * 82}" ${font(68, 800, "#ffffff")}>${escapeXml(line)}</text>`);
    });
    parts.push(`<text x="110" y="${330 + wrapText(spec.title, 34).slice(0, 3).length * 82 + 10}" ${font(26, 400, "#e0e7ff")}>${escapeXml(spec.subtitle || spec.topic || "")}</text>`);
    parts.push(`<text x="110" y="${height - 90}" ${font(18, 500, "#c7d2fe")}>${escapeXml(spec.footer || "Learn Smarter. Understand Deeper. Score Higher.")}</text>`);
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join("\n")}</svg>`, width, height, label: "Cover" };
  })();

  const body = slides.map((slide, index) => {
    const parts: string[] = [`<rect width="${width}" height="${height}" fill="#ffffff"/>`];
    parts.push(`<rect width="18" height="${height}" fill="${theme.primary}"/>`);
    parts.push(`<text x="100" y="100" ${font(16, 700, theme.primary)}>SLIDE ${index + 1}</text>`);
    wrapText(slide.title, 40).slice(0, 2).forEach((line, lineIndex) => {
      parts.push(`<text x="100" y="${150 + lineIndex * 54}" ${font(44, 800, theme.ink)}>${escapeXml(line)}</text>`);
    });
    let y = 260;
    slide.bullets.slice(0, 6).forEach((bullet) => {
      const lines = wrapText(bullet, 72).slice(0, 3);
      parts.push(`<circle cx="112" cy="${y - 8}" r="6" fill="${theme.accent}"/>`);
      lines.forEach((line, lineIndex) => {
        parts.push(`<text x="134" y="${y + lineIndex * 30}" ${font(23, 400, "#334155")}>${escapeXml(line)}</text>`);
      });
      y += lines.length * 30 + 26;
    });
    parts.push(`<rect x="100" y="${height - 90}" width="${width - 200}" height="1.5" fill="#e2e8f0"/>`);
    parts.push(`<text x="100" y="${height - 52}" ${font(15, 600, theme.primary)}>${escapeXml(wrapText(spec.topic || spec.title, 80)[0])}</text>`);
    parts.push(`<text x="${width - 100}" y="${height - 52}" text-anchor="end" ${font(13, 500, "#64748b")}>${index + 1} / ${slides.length}</text>`);
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join("\n")}</svg>`, width, height, label: `Slide ${index + 1}` };
  });

  return [cover, ...body];
}

export function designAsText(spec: DesignSpec): string {
  const lines = [spec.title, spec.subtitle, ""];
  spec.sections.forEach((section) => {
    lines.push(`## ${section.heading}`);
    section.bullets.forEach((bullet) => lines.push(`- ${bullet}`));
    lines.push("");
  });
  if (spec.key_terms.length) {
    lines.push("## Key terms");
    spec.key_terms.forEach((term) => lines.push(`- **${term.term}**: ${term.definition}`));
  }
  if (spec.flashcards.length) {
    lines.push("", "## Flashcards");
    spec.flashcards.forEach((card) => lines.push(`- Q: ${card.front} — A: ${card.back}`));
  }
  if (spec.footer) lines.push("", spec.footer);
  return lines.join("\n");
}
