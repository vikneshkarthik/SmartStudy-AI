import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FlaskConical, GraduationCap, Lightbulb, Sparkles, Timer } from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { Lesson, SimulationMeta, SubjectDetail, Topic } from "../lib/types";
import { Badge, Button, Card, EmptyState, ImportanceBadge, SectionHeader, Spinner, useToast } from "../components/ui";
import { PageHeader } from "../components/Layout";
import { SIMULATIONS, SIMULATION_OPTIONS } from "../components/simulations";
import { useApp } from "../context/AppContext";

export function LabPage() {
  const { topicId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { setContext, context } = useApp();

  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [meta, setMeta] = useState<{ simulation: SimulationMeta; why: string; recommended_minutes: number } | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState(false);
  const [switching, setSwitching] = useState(false);

  const id = topicId ? Number(topicId) : null;

  useEffect(() => {
    api
      .subjects()
      .then(async (list) => {
        const details = await Promise.all(list.map((subject) => api.subject(subject.id)));
        setSubjects(details);
      })
      .catch(() => toast.push("Could not load subjects", "error"));
  }, []);

  useEffect(() => {
    if (!id) {
      setTopic(null);
      setMeta(null);
      setLesson(null);
      return;
    }
    setLoading(true);
    Promise.all([api.topic(id), api.lab(id)])
      .then(([topicData, labData]) => {
        setTopic(topicData);
        setMeta({ simulation: labData.simulation, why: labData.why, recommended_minutes: labData.recommended_minutes });
        setContext({ topicId: topicData.id, topicName: topicData.name, subjectId: topicData.subject_id, subjectName: topicData.subject_name });
        return api.lesson(id).then((response) => setLesson(response.lesson));
      })
      .catch((err) => toast.push(err instanceof ApiError ? err.message : "Could not load the lab", "error"))
      .finally(() => setLoading(false));
  }, [id]);

  const topics = useMemo(() => (topic ? [] : subjects.flatMap((subject) => subject.modules.flatMap((module) => module.topics))), [subjects, topic]);

  const Component = meta ? SIMULATIONS[meta.simulation.id]?.component ?? SIMULATIONS.concept_walkthrough.component : null;

  const explain = async (details: string) => {
    if (!id || !meta) throw new Error("No topic selected");
    const response = await api.explainSimulation(id, meta.simulation.title, details);
    return response.explanation;
  };

  const switchSimulation = async (simId: string) => {
    if (!id) return;
    setSwitching(true);
    try {
      const updated = await api.setSimulation(id, simId);
      setMeta((current) => (current ? { ...current, simulation: updated, why: "Chosen by you." } : current));
      toast.push(`Switched to ${updated.title}.`, "success");
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not switch the simulation", "error");
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Interactive Lab"
        description="A working model for every topic: change the inputs, step through the execution and see the output. These are simulations, not videos."
        actions={
          id ? (
            <Link to={`/teacher/${id}`}>
              <Button variant="ghost" icon={<GraduationCap size={14} />}>Open lesson</Button>
            </Link>
          ) : null
        }
      />

      {!id ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <EmptyState
            icon={<FlaskConical size={22} />}
            title="Pick a topic to open its lab"
            description="The AI chooses the simulation that best fits the topic. You can switch to any other lab at any time."
          />
          <Card>
            <SectionHeader title="Your topics" subtitle="Open a lab directly" icon={<Sparkles size={15} />} />
            {topics.length === 0 ? (
              <p className="text-[11px] text-muted">Analyse a material first to create topics.</p>
            ) : (
              <div className="max-h-[520px] space-y-1 overflow-y-auto pr-1">
                {topics.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => navigate(`/lab/${item.id}`)}
                    className="flex w-full items-center gap-2 rounded-lg border border-line bg-card2/40 px-2.5 py-1.5 text-left hover:border-brand/40"
                  >
                    <span className="min-w-0 flex-1 truncate text-[11px] text-ink/85">{item.name}</span>
                    <ImportanceBadge value={item.importance} />
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : loading ? (
        <Card><Spinner label="Loading this topic's lab…" /></Card>
      ) : !meta || !Component || !topic ? (
        <EmptyState icon={<FlaskConical size={20} />} title="Lab unavailable" description="This topic could not be loaded. Try opening it again from the AI Teacher." />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                  <span>{topic.subject_name}</span>
                  {topic.module_name ? <><span>·</span><span>{topic.module_name}</span></> : null}
                </div>
                <div className="truncate text-[13px] font-semibold text-ink">{topic.name}</div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="border-brand/25 bg-brandsoft text-brand"><FlaskConical size={10} /> {meta.simulation.id.replace(/_/g, " ")}</Badge>
                <Badge><Timer size={10} /> {meta.recommended_minutes} min</Badge>
              </div>
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card2/40 px-2.5 py-2">
              <span className="text-[10px] font-semibold tracking-wide text-muted uppercase">Lab</span>
              <select
                value={meta.simulation.id}
                disabled={switching}
                onChange={(event) => switchSimulation(event.target.value)}
                className="min-w-[180px] flex-1 rounded-lg border border-line bg-card px-2 py-1 text-[11px] text-ink"
              >
                {SIMULATION_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
              {switching ? <span className="text-[10px] text-muted">switching…</span> : null}
            </div>

            <Component
              topicId={topic.id}
              topicName={topic.name}
              onExplain={explain}
              lessonSteps={lesson?.steps}
            />
          </Card>

          <div className="space-y-4">
            <Card>
              <SectionHeader title="Why this lab" icon={<Lightbulb size={15} />} />
              <p className="text-[11.5px] leading-relaxed text-ink/85">
                {meta.why || "This simulation exposes the mechanism behind the topic so you can test your own understanding."}
              </p>
              {lesson ? <p className="mt-2 text-[10.5px] leading-relaxed text-muted">{lesson.analogy}</p> : null}
            </Card>

            <Card>
              <SectionHeader title="How to use it" icon={<Sparkles size={15} />} />
              <ol className="space-y-1.5 text-[11px] leading-relaxed text-muted">
                <li><span className="font-semibold text-ink">1.</span> Change one input at a time and predict the output.</li>
                <li><span className="font-semibold text-ink">2.</span> Step through the execution and read the notes.</li>
                <li><span className="font-semibold text-ink">3.</span> Use “Explain this output” to compare your reasoning.</li>
                <li><span className="font-semibold text-ink">4.</span> Reset and reproduce it from memory.</li>
              </ol>
            </Card>

            <Card>
              <SectionHeader title="After the lab" icon={<GraduationCap size={15} />} />
              <div className="space-y-1.5">
                <Button size="sm" variant="soft" className="w-full" onClick={() => navigate(`/teacher/${topic.id}`)}>Read the exam answers</Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="w-full"
                  onClick={async () => {
                    await api.logStudy(topic.id, 30, "PRACTICAL");
                    toast.push("30 practical minutes logged.", "success");
                  }}
                >
                  Log 30 lab minutes
                </Button>
                <Link to="/exam" className="block">
                  <Button size="sm" variant="ghost" className="w-full">Test it in a mock exam</Button>
                </Link>
              </div>
            </Card>
          </div>
        </div>
      )}
      {context.topicName && id && context.topicId !== id ? (
        <p className="mt-3 text-[10px] text-muted">Context updated to {context.topicName}.</p>
      ) : null}
    </div>
  );
}
