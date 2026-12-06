import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, FileText, Layers, Plus, Sparkles, Trash2, Upload, Wand2 } from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { Material, Subject, Topic } from "../lib/types";
import { Badge, Button, EmptyState, ImportanceBadge, LoadingBlock, Modal, Progress, SectionHeader, useToast } from "../components/ui";
import { PageHeader } from "../components/Layout";
import { cn, formatBytes, formatDate } from "../lib/utils";
import { useApp } from "../context/AppContext";

const STEPS = [
  "Reading document structure and extracting text…",
  "Identifying modules, units and examinable topics…",
  "Scoring topic importance against marks and repetition…",
  "Matching previous-year questions where evidence exists…",
  "Collecting grounded source references…",
  "Building your teaching workspace…",
];

export function Analyzer() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState<number | "new" | "">("");
  const [newName, setNewName] = useState("");
  const [materials, setMaterials] = useState<Material[]>([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isPyq, setIsPyq] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<{ overview: string; modules_created: number; topics_total: number; pyq_warning: string; research_note: string } | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [preview, setPreview] = useState<{ name: string; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const toast = useToast();
  const { setContext } = useApp();

  const loadSubjects = () =>
    api.subjects().then((data) => {
      setSubjects(data);
      if (!subjectId && data.length) setSubjectId(data[0].id);
    });

  useEffect(() => {
    void loadSubjects().catch(() => toast.push("Could not load subjects", "error"));
  }, []);

  useEffect(() => {
    if (typeof subjectId === "number") {
      api.materials(subjectId).then(setMaterials).catch(() => setMaterials([]));
      api
        .subject(subjectId)
        .then((data) => setTopics([...data.modules.flatMap((module) => module.topics), ...data.unassigned_topics]))
        .catch(() => setTopics([]));
    } else {
      setMaterials([]);
      setTopics([]);
    }
  }, [subjectId]);

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    let targetId = typeof subjectId === "number" ? subjectId : null;
    if (!targetId) {
      if (!newName.trim()) {
        toast.push("Name the new subject first, then upload its material.", "error");
        return;
      }
      try {
        const created = await api.createSubject({ name: newName.trim() });
        targetId = created.id;
        setSubjectId(created.id);
        await loadSubjects();
        setNewName("");
      } catch (err) {
        toast.push(err instanceof ApiError ? err.message : "Could not create the subject", "error");
        return;
      }
    }
    setUploading(true);
    for (const file of list) {
      try {
        const response = await api.uploadMaterial(file, targetId, isPyq);
        toast.push(`${file.name}: ${response.extracted_characters.toLocaleString()} characters extracted.`, "success");
        if (response.warning) toast.push(response.warning, "info");
      } catch (err) {
        toast.push(`${file.name}: ${err instanceof ApiError ? err.message : "upload failed"}`, "error");
      }
    }
    setUploading(false);
    if (targetId) {
      const updated = await api.materials(targetId).catch(() => []);
      setMaterials(updated);
    }
    await loadSubjects();
  };

  const analyze = async () => {
    if (typeof subjectId !== "number") {
      toast.push("Create or select a subject first.", "error");
      return;
    }
    if (!materials.filter((m) => !m.is_question_paper).length) {
      toast.push("Upload at least one study document (PDF or PPTX).", "error");
      return;
    }
    setAnalyzing(true);
    setResult(null);
    try {
      const response = await api.analyze({ subject_id: subjectId, use_research: true });
      setResult(response);
      const detail = await api.subject(subjectId);
      const all = [...detail.modules.flatMap((module) => module.topics), ...detail.unassigned_topics];
      setTopics(all);
      toast.push(`Syllabus built: ${response.topics_total} topics across ${response.modules_created} modules.`, "success");
      await loadSubjects();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Analysis failed", "error");
    } finally {
      setAnalyzing(false);
    }
  };

  const removeMaterial = async (id: number) => {
    try {
      await api.deleteMaterial(id);
      setMaterials((current) => current.filter((item) => item.id !== id));
      toast.push("Material removed.", "success");
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not delete", "error");
    }
  };

  const openTopic = (topic: Topic) => {
    setContext({ subjectId: topic.subject_id, subjectName: subjects.find((s) => s.id === topic.subject_id)?.name ?? "", topicId: topic.id, topicName: topic.name });
    navigate(`/teacher/${topic.id}`);
  };

  const studyMaterials = materials.filter((material) => !material.is_question_paper);
  const pyqMaterials = materials.filter((material) => material.is_question_paper);

  return (
    <div>
      <PageHeader
        title="Material Analyzer"
        description="Upload PDF, PPT or PPTX files. The AI extracts the content, builds a module → topic hierarchy, scores exam importance and attaches only real previous-year references."
        actions={
          <Link to="/subjects">
            <Button variant="ghost" icon={<Layers size={14} />}>Manage subjects</Button>
          </Link>
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <section className="card p-5">
            <SectionHeader title="1 · Choose the destination" subtitle="Materials are analysed per subject" icon={<Layers size={16} />} />
            <div className="grid gap-3 sm:grid-cols-2">
              <select className="input" value={subjectId} onChange={(event) => setSubjectId(event.target.value === "new" ? "new" : event.target.value ? Number(event.target.value) : "")}>
                <option value="">Select a subject…</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>{subject.name}</option>
                ))}
                <option value="new">+ Create a new subject</option>
              </select>
              {subjectId === "new" || subjects.length === 0 ? (
                <div className="flex gap-2">
                  <input className="input" placeholder="New subject name" value={newName} onChange={(event) => setNewName(event.target.value)} />
                  <Button
                    variant="ghost"
                    icon={<Plus size={14} />}
                    onClick={async () => {
                      if (!newName.trim()) return;
                      const created = await api.createSubject({ name: newName.trim() });
                      await loadSubjects();
                      setSubjectId(created.id);
                      setNewName("");
                    }}
                  >
                    Add
                  </Button>
                </div>
              ) : null}
            </div>
          </section>

          <section className="card p-5">
            <SectionHeader
              title="2 · Upload documents"
              subtitle="PDF · PPT · PPTX · up to 40 MB each"
              icon={<Upload size={16} />}
              action={
                <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-muted">
                  <input type="checkbox" checked={isPyq} onChange={(event) => setIsPyq(event.target.checked)} className="accent-[var(--brand)]" />
                  This upload is a previous-year paper
                </label>
              }
            />
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                void upload(event.dataTransfer.files);
              }}
              onClick={() => inputRef.current?.click()}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-9 text-center transition-colors",
                dragging ? "border-brand bg-brandsoft/60" : "border-line bg-card2/30 hover:border-brand/50 hover:bg-brandsoft/20",
              )}
            >
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-card text-brand shadow-sm">
                <Upload size={19} />
              </div>
              <div className="text-[13px] font-semibold text-ink">{uploading ? "Uploading and extracting…" : "Drop your files here, or click to browse"}</div>
              <div className="max-w-sm text-[11px] leading-relaxed text-muted">
                Lecture slides, unit notes and question papers all work. Scanned image-only PDFs cannot be read — upload a text-based export instead.
              </div>
              {uploading ? <Progress value={70} className="mt-1 w-40" /> : null}
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.ppt,.pptx,.txt,.md"
              multiple
              className="hidden"
              onChange={(event) => {
                if (event.target.files) void upload(event.target.files);
                event.target.value = "";
              }}
            />

            {materials.length > 0 ? (
              <div className="mt-4 space-y-1.5">
                {materials.map((material) => (
                  <div key={material.id} className="group flex items-center gap-2 rounded-xl border border-line bg-card2/40 px-3 py-2">
                    <FileText size={14} className="shrink-0 text-brand" />
                    <button onClick={() => api.materialPreview(material.id).then((data) => setPreview(data)).catch(() => toast.push("Preview unavailable", "error"))} className="min-w-0 flex-1 text-left">
                      <div className="truncate text-[11.5px] font-medium text-ink">{material.original_name}</div>
                      <div className="text-[9.5px] text-muted">
                        {material.kind.toUpperCase()} · {material.pages || "?"} pages · {formatBytes(material.size_bytes)} · {material.char_count.toLocaleString()} chars
                      </div>
                    </button>
                    {material.is_question_paper ? <Badge tone="border-brand/25 bg-brandsoft text-brand">PYQ</Badge> : null}
                    {material.warning ? <AlertTriangle size={12} className="shrink-0 text-warn" /> : null}
                    <button onClick={() => removeMaterial(material.id)} className="rounded p-1 text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:text-danger">
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </section>

          <section className="card p-5">
            <SectionHeader title="3 · Analyse" subtitle="Takes 20–60 seconds depending on document size" icon={<Wand2 size={16} />} />
            {analyzing ? (
              <LoadingBlock title="The AI is reading your material" steps={STEPS} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-[11.5px] leading-relaxed text-muted">
                  {studyMaterials.length} study document(s) · {pyqMaterials.length} previous-year paper(s) ready.
                  <br />
                  Existing priorities and progress are preserved on re-analysis.
                </div>
                <Button loading={analyzing} onClick={analyze} icon={<Sparkles size={14} />} disabled={!studyMaterials.length}>
                  Analyse &amp; build syllabus
                </Button>
              </div>
            )}

            {result ? (
              <div className="animate-rise mt-4 space-y-3 rounded-xl border border-brand/25 bg-brandsoft/40 p-4">
                <div className="text-[12.5px] leading-relaxed text-ink">{result.overview}</div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="border-brand/30 bg-card text-brand">{result.modules_created} modules</Badge>
                  <Badge tone="border-brand/30 bg-card text-brand">{result.topics_total} topics</Badge>
                  {result.research_note ? <Badge>{result.research_note}</Badge> : null}
                </div>
                {result.pyq_warning ? <div className="text-[10.5px] text-warn">{result.pyq_warning}</div> : null}
                {pyqMaterials.length ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (typeof subjectId !== "number") return;
                      try {
                        const outcome = await api.pyqMatch(subjectId);
                        toast.push(`Matched real previous-year questions to ${outcome.matched_topics} topics.`, "success");
                        const detail = await api.subject(subjectId);
                        setTopics([...detail.modules.flatMap((module) => module.topics), ...detail.unassigned_topics]);
                      } catch (err) {
                        toast.push(err instanceof ApiError ? err.message : "Matching failed", "error");
                      }
                    }}
                  >
                    Re-scan previous-year papers
                  </Button>
                ) : null}
              </div>
            ) : null}
          </section>
        </div>

        <div className="space-y-4">
          <section className="card p-5">
            <SectionHeader title="Detected topics" subtitle={topics.length ? `${topics.length} in this subject` : "Nothing analysed yet"} icon={<Layers size={16} />} />
            {topics.length === 0 ? (
              <EmptyState icon={<FileText size={16} />} title="No topics yet" description="Upload a document and run the analysis to see the hierarchy here." />
            ) : (
              <div className="max-h-[560px] space-y-1.5 overflow-y-auto pr-1">
                {topics.map((topic) => (
                  <button
                    key={topic.id}
                    onClick={() => openTopic(topic)}
                    className="group flex w-full items-center gap-2 rounded-xl border border-line bg-card2/40 px-2.5 py-2 text-left hover:border-brand/40"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11.5px] font-medium text-ink group-hover:text-brand">{topic.name}</div>
                      <div className="truncate text-[9.5px] text-muted">{topic.module_name || "Unassigned"} · {topic.recommended_minutes} min</div>
                    </div>
                    <ImportanceBadge value={topic.importance} />
                    <ArrowRight size={12} className="shrink-0 text-muted group-hover:text-brand" />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <SectionHeader title="What the AI checks" icon={<Sparkles size={16} />} />
            <ul className="space-y-2 text-[11px] leading-relaxed text-muted">
              <li>• Which concepts actually appear in your documents.</li>
              <li>• Where the material emphasises marks, repetition or prerequisites.</li>
              <li>• Whether uploaded question papers contain matching questions — quoted verbatim.</li>
              <li>• Grounded web sources when available; no invented citations.</li>
            </ul>
            <div className="mt-3 rounded-lg border border-line bg-card2/50 p-2.5 text-[10px] text-muted">
              Every generated priority can be changed manually in the subject view. AI suggestions are estimates.
            </div>
          </section>
        </div>
      </div>

      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title={preview?.name ?? "Preview"} description="First 12,000 characters of extracted text" wide>
        <pre className="max-h-[60vh] overflow-auto rounded-xl bg-card2 p-3 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap text-ink/85">{preview?.text}</pre>
      </Modal>
    </div>
  );
}
