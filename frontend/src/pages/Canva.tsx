import { useEffect, useMemo, useState } from "react";
import { ClipboardCopy, Download, ExternalLink, FileImage, FileText, Loader2, Network, Palette, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import type { DesignSpec, SubjectDetail } from "../lib/types";
import { Badge, Button, Card, EmptyState, Field, SectionHeader, useToast } from "../components/ui";
import { PageHeader } from "../components/Layout";
import { buildDesignPages, designAsText, type DesignPage } from "../lib/design-svg";
import { downloadSvg, pagesToPdf, svgToPng } from "../lib/export";
import { cn } from "../lib/utils";

const KINDS = [
  { id: "poster", label: "Revision poster", hint: "Print-and-pin summary" },
  { id: "infographic", label: "Infographic", hint: "Subject-wise visual flow" },
  { id: "mindmap-poster", label: "Concept map layout", hint: "Branch structure" },
  { id: "flashcards", label: "Flashcards", hint: "Active recall cards" },
  { id: "slides", label: "Presentation slides", hint: "Class revision deck" },
  { id: "summary", label: "Visual study summary", hint: "One-page overview" },
  { id: "revision-sheet", label: "Exam revision sheet", hint: "Formulas and pitfalls" },
];

export function CanvaPage() {
  const toast = useToast();
  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [subjectId, setSubjectId] = useState<number | "">("");
  const [topicId, setTopicId] = useState<number | "">("");
  const [kind, setKind] = useState("poster");
  const [spec, setSpec] = useState<DesignSpec | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [status, setStatus] = useState<{ configured: boolean; message: string; canva_url: string } | null>(null);

  useEffect(() => {
    api
      .subjects()
      .then(async (list) => {
        const details = await Promise.all(list.map((subject) => api.subject(subject.id)));
        setSubjects(details);
        if (details.length) setSubjectId(details[0].id);
      })
      .catch(() => toast.push("Could not load subjects", "error"));
    api.canvaStatus().then(setStatus).catch(() => undefined);
  }, []);

  const topics = useMemo(() => {
    const subject = subjects.find((item) => item.id === subjectId);
    return subject ? [...subject.modules.flatMap((module) => module.topics), ...subject.unassigned_topics] : [];
  }, [subjects, subjectId]);

  const pages: DesignPage[] = useMemo(() => (spec ? buildDesignPages(spec) : []), [spec]);
  const current = pages[Math.min(pageIndex, Math.max(0, pages.length - 1))];
  const previewSrc = current ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(current.svg)}` : "";

  const generate = async () => {
    if (!subjects.length) {
      toast.push("Upload and analyse material first.", "error");
      return;
    }
    setBusy(true);
    try {
      const generated = await api.canvaDesign({
        kind: kind === "mindmap-poster" ? "infographic" : kind,
        subject_id: typeof subjectId === "number" ? subjectId : null,
        topic_id: typeof topicId === "number" ? topicId : null,
        topic_name: topics.find((topic) => topic.id === topicId)?.name,
      });
      setSpec(generated);
      setPageIndex(0);
      toast.push("Design created. Export it or open Canva to continue.", "success");
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not build the design", "error");
    } finally {
      setBusy(false);
    }
  };

  const exportAs = async (format: "png" | "pdf" | "svg") => {
    if (!spec || !current) return;
    setExporting(format);
    try {
      const base = spec.title.replace(/[^\w-]+/g, "-").toLowerCase().slice(0, 60) || "smartstudy-design";
      if (format === "png") await svgToPng(current.svg, current.width, current.height, `${base}-${pageIndex + 1}.png`, 2);
      if (format === "svg") downloadSvg(current.svg, `${base}-${pageIndex + 1}.svg`);
      if (format === "pdf") await pagesToPdf(pages.map((page) => ({ svg: page.svg, width: page.width, height: page.height })), `${base}.pdf`);
      toast.push(`${format.toUpperCase()} exported. Import it into Canva from Uploads.`, "success");
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Export failed", "error");
    } finally {
      setExporting("");
    }
  };

  return (
    <div>
      <PageHeader
        title="Canva Workspace"
        description="Turn your study content into print-ready revision visuals. Export PNG, PDF or SVG and continue designing in Canva."
        actions={
          <a href={status?.canva_url ?? "https://www.canva.com/create/"} target="_blank" rel="noreferrer">
            <Button variant="ghost" icon={<ExternalLink size={14} />}>Open Canva</Button>
          </a>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[330px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <SectionHeader title="Design a study visual" subtitle="Built from your uploaded material" icon={<Palette size={15} />} />
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                {KINDS.map((option) => (
                  <button
                    key={option.id}
                    onClick={() => setKind(option.id)}
                    className={cn(
                      "rounded-lg border px-2 py-1.5 text-left transition-colors",
                      kind === option.id ? "border-brand bg-brandsoft" : "border-line bg-card2/40 hover:border-brand/40",
                    )}
                  >
                    <div className={cn("text-[10.5px] font-semibold", kind === option.id ? "text-brand" : "text-ink")}>{option.label}</div>
                    <div className="text-[8.5px] text-muted">{option.hint}</div>
                  </button>
                ))}
              </div>
              <Field label="Subject">
                <select className="input text-xs" value={subjectId} onChange={(event) => { setSubjectId(event.target.value ? Number(event.target.value) : ""); setTopicId(""); }}>
                  <option value="">Select subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>{subject.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Topic (optional)">
                <select className="input text-xs" value={topicId} onChange={(event) => setTopicId(event.target.value ? Number(event.target.value) : "")}>
                  <option value="">Whole subject</option>
                  {topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>{topic.name}</option>
                  ))}
                </select>
              </Field>
              <Button className="w-full" loading={busy} onClick={generate} icon={<Sparkles size={13} />}>Generate design</Button>
            </div>
          </Card>

          <Card>
            <SectionHeader title="Canva connection" icon={<ExternalLink size={15} />} />
            <div className={cn("rounded-lg border p-2.5 text-[10.5px] leading-relaxed", status?.configured ? "border-success/30 bg-success/5 text-success" : "border-warn/30 bg-warn/5 text-warn")}>
              {status?.message ?? "Checking Canva configuration…"}
            </div>
            <p className="mt-2 text-[9.5px] leading-relaxed text-muted">
              The export workflow is fully functional: download your design, then use Canva's “Uploads” panel to add the PNG,
              SVG or PDF and keep designing. Direct Canva editing and automatic publishing are only available when Canva Connect
              API credentials are configured — this app never claims otherwise.
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              {["PNG", "PDF", "SVG"].map((format) => <Badge key={format}>{format}</Badge>)}
            </div>
            <Link to="/mindmaps" className="mt-2 flex items-center justify-center gap-1.5 rounded-lg border border-line bg-card2/40 px-2 py-1.5 text-[10px] font-semibold text-brand hover:border-brand/40">
              <Network size={11} /> Design &amp; export a true mind map
            </Link>
          </Card>
        </div>

        <Card className="min-w-0">
          {!spec ? (
            <EmptyState
              icon={<Palette size={22} />}
              title="No design yet"
              description="Choose a format and generate. The AI writes poster-ready content from your own documents, then you export it for print or Canva."
              action={<Button onClick={generate} loading={busy} icon={<Sparkles size={14} />}>Create my first design</Button>}
            />
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-[15px] font-bold text-ink">{spec.title}</h3>
                  <p className="truncate text-[10.5px] text-muted">{spec.subtitle || spec.topic}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="soft" loading={exporting === "png"} onClick={() => exportAs("png")} icon={<FileImage size={12} />}>PNG</Button>
                  <Button size="sm" variant="ghost" loading={exporting === "pdf"} onClick={() => exportAs("pdf")} icon={<FileText size={12} />}>PDF</Button>
                  <Button size="sm" variant="ghost" loading={exporting === "svg"} onClick={() => exportAs("svg")} icon={<Download size={12} />}>SVG</Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<ClipboardCopy size={12} />}
                    onClick={async () => {
                      await navigator.clipboard.writeText(designAsText(spec));
                      toast.push("Design text copied — paste it into a Canva template.", "success");
                    }}
                  >
                    Copy text
                  </Button>
                </div>
              </div>

              {pages.length > 1 ? (
                <div className="mb-2 flex flex-wrap gap-1">
                  {pages.map((page, index) => (
                    <button
                      key={index}
                      onClick={() => setPageIndex(index)}
                      className={cn(
                        "rounded-md border px-2 py-0.5 text-[9.5px] font-semibold",
                        pageIndex === index ? "border-brand bg-brandsoft text-brand" : "border-line bg-card text-muted",
                      )}
                    >
                      {page.label}
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="overflow-auto rounded-xl border border-line bg-card2/40 p-2">
                {previewSrc ? (
                  <img src={previewSrc} alt={`${spec.title} design preview`} className="mx-auto max-h-[560px] w-auto rounded-lg shadow-sm" />
                ) : (
                  <div className="grid h-40 place-items-center"><Loader2 size={18} className="animate-spin text-brand" /></div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[9.5px] text-muted">
                  {current?.width} × {current?.height}px · {pages.length} page(s) · generated from your material
                </span>
                <a
                  href={status?.canva_url ?? "https://www.canva.com/create/"}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-ghost px-2.5 py-1.5 text-[11px]"
                  onClick={() => toast.push("Download your design first, then use Canva → Uploads to continue designing.", "info")}
                >
                  Continue in Canva <ExternalLink size={11} />
                </a>
              </div>

              {spec.flashcards.length && spec.kind === "flashcards" ? (
                <p className="mt-2 text-[9.5px] text-muted">{spec.flashcards.length} flashcards across {pages.length} printable pages.</p>
              ) : null}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
