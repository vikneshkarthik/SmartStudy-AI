import { jsPDF } from "jspdf";

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadSvg(svg: string, filename: string) {
  downloadBlob(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), filename);
}

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function svgToCanvas(svg: string, width: number, height: number, scale = 2): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.decoding = "sync";
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Could not render the design to an image."));
    image.src = svgToDataUrl(svg);
  });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available in this browser.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function svgToPng(svg: string, width: number, height: number, filename: string, scale = 2) {
  const canvas = await svgToCanvas(svg, width, height, scale);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG export failed.");
  downloadBlob(blob, filename);
}

export async function pagesToPdf(pages: { svg: string; width: number; height: number }[], filename: string) {
  if (!pages.length) throw new Error("Nothing to export.");
  const first = pages[0];
  const pdf = new jsPDF({
    orientation: first.width >= first.height ? "landscape" : "portrait",
    unit: "px",
    format: [first.width, first.height],
    compress: true,
  });
  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index];
    if (index > 0) pdf.addPage([page.width, page.height], page.width >= page.height ? "landscape" : "portrait");
    const canvas = await svgToCanvas(page.svg, page.width, page.height, 2);
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, page.width, page.height);
  }
  pdf.save(filename);
}

export function downloadText(text: string, filename: string, mime = "text/plain;charset=utf-8") {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export function textToPdf(title: string, body: string, filename: string) {
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 48;
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(17);
  for (const line of pdf.splitTextToSize(title, maxWidth) as string[]) {
    pdf.text(line, margin, y);
    y += 22;
  }
  y += 6;
  pdf.setDrawColor(210, 216, 230);
  pdf.line(margin, y - 6, pageWidth - margin, y - 6);

  const paragraphs = body.replace(/\r\n/g, "\n").split("\n");
  pdf.setFont("helvetica", "normal");
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      y += 8;
      continue;
    }
    const heading = paragraph.match(/^(#{1,3})\s+(.*)$/);
    const clean = heading ? heading[2] : paragraph.replace(/^[-*]\s+/, "• ");
    const isBold = Boolean(heading) || clean.startsWith("•");
    pdf.setFont("helvetica", isBold ? "bold" : "normal");
    pdf.setFontSize(heading ? 12.5 : 10.5);
    const lines = pdf.splitTextToSize(clean.replace(/\*\*/g, ""), maxWidth) as string[];
    for (const line of lines) {
      if (y > pageHeight - margin) {
        pdf.addPage();
        y = margin;
      }
      pdf.text(line, margin, y);
      y += heading ? 17 : 14.5;
    }
    if (heading) y += 3;
  }
  pdf.save(filename);
}
