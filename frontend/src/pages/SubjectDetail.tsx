import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarRange,
  ChevronDown,
  ClipboardCheck,
  FileText,
  FlaskConical,
  GraduationCap,
  Network,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { SubjectDetail, Topic } from "../lib/types";
import { Badge, Button, EmptyState, ImportanceBadge, Modal, Progress, SectionHeader, StatusBadge, useToast } from "../components/ui";
import { formatBytes, formatDate, formatMinutes } from "../lib/utils";
import { useApp } from "../context/AppContext";

export function SubjectDetailPage() {
  const { subjectId } = useParams();
  const id = Number(subjectId);
  const [subject, setSubject] = useState<SubjectDetail | null>(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [materialToDelete, setMaterialToDelete] = useState<number | null>(null);
  const [topicFilter, setTopicFilter] = useState<"ALL" | "HIGH" | "MEDIUM" | "LOW">("ALL");
  const { setContext } = useApp();
  const navigate = useNavigate();
  const toast = useToast();

  const load = () => {
    api
      .subject(id)
      .then((data) => {
        setSubject(data);
        setExpanded((current) => {
          if (Object.keys(current).length) return current;
          const initial: Record<number, boolean> = {};
          data.modules.forEach((module, index) => {
            initial[module.id] = index === 0;
          });
          return initial;
        });
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Subject not found"));
  };

  useEffect(load, [id]);

  const openTeacher = (topic: Topic) => {
    setContext({ subjectId: id, subjectName: subject?.name ?? "", topicId: topic.id, topicName: topic.name });
    navigate(`/teacher/${topic.id}`);
  };

  const openLab = (topic: Topic) => {
    setContext({ subjectId: id, subjectName: subject?.name ?? "", topicId: topic.id, topicName: topic.name });
    navigate(`/lab/${topic.id}`);
  };

  const deleteMaterial = async () => {
    if (!materialToDelete) return;
    try {
      await api.deleteMaterial(materialToDelete);
      setMaterialToDelete(null);
      toast.push("Material removed.", "success");
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not delete the material", "error");
    }
  };

  if (error) {
    return (
      <EmptyState
        icon={<FileText size={18} />}
        title="Subject unavailable"
        description={error}
        action={<Link to="/subjects"><Button>Back to subjects</Button></Link>}
      />
    );
  }

  if (!subject) return <div className="h-64 animate-pulse rounded-2xl bg-card" />;

  const topics = [...subject.modules.flatMap((module) => module.topics), ...subject.unassigned_topics];
  const filtered = subject.modules.map((module) => ({
    ...module,
    topics: module.topics.filter((topic) => topicFilter === "ALL" || topic.importance === topicFilter),
  }));

  return (
    <div className="space-y-5">
      <Link to="/subjects" className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted hover:text-ink">
        <ArrowLeft size={13} /> All subjects
      </Link>

      <header className="card relative overflow-hidden p-5">
        <span className="absolute inset-x-0 top-0 h-1" style={{ background: subject.color }} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-ink">{subject.name}</h1>
              {subject.code ? <Badge>{subject.code}</Badge> : null}
              {subject.exam_date ? (
                <Badge tone="border-warn/30 bg-warn/10 text-warn">Exam {formatDate(subject.exam_date)}</Badge>
              ) : null}
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{subject.description || "No description yet."}</p>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-muted">
              <span><strong className="text-ink">{topics.length}</strong> topics</span>
              <span><strong className="text-ink">{subject.high_priority}</strong> high priority</span>
              <span><strong className="text-ink">{subject.materials.length}</strong> materials</span>
              <span><strong className="text-ink">{subject.completed_topics}</strong> completed</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/analyzer"><Button variant="soft" icon={<Upload size={14} />}>Add material</Button></Link>
            <Link to="/planner"><Button variant="ghost" icon={<CalendarRange size={14} />}>Plan</Button></Link>
            <Link to="/exam"><Button variant="ghost" icon={<ClipboardCheck size={14} />}>Mock exam</Button></Link>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Progress value={subject.progress} className="flex-1" />
          <span className="text-[11px] font-semibold text-ink">{subject.progress}% complete</span>
        </div>
      </header>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="card p-5 xl:col-span-2">
          <SectionHeader
            title="Syllabus hierarchy"
            subtitle="Modules → topics with AI-scored exam importance"
            icon={<Sparkles size={16} />}
            action={
              <div className="flex gap-1 rounded-lg border border-line bg-card2/60 p-0.5">
                {(["ALL", "HIGH", "MEDIUM", "LOW"] as const).map((level) => (
                  <button
                    key={level}
                    onClick={() => setTopicFilter(level)}
                    className={`rounded-md px-2 py-1 text-[10px] font-semibold ${topicFilter === level ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink"}`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            }
          />

          {topics.length === 0 ? (
            <EmptyState
              icon={<Upload size={16} />}
              title="No topics yet"
              description="Upload the course PDF or slides and run the Material Analyzer to build this hierarchy."
              action={<Link to="/analyzer"><Button size="sm">Analyse material</Button></Link>}
            />
          ) : (
            <div className="space-y-2">
              {filtered.map((module) => {
                const open = expanded[module.id] ?? false;
                const completed = module.topics.filter((topic) => topic.status === "COMPLETED").length;
                return (
                  <div key={module.id} className="overflow-hidden rounded-xl border border-line">
                    <button
                      onClick={() => setExpanded({ ...expanded, [module.id]: !open })}
                      className="flex w-full items-center gap-2.5 bg-card2/50 px-3 py-2.5 text-left hover:bg-card2"
                    >
                      <ChevronDown size={14} className={`shrink-0 text-muted transition-transform ${open ? "" : "-rotate-90"}`} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12.5px] font-semibold text-ink">{module.name}</div>
                        <div className="truncate text-[10px] text-muted">
                          {module.topics.length} topics · {completed} completed
                          {module.summary ? ` · ${module.summary}` : ""}
                        </div>
                      </div>
                      <Badge>{module.topics.filter((t) => t.importance === "HIGH").length} high</Badge>
                    </button>
                    {open ? (
                      <div className="divide-y divide-line">
                        {module.topics.length === 0 ? (
                          <div className="px-3 py-3 text-[11px] text-muted">No topics match this filter.</div>
                        ) : (
                          module.topics.map((topic) => (
                            <div key={topic.id} className="group flex flex-wrap items-center gap-2 px-3 py-2.5 hover:bg-card2/40">
                              <button onClick={() => openTeacher(topic)} className="min-w-0 flex-1 text-left">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-[12px] font-medium text-ink group-hover:text-brand">{topic.name}</span>
                                  <ImportanceBadge value={topic.importance} />
                                </div>
                                <div className="mt-0.5 line-clamp-1 text-[10px] text-muted">{topic.summary}</div>
                              </button>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <StatusBadge value={topic.status} />
                                <span className="hidden text-[10px] text-muted sm:inline">{formatMinutes(topic.recommended_minutes)}</span>
                                {topic.pyq_references.length ? <Badge tone="border-brand/25 bg-brandsoft text-brand">PYQ {topic.pyq_references.length}</Badge> : null}
                                <button onClick={() => openLab(topic)} title="Open interactive lab" className="rounded-lg p-1 text-muted hover:bg-brandsoft hover:text-brand">
                                  <FlaskConical size={13} />
                                </button>
                                <button onClick={() => openTeacher(topic)} title="Teach me" className="rounded-lg p-1 text-muted hover:bg-brandsoft hover:text-brand">
                                  <GraduationCap size={13} />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="space-y-4">
          <section className="card p-5">
            <SectionHeader title="Materials" subtitle="Source documents for this subject" icon={<FileText size={16} />} />
            {subject.materials.length === 0 ? (
              <p className="text-[11.5px] text-muted">No documents yet.</p>
            ) : (
              <div className="space-y-1.5">
                {subject.materials.map((material) => (
                  <div key={material.id} className="group flex items-center gap-2 rounded-lg border border-line bg-card2/40 px-2.5 py-2">
                    <FileText size={13} className="shrink-0 text-brand" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-medium text-ink">{material.original_name}</div>
                      <div className="text-[9.5px] text-muted">
                        {material.kind.toUpperCase()} · {material.pages || "?"} pages · {formatBytes(material.size_bytes)}
                        {material.is_question_paper ? " · question paper" : ""}
                      </div>
                    </div>
                    <button onClick={() => setMaterialToDelete(material.id)} className="rounded p-1 text-muted opacity-0 group-hover:opacity-100 hover:text-danger">
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <SectionHeader title="Next actions" icon={<Sparkles size={16} />} />
            <div className="space-y-2">
              <Link to="/mindmaps" className="flex items-center gap-2 rounded-xl border border-line bg-card2/40 px-3 py-2.5 text-[11.5px] font-medium text-ink hover:border-brand/40">
                <Network size={14} className="text-brand" /> Build a mind map from this subject
              </Link>
              <Link to="/canva" className="flex items-center gap-2 rounded-xl border border-line bg-card2/40 px-3 py-2.5 text-[11.5px] font-medium text-ink hover:border-brand/40">
                <Sparkles size={14} className="text-brand" /> Create a revision poster
              </Link>
              {topics[0] ? (
                <button onClick={() => openTeacher(topics[0])} className="flex w-full items-center gap-2 rounded-xl border border-line bg-card2/40 px-3 py-2.5 text-left text-[11.5px] font-medium text-ink hover:border-brand/40">
                  <GraduationCap size={14} className="text-brand" /> Start with {topics[0].name}
                </button>
              ) : null}
            </div>
          </section>
        </div>
      </div>

      <Modal
        open={materialToDelete !== null}
        onClose={() => setMaterialToDelete(null)}
        title="Remove this material?"
        description="Topics already generated from it stay, but the source text will no longer be available to the AI teacher."
        footer={
          <>
            <Button variant="ghost" onClick={() => setMaterialToDelete(null)}>Cancel</Button>
            <Button variant="danger" onClick={deleteMaterial}>Remove</Button>
          </>
        }
      />
    </div>
  );
}
