import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, CalendarClock, FileText, Layers, Plus, Trash2, Upload } from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { Subject } from "../lib/types";
import { Badge, Button, EmptyState, Field, Modal, Progress, SectionHeader, useToast } from "../components/ui";
import { PageHeader } from "../components/Layout";
import { daysUntil, formatDate, SUBJECT_COLORS } from "../lib/utils";

export function Subjects() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", code: "", description: "", exam_date: "", color: SUBJECT_COLORS[0] });
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Subject | null>(null);
  const toast = useToast();

  const load = () => {
    setLoading(true);
    api
      .subjects()
      .then(setSubjects)
      .catch((err) => toast.push(err instanceof ApiError ? err.message : "Could not load subjects", "error"))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const create = async () => {
    if (!form.name.trim()) {
      toast.push("Give the subject a name first.", "error");
      return;
    }
    setSaving(true);
    try {
      await api.createSubject({
        name: form.name.trim(),
        code: form.code.trim(),
        description: form.description.trim(),
        exam_date: form.exam_date || null,
        color: form.color,
      });
      toast.push("Subject created. Upload materials to build its syllabus.", "success");
      setOpen(false);
      setForm({ name: "", code: "", description: "", exam_date: "", color: SUBJECT_COLORS[0] });
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not create the subject", "error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!confirmDelete) return;
    try {
      await api.deleteSubject(confirmDelete.id);
      toast.push("Subject deleted with all its materials and topics.", "success");
      setConfirmDelete(null);
      load();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not delete the subject", "error");
    }
  };

  return (
    <div>
      <PageHeader
        title="My Subjects"
        description="Each subject holds your materials, the AI-generated topic hierarchy and your progress."
        actions={
          <>
            <Link to="/analyzer">
              <Button variant="ghost" icon={<Upload size={14} />}>Upload material</Button>
            </Link>
            <Button icon={<Plus size={14} />} onClick={() => setOpen(true)}>
              New subject
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-44 animate-pulse rounded-2xl bg-card" />
          ))}
        </div>
      ) : subjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={20} />}
          title="No subjects yet"
          description="Create a subject, then upload its PDF or PowerPoint. The AI will extract modules and topics, score their exam importance and build your teacher workspace."
          action={<Button onClick={() => setOpen(true)} icon={<Plus size={14} />}>Create my first subject</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {subjects.map((subject) => {
            const days = daysUntil(subject.exam_date);
            return (
              <div key={subject.id} className="card card-hover group relative overflow-hidden p-5">
                <span className="absolute inset-x-0 top-0 h-1" style={{ background: subject.color }} />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link to={`/subjects/${subject.id}`} className="block truncate text-[15px] font-semibold text-ink hover:text-brand">
                      {subject.name}
                    </Link>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted">
                      {subject.code ? <span className="font-mono">{subject.code}</span> : null}
                      {subject.code && subject.exam_date ? <span>·</span> : null}
                      {subject.exam_date ? (
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock size={10} /> {formatDate(subject.exam_date)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <button
                    onClick={() => setConfirmDelete(subject)}
                    className="rounded-lg p-1 text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:bg-danger/10 hover:text-danger"
                    title="Delete subject"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                <p className="mt-2 line-clamp-2 min-h-[32px] text-[11.5px] leading-relaxed text-muted">
                  {subject.description || "No description yet."}
                </p>

                <div className="mt-3 flex items-center gap-3">
                  <Progress value={subject.progress} className="flex-1" />
                  <span className="text-[11px] font-semibold text-ink">{subject.progress}%</span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <Badge tone="border-line bg-card2 text-muted"><Layers size={10} /> {subject.topic_count} topics</Badge>
                  <Badge tone="border-line bg-card2 text-muted"><FileText size={10} /> {subject.material_count} files</Badge>
                  <Badge tone="border-danger/25 bg-danger/10 text-danger">{subject.high_priority} high</Badge>
                  {days !== null ? (
                    <Badge tone={days <= 7 ? "border-warn/30 bg-warn/10 text-warn" : "border-line bg-card2 text-muted"}>{days}d to exam</Badge>
                  ) : null}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <span className="text-[10px] text-muted">{subject.completed_topics} completed</span>
                  <Link to={`/subjects/${subject.id}`} className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand">
                    Open <ArrowRight size={12} />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Create a subject"
        description="One subject per course or module. You can add the exam date now or later."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={saving} onClick={create}>Create subject</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Subject name">
            <input className="input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Computer Organization" autoFocus />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Course code">
              <input className="input" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} placeholder="CS304" />
            </Field>
            <Field label="Exam date">
              <input type="date" className="input" value={form.exam_date} onChange={(event) => setForm({ ...form, exam_date: event.target.value })} />
            </Field>
          </div>
          <Field label="Description" hint="What does this course cover?">
            <textarea className="input min-h-[70px]" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
          <Field label="Colour">
            <div className="flex flex-wrap gap-2">
              {SUBJECT_COLORS.map((color) => (
                <button
                  key={color}
                  onClick={() => setForm({ ...form, color })}
                  className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 ${form.color === color ? "border-ink" : "border-transparent"}`}
                  style={{ background: color }}
                  aria-label={`colour ${color}`}
                />
              ))}
            </div>
          </Field>
        </div>
      </Modal>

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title={`Delete ${confirmDelete?.name ?? "subject"}?`}
        description="This removes its materials, modules, topics, notes links and exam history. This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Keep it</Button>
            <Button variant="danger" onClick={remove}>Delete subject</Button>
          </>
        }
      />
    </div>
  );
}
