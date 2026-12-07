import { useEffect, useRef, useState } from "react";
import { Check, FileDown, Highlighter, List, ListChecks, NotebookPen, Plus, Search, Star, Trash2, Type } from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { Note, SubjectDetail } from "../lib/types";
import { Badge, Button, Card, EmptyState, Field, useToast } from "../components/ui";
import { PageHeader } from "../components/Layout";
import { Markdown } from "../lib/markdown";
import { textToPdf } from "../lib/export";
import { formatDate } from "../lib/utils";

export function NotesPage() {
  const toast = useToast();
  const [notes, setNotes] = useState<Note[]>([]);
  const [active, setActive] = useState<Note | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"saved" | "saving" | "dirty">("saved");
  const [preview, setPreview] = useState(false);
  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipSave = useRef(true);

  const load = async (search = "") => {
    setLoading(true);
    try {
      const list = await api.notes({ q: search || undefined });
      setNotes(list);
      if (!active && list.length) setActive(list[0]);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not load notes", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    api
      .subjects()
      .then(async (list) => setSubjects(await Promise.all(list.map((subject) => api.subject(subject.id)))))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!active) return;
    skipSave.current = true;
    setStatus("saved");
  }, [active?.id]);

  useEffect(() => {
    if (!active) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    setStatus("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setStatus("saving");
      try {
        const updated = await api.updateNote(active.id, { title: active.title, content: active.content, subject_id: active.subject_id, tags: active.tags });
        setStatus("saved");
        setNotes((current) => current.map((note) => (note.id === updated.id ? updated : note)));
      } catch {
        setStatus("dirty");
        toast.push("Autosave failed — check the server connection.", "error");
      }
    }, 900);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [active?.title, active?.content, active?.subject_id, active?.tags]);

  const create = async () => {
    try {
      const note = await api.createNote({ title: "New note", content: "" });
      setNotes((current) => [note, ...current]);
      setActive(note);
      setPreview(false);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not create the note", "error");
    }
  };

  const remove = async () => {
    if (!active) return;
    try {
      await api.deleteNote(active.id);
      const remaining = notes.filter((note) => note.id !== active.id);
      setNotes(remaining);
      setActive(remaining[0] ?? null);
      toast.push("Note deleted.", "success");
    } catch {
      toast.push("Could not delete the note", "error");
    }
  };

  const insert = (before: string, after = "", placeholder = "text") => {
    if (!active) return;
    const textarea = document.getElementById("note-editor") as HTMLTextAreaElement | null;
    const content = active.content ?? "";
    const start = textarea?.selectionStart ?? content.length;
    const end = textarea?.selectionEnd ?? content.length;
    const selected = content.slice(start, end) || placeholder;
    const next = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
    setActive({ ...active, content: next });
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const topics = active?.subject_id ? subjects.find((subject) => subject.id === active.subject_id)?.modules.flatMap((module) => module.topics) ?? [] : [];

  return (
    <div>
      <PageHeader
        title="My Notes"
        description="Autosaving notes linked to your subjects and topics. Use ==highlight==, checklists and headings; export any note as a PDF."
        actions={
          <>
            <Button variant="ghost" icon={<FileDown size={14} />} disabled={!active} onClick={() => active && textToPdf(active.title, active.content, `${active.title.replace(/[^\w-]+/g, "-").slice(0, 50) || "note"}.pdf`)}>
              Export PDF
            </Button>
            <Button icon={<Plus size={14} />} onClick={create}>New note</Button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
        <Card className="h-fit p-3">
          <div className="relative mb-2">
            <Search size={13} className="absolute top-2.5 left-2.5 text-muted" />
            <input
              className="input pl-8 text-xs"
              placeholder="Search notes"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                void load(event.target.value);
              }}
            />
          </div>
          {loading && notes.length === 0 ? (
            <div className="p-3 text-[11px] text-muted">Loading notes…</div>
          ) : notes.length === 0 ? (
            <div className="p-3 text-[11px] leading-relaxed text-muted">No notes yet. Create one, or save a lesson from the AI Teacher.</div>
          ) : (
            <div className="max-h-[560px] space-y-1 overflow-y-auto pr-1">
              {notes.map((note) => (
                <button
                  key={note.id}
                  onClick={() => setActive(note)}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    active?.id === note.id ? "border-brand bg-brandsoft" : "border-line bg-card2/40 hover:border-brand/40"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {note.pinned ? <Star size={10} className="shrink-0 fill-warn text-warn" /> : null}
                    <span className="truncate text-[11.5px] font-medium text-ink">{note.title || "Untitled note"}</span>
                  </div>
                  <div className="mt-0.5 truncate text-[9.5px] text-muted">{note.content.replace(/[#*=\-\n]/g, " ").slice(0, 70) || "Empty note"}</div>
                  <div className="mt-1 text-[9px] text-muted">{formatDate(note.updated_at)}</div>
                </button>
              ))}
            </div>
          )}
        </Card>

        {!active ? (
          <Card>
            <EmptyState icon={<NotebookPen size={22} />} title="Open or create a note" description="Write your own summary, or save a lesson from the AI Teacher to start from its structure." action={<Button onClick={create} icon={<Plus size={14} />}>New note</Button>} />
          </Card>
        ) : (
          <Card className="min-w-0 p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <input
                value={active.title}
                onChange={(event) => setActive({ ...active, title: event.target.value })}
                className="min-w-0 flex-1 border-none bg-transparent text-[17px] font-bold tracking-tight text-ink focus:outline-none"
                placeholder="Note title"
              />
              <div className="flex items-center gap-1.5">
                <Badge tone={status === "saved" ? "border-success/30 bg-success/10 text-success" : "border-warn/30 bg-warn/10 text-warn"}>
                  {status === "saving" ? "Saving…" : status === "saved" ? <><Check size={9} /> Saved</> : "Unsaved"}
                </Badge>
                <button
                  onClick={() => setActive({ ...active, pinned: !active.pinned })}
                  className={`rounded-lg p-1.5 ${active.pinned ? "text-warn" : "text-muted hover:text-ink"}`}
                  title="Pin note"
                >
                  <Star size={14} className={active.pinned ? "fill-warn" : ""} />
                </button>
                <button onClick={remove} className="rounded-lg p-1.5 text-muted hover:text-danger" title="Delete note">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className="mb-3 grid gap-2 sm:grid-cols-2">
              <Field label="Subject">
                <select
                  className="input text-xs"
                  value={active.subject_id ?? ""}
                  onChange={(event) => setActive({ ...active, subject_id: event.target.value ? Number(event.target.value) : null, topic_id: null })}
                >
                  <option value="">No subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>{subject.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Linked topic">
                <select
                  className="input text-xs"
                  value={active.topic_id ?? ""}
                  onChange={(event) => setActive({ ...active, topic_id: event.target.value ? Number(event.target.value) : null })}
                >
                  <option value="">None</option>
                  {topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>{topic.name}</option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="mb-2 flex flex-wrap items-center gap-1">
              <button onClick={() => insert("**", "**", "bold")} className="rounded-lg border border-line bg-card px-2 py-1 text-[10px] text-muted hover:text-ink" title="Bold"><Type size={11} /></button>
              <button onClick={() => insert("- ", "", "point")} className="rounded-lg border border-line bg-card px-2 py-1 text-[10px] text-muted hover:text-ink" title="Bullet"><List size={11} /></button>
              <button onClick={() => insert("- [ ] ", "", "task")} className="rounded-lg border border-line bg-card px-2 py-1 text-[10px] text-muted hover:text-ink" title="Checklist"><ListChecks size={11} /></button>
              <button onClick={() => insert("==", "==", "important")} className="rounded-lg border border-line bg-card px-2 py-1 text-[10px] text-muted hover:text-ink" title="Highlight"><Highlighter size={11} /></button>
              <button onClick={() => insert("## ", "", "Heading")} className="rounded-lg border border-line bg-card px-2 py-1 text-[10px] text-muted hover:text-ink" title="Heading">H</button>
              <button
                onClick={() => setPreview((value) => !value)}
                className={`ml-auto rounded-lg border px-2 py-1 text-[10px] font-semibold ${preview ? "border-brand bg-brandsoft text-brand" : "border-line bg-card text-muted"}`}
              >
                {preview ? "Edit" : "Preview"}
              </button>
            </div>

            {preview ? (
              <div className="min-h-[300px] rounded-xl border border-line bg-card2/30 p-3">
                <Markdown text={active.content || "Nothing written yet."} />
              </div>
            ) : (
              <textarea
                id="note-editor"
                value={active.content}
                onChange={(event) => setActive({ ...active, content: event.target.value })}
                rows={16}
                placeholder="Start writing. Markdown-lite is supported: **bold**, - bullets, - [ ] checklists, ==highlight==, ## headings."
                className="w-full resize-y rounded-xl border border-line bg-card2/30 p-3 font-mono text-[12px] leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none"
              />
            )}

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-muted">
              <span>{active.content.trim().split(/\s+/).filter(Boolean).length} words · last saved {formatDate(active.updated_at)}</span>
              <span>{active.topic_id ? "Linked to an AI Teacher topic" : "Not linked to a topic"}</span>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
