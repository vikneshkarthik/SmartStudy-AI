import { useEffect, useState } from "react";
import { AlertTriangle, Download, Eye, KeyRound, Moon, Palette, ShieldCheck, Sparkles, Sun, Trash2, Wifi } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { Badge, Button, Card, Field, Modal, SectionHeader, useToast } from "../components/ui";
import { PageHeader } from "../components/Layout";
import { useApp } from "../context/AppContext";
import { cn } from "../lib/utils";

export function SettingsPage() {
  const toast = useToast();
  const desktop = typeof window !== "undefined" ? window.smartstudyDesktop : undefined;
  const { theme, setTheme } = useApp();
  const [settings, setSettings] = useState<{
    theme: "light" | "dark";
    student_name: string;
    study_goal_minutes: number;
    gemini: { configured: boolean; model: string; fallbacks: string[] };
    canva: { configured: boolean; export_formats: string[] };
  } | null>(null);
  const [name, setName] = useState("");
  const [goal, setGoal] = useState(180);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string; model?: string } | null>(null);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [canva, setCanva] = useState<{ configured: boolean; message: string } | null>(null);

  useEffect(() => {
    api
      .settings()
      .then((data) => {
        setSettings(data);
        setName(data.student_name);
        setGoal(data.study_goal_minutes);
      })
      .catch(() => toast.push("Could not load settings", "error"));
    api.canvaStatus().then(setCanva).catch(() => undefined);
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      await api.saveSettings({ student_name: name, study_goal_minutes: goal, theme });
      toast.push("Preferences saved.", "success");
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not save settings", "error");
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await api.testGemini();
      setTestResult(result);
    } catch (err) {
      setTestResult({ ok: false, message: err instanceof ApiError ? err.message : "Connection test failed" });
    } finally {
      setTesting(false);
    }
  };

  const wipe = async () => {
    if (confirmText !== "DELETE") {
      toast.push('Type DELETE to confirm.', "error");
      return;
    }
    try {
      await api.deleteAll();
      setWipeOpen(false);
      setConfirmText("");
      toast.push("All study data deleted.", "success");
      setTimeout(() => window.location.reload(), 800);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not delete the data", "error");
    }
  };

  return (
    <div>
      <PageHeader title="Settings" description="Appearance, AI connection, your data, and the security boundaries of this app." />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <SectionHeader title="Appearance" subtitle="Your theme is stored on this device and in the backend" icon={<Palette size={15} />} />
          <div className="grid grid-cols-2 gap-2">
            {(["dark", "light"] as const).map((option) => (
              <button
                key={option}
                onClick={() => setTheme(option)}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors",
                  theme === option ? "border-brand bg-brandsoft" : "border-line bg-card2/40 hover:border-brand/40",
                )}
              >
                {option === "dark" ? <Moon size={16} className="text-brand" /> : <Sun size={16} className="text-warn" />}
                <div>
                  <div className="text-[11.5px] font-semibold text-ink capitalize">{option} theme</div>
                  <div className="text-[9px] text-muted">{option === "dark" ? "Default, low-glare study mode" : "High-contrast daylight mode"}</div>
                </div>
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-2.5">
            <Field label="Display name">
              <input className="input text-xs" value={name} onChange={(event) => setName(event.target.value)} placeholder="Student" />
            </Field>
            <Field label="Daily study goal (minutes)" hint="Used to frame your weekly study time">
              <input type="number" min={15} max={900} step={15} className="input text-xs" value={goal} onChange={(event) => setGoal(Number(event.target.value) || 180)} />
            </Field>
            <Button size="sm" loading={busy} onClick={save}>Save preferences</Button>
          </div>
        </Card>

        <Card>
          <SectionHeader title="AI connection" subtitle="Gemini runs only on the server — the key never reaches the browser" icon={<Sparkles size={15} />} />
          <div className={cn("rounded-xl border p-3", settings?.gemini.configured ? "border-success/30 bg-success/5" : "border-danger/30 bg-danger/5")}>
            <div className="flex items-center gap-2">
              <span className={cn("h-2 w-2 rounded-full", settings?.gemini.configured ? "bg-success" : "bg-danger")} />
              <span className="text-[11.5px] font-semibold text-ink">
                {settings?.gemini.configured ? "API key configured" : "API key missing"}
              </span>
            </div>
            <div className="mt-1 font-mono text-[10px] text-muted">primary model: {settings?.gemini.model || "—"}</div>
            <div className="mt-0.5 text-[9.5px] text-muted">fallbacks: {settings?.gemini.fallbacks?.join(", ") || "none"}</div>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="soft" loading={testing} onClick={test} icon={<Wifi size={12} />}>Test connection</Button>
            {desktop ? (
              <Badge tone="border-line bg-card2 text-muted"><KeyRound size={9} /> encrypted by Windows secure storage</Badge>
            ) : (
              <Badge tone="border-line bg-card2 text-muted"><KeyRound size={9} /> stored in backend/.env</Badge>
            )}
            {desktop ? (
              <Button size="sm" variant="ghost" onClick={() => desktop.openApiKeySetup()} icon={<KeyRound size={12} />}>Change API key</Button>
            ) : null}
          </div>
          {testResult ? (
            <div className={cn("mt-2 rounded-lg border px-2.5 py-2 text-[10.5px] leading-relaxed", testResult.ok ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger")}>
              {testResult.ok ? `Gemini replied: “${testResult.message}” using ${testResult.model}.` : testResult.message}
            </div>
          ) : null}
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-card2/40 p-2.5">
            <ShieldCheck size={13} className="mt-0.5 shrink-0 text-success" />
            <p className="text-[10px] leading-relaxed text-muted">
              {desktop ? (
                <>
                  The desktop app keeps <span className="font-mono">GEMINI_API_KEY</span> encrypted with Windows secure storage and passes it only to the
                  local backend process at startup. Every AI call is proxied through FastAPI, so no key, prompt or document is exposed to the interface.
                </>
              ) : (
                <>
                  The backend reads <span className="font-mono">GEMINI_API_KEY</span> from <span className="font-mono">backend/.env</span> (git-ignored).
                  Every AI call is proxied through FastAPI, so no key, prompt or document is exposed to client-side JavaScript or public files.
                </>
              )}
            </p>
          </div>
        </Card>

        <Card>
          <SectionHeader title="Your data" subtitle="Export or permanently delete everything" icon={<Download size={15} />} />
          <div className="space-y-2">
            <a href={api.exportUrl()} download="smartstudy-export.json" className="flex items-center justify-between rounded-xl border border-line bg-card2/40 px-3 py-2.5 hover:border-brand/40">
              <div>
                <div className="text-[11.5px] font-semibold text-ink">Export all study data</div>
                <div className="text-[9.5px] text-muted">Subjects, topics, notes, exams, plans and logs as JSON</div>
              </div>
              <Download size={14} className="text-brand" />
            </a>
            <button onClick={() => setWipeOpen(true)} className="flex w-full items-center justify-between rounded-xl border border-danger/25 bg-danger/5 px-3 py-2.5 text-left hover:bg-danger/10">
              <div>
                <div className="text-[11.5px] font-semibold text-danger">Delete all study data</div>
                <div className="text-[9.5px] text-muted">Removes subjects, uploads, notes, plans and exam history</div>
              </div>
              <Trash2 size={14} className="text-danger" />
            </button>
          </div>
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-card2/40 p-2.5">
            <Eye size={13} className="mt-0.5 shrink-0 text-muted" />
            <p className="text-[10px] leading-relaxed text-muted">
              Uploaded files are validated (type, size, PDF signature) and stored on the server. This is a local-first application:
              your material stays on this machine's database unless you configure another <span className="font-mono">DATABASE_URL</span>.
            </p>
          </div>
        </Card>

        <Card>
          <SectionHeader title="Canva workspace" subtitle="Export workflow and API status" icon={<Palette size={15} />} />
          <div className={cn("rounded-xl border p-3 text-[10.5px] leading-relaxed", canva?.configured ? "border-success/30 bg-success/5 text-success" : "border-warn/30 bg-warn/5 text-warn")}>
            {canva?.message ?? "Checking…"}
          </div>
          <ul className="mt-3 space-y-1.5 text-[10.5px] leading-relaxed text-muted">
            <li>• Designs are rendered as real SVG, then exported to PNG, PDF or SVG.</li>
            <li>• Import the export into Canva via Uploads to keep designing.</li>
            <li>• Automatic publishing and direct Canva editing require configured Canva Connect credentials and are not claimed otherwise.</li>
          </ul>
        </Card>
      </div>

      <Modal
        open={wipeOpen}
        onClose={() => setWipeOpen(false)}
        title="Delete all study data?"
        description="This cannot be undone. Subjects, materials, topics, notes, mind maps, plans and exam results are removed."
        footer={
          <>
            <Button variant="ghost" onClick={() => setWipeOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={wipe} disabled={confirmText !== "DELETE"}>Delete everything</Button>
          </>
        }
      >
        <div className="space-y-2">
          <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/5 p-2.5 text-[10.5px] leading-relaxed text-danger">
            <AlertTriangle size={13} className="mt-0.5 shrink-0" />
            Export a copy first if you want to keep your notes and results.
          </div>
          <Field label="Type DELETE to confirm">
            <input className="input text-xs" value={confirmText} onChange={(event) => setConfirmText(event.target.value)} placeholder="DELETE" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
