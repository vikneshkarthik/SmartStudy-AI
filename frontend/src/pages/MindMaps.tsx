import { useEffect, useMemo, useState } from "react";
import { Download, FileImage, FileText, Highlighter, Loader2, Network, Sparkles, Trash2 } from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { MindMap, SubjectDetail, Topic } from "../lib/types";
import { Badge, Button, Card, EmptyState, Field, SectionHeader, useToast } from "../components/ui";
import { PageHeader } from "../components/Layout";
import { MindMapView } from "../components/MindMapView";
import { buildMindMapSvg } from "../lib/mindmap";
import { downloadSvg, pagesToPdf, svgToPng } from "../lib/export";
import { formatDate } from "../lib/utils";
import { useApp } from "../context/AppContext";

export function MindMapsPage() {
  const toast = useToast();
  const { theme } = useApp();
  const [maps, setMaps] = useState<MindMap[]>([]);
  const [selected, setSelected] = useState<MindMap | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [highlight, setHighlight] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState("");
  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [subjectId, setSubjectId] = useState<number | "">("");
  const [topicId, setTopicId] = useState<number | "">("");
  const [prompt, setPrompt] = useState("");

  const load = () =>
    api
      .mindmaps()
      .then((list) => {
        setMaps(list);
        if (list.length && !selected) {
          api.mindmap(list[0].id).then(setSelected).catch(() => undefined);
        }
      })
      .catch(() => toast.push("Could not load mind maps", "error"));

  useEffect(() => {
    void load();
    api
      .subjects()
      .then(async (list) => {
        const details = await Promise.all(list.map((subject) => api.subject(subject.id)));
        setSubjects(details);
        if (details.length) setSubjectId(details[0].id);
      })
      .catch(() => undefined);
  }, []);

  const topics: Topic[] = useMemo(() => {
    const subject = subjects.find((item) => item.id === subjectId);
    return subject ? [...subject.modules.flatMap((module) => module.topics), ...subject.unassigned_topics] : [];
  }, [subjects, subjectId]);

  const selectMap = async (id: number) => {
    try {
      const full = await api.mindmap(id);
      setSelected(full);
      setCollapsed(new Set());
    } catch {
      toast.push("Could not open that mind map", "error");
    }
  };

  const generate = async () => {
    setBusy(true);
    try {
      const created = await api.generateMindmap({
        subject_id: typeof subjectId === "number" ? subjectId : null,
        topic_id: typeof topicId === "number" ? topicId : null,
        prompt: prompt.trim() || undefined,
      });
      setSelected(created);
      setCollapsed(new Set());
      setMaps((current) => [{ ...created }, ...current]);
      toast.push("Mind map generated from your material.", "success");
      await load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Mind map generation failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!selected) return;
    try {
      await api.deleteMindmap(selected.id);
      setSelected(null);
      toast.push("Mind map deleted.", "success");
      await load();
    } catch {
      toast.push("Could not delete the mind map", "error");
    }
  };

  const exportAs = async (kind: "png" | "pdf" | "svg") => {
    if (!selected) return;
    setExporting(kind);
    try {
      const { svg, width, height } = buildMindMapSvg(selected.payload.root, collapsed, {
        dark: theme === "dark",
        title: selected.title,
      });
      const base = selected.title.replace(/[^\w-]+/g, "-").toLowerCase().slice(0, 60) || "mindmap";
      if (kind === "svg") downloadSvg(svg, `${base}.svg`);
      if (kind === "png") await svgToPng(svg, width, height, `${base}.png`);
      if (kind === "pdf") await pagesToPdf([{ svg, width, height }], `${base}.pdf`);
      toast.push(`Mind map exported as ${kind.toUpperCase()}.`, "success");
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Export failed", "error");
    } finally {
      setExporting("");
    }
  };

  const collapseAll = () => {
    if (!selected) return;
    const ids = new Set<string>();
    const walk = (node: typeof selected.payload.root, id: string) => {
      if (node.children?.length) ids.add(id);
      node.children?.forEach((child, index) => walk(child, `${id}-${index}`));
    };
    walk(selected.payload.root, "0");
    setCollapsed(ids);
  };

  return (
    <div>
      <PageHeader
        title="Mind Maps"
        description="AI-built concept maps from your documents. Expand branches, zoom, highlight the exam-critical nodes and export to PNG or PDF."
        actions={
          selected ? (
            <div className="flex flex-wrap gap-1.5">
              <Button variant="ghost" size="sm" loading={exporting === "png"} onClick={() => exportAs("png")} icon={<FileImage size={13} />}>PNG</Button>
              <Button variant="ghost" size="sm" loading={exporting === "pdf"} onClick={() => exportAs("pdf")} icon={<FileText size={13} />}>PDF</Button>
              <Button variant="ghost" size="sm" loading={exporting === "svg"} onClick={() => exportAs("svg")} icon={<Download size={13} />}>SVG</Button>
            </div>
          ) : null
        }
      />

      <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <SectionHeader title="Generate a map" subtitle="From a topic, a subject or a prompt" icon={<Sparkles size={15} />} />
            <div className="space-y-2.5">
              <Field label="Subject">
                <select
                  className="input text-xs"
                  value={subjectId}
                  onChange={(event) => {
                    setSubjectId(event.target.value ? Number(event.target.value) : "");
                    setTopicId("");
                  }}
                >
                  <option value="">—</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>{subject.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Topic (optional)" hint="Leave empty for a subject-wide map">
                <select className="input text-xs" value={topicId} onChange={(event) => setTopicId(event.target.value ? Number(event.target.value) : "")}>
                  <option value="">Whole subject</option>
                  {topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>{topic.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Or use a prompt">
                <input className="input text-xs" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="e.g. TCP/IP layers" />
              </Field>
              <Button className="w-full" loading={busy} onClick={generate} icon={<Network size={13} />} disabled={!subjectId && !prompt.trim()}>
                Generate mind map
              </Button>
            </div>
          </Card>

          <Card>
            <SectionHeader title="Saved maps" subtitle={`${maps.length} in your library`} icon={<Network size={15} />} />
            {maps.length === 0 ? (
              <p className="text-[11px] text-muted">No maps yet.</p>
            ) : (
              <div className="max-h-[380px] space-y-1 overflow-y-auto pr-1">
                {maps.map((map) => (
                  <button
                    key={map.id}
                    onClick={() => selectMap(map.id)}
                    className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      selected?.id === map.id ? "border-brand bg-brandsoft" : "border-line bg-card2/40 hover:border-brand/40"
                    }`}
                  >
                    <div className="truncate text-[11px] font-medium text-ink">{map.title}</div>
                    <div className="text-[9px] text-muted">{map.branch_count ?? 0} branches · {formatDate(map.updated_at)}</div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card className="min-w-0">
          {!selected ? (
            <EmptyState
              icon={<Network size={22} />}
              title="No mind map selected"
              description="Generate a map from one of your topics, or select a saved map from the library."
            />
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-[15px] font-bold text-ink">{selected.title}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge>{formatDate(selected.updated_at)}</Badge>
                    {selected.payload.model ? <Badge>{selected.payload.model}</Badge> : null}
                    <Badge tone="border-brand/25 bg-brandsoft text-brand">AI generated</Badge>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant={highlight ? "soft" : "ghost"} onClick={() => setHighlight((value) => !value)} icon={<Highlighter size={12} />}>
                    High priority
                  </Button>
                  <Button size="sm" variant="ghost" onClick={collapseAll}>Collapse all</Button>
                  <Button size="sm" variant="ghost" onClick={() => setCollapsed(new Set())}>Expand all</Button>
                  <Button size="sm" variant="danger" onClick={remove} icon={<Trash2 size={12} />}>Delete</Button>
                </div>
              </div>
              <MindMapView
                root={selected.payload.root}
                collapsed={collapsed}
                highlight={highlight}
                onToggle={(id) =>
                  setCollapsed((current) => {
                    const next = new Set(current);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  })
                }
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-muted">
                <span>Red dot = high-priority examinable concept. Click any branch node to collapse it.</span>
                <span className="inline-flex items-center gap-1">{exporting ? <Loader2 size={10} className="animate-spin" /> : null} PNG · PDF · SVG export</span>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
