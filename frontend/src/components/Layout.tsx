import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  BookOpen,
  CalendarRange,
  ClipboardCheck,
  FlaskConical,
  GraduationCap,
  LayoutDashboard,
  LineChart,
  Menu,
  MessageSquare,
  Moon,
  Network,
  NotebookPen,
  Palette,
  Search,
  Settings,
  Sparkles,
  Sun,
  Upload,
  X,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { ChatAssistant } from "./ChatAssistant";
import { cn, initials } from "../lib/utils";
import { api } from "../lib/api";

const WORKSPACE = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/subjects", label: "My Subjects", icon: BookOpen },
  { to: "/analyzer", label: "Material Analyzer", icon: Upload },
  { to: "/teacher", label: "AI Teacher", icon: GraduationCap },
  { to: "/lab", label: "Interactive Lab", icon: FlaskConical },
  { to: "/mindmaps", label: "Mind Maps", icon: Network },
  { to: "/notes", label: "My Notes", icon: NotebookPen },
  { to: "/planner", label: "Study Planner", icon: CalendarRange },
  { to: "/exam", label: "Smart Exam", icon: ClipboardCheck },
  { to: "/canva", label: "Canva Workspace", icon: Palette },
];

const SYSTEM = [
  { to: "/analytics", label: "Progress Analytics", icon: LineChart },
  { to: "/settings", label: "Settings", icon: Settings },
];

const TITLES: { match: RegExp; title: string; subtitle: string }[] = [
  { match: /^\/$/, title: "Dashboard", subtitle: "Your learning command centre" },
  { match: /^\/subjects\/\d+/, title: "Subject workspace", subtitle: "Modules, topics and materials" },
  { match: /^\/subjects/, title: "My Subjects", subtitle: "Every course you are studying" },
  { match: /^\/analyzer/, title: "Material Analyzer", subtitle: "Turn documents into an exam-focused syllabus" },
  { match: /^\/teacher\/\d+/, title: "AI Teacher", subtitle: "Learn one topic, deeply" },
  { match: /^\/teacher/, title: "AI Teacher", subtitle: "Interactive lessons from your own material" },
  { match: /^\/lab\/\d+/, title: "Interactive Lab", subtitle: "Change the inputs, watch the concept behave" },
  { match: /^\/lab/, title: "Interactive Lab", subtitle: "Hands-on simulations for every topic" },
  { match: /^\/mindmaps/, title: "Mind Maps", subtitle: "See how concepts connect" },
  { match: /^\/notes/, title: "My Notes", subtitle: "Your personal study notebook" },
  { match: /^\/planner/, title: "Study Planner", subtitle: "A realistic timetable that adapts" },
  { match: /^\/exam\/\d+/, title: "Mock Examination", subtitle: "Focused, timed practice" },
  { match: /^\/exam/, title: "Smart Exam", subtitle: "Generate and take mock examinations" },
  { match: /^\/canva/, title: "Canva Workspace", subtitle: "Revision posters, infographics and flashcards" },
  { match: /^\/analytics/, title: "Progress Analytics", subtitle: "Evidence of your progress" },
  { match: /^\/settings/, title: "Settings", subtitle: "Appearance, data and AI configuration" },
];

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-bold tracking-tight text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { theme, toggleTheme, setChatOpen, context } = useApp();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [gemini, setGemini] = useState<{ configured: boolean; model: string } | null>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    api
      .health()
      .then((data) => setGemini(data.gemini))
      .catch(() => setGemini({ configured: false, model: "" }));
  }, []);

  const page = TITLES.find((item) => item.match.test(location.pathname)) ?? TITLES[0];

  const navLink = (item: { to: string; label: string; icon: typeof BookOpen; end?: boolean }) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        className={({ isActive }) =>
          cn(
            "group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[12.5px] font-medium transition-all duration-150",
            isActive
              ? "bg-brandsoft text-brand shadow-[inset_0_0_0_1px_rgba(124,124,255,0.18)]"
              : "text-muted hover:bg-card2 hover:text-ink",
          )
        }
      >
        {({ isActive }) => (
          <>
            <Icon size={16} className={cn("shrink-0 transition-transform group-hover:scale-105", isActive && "text-brand")} />
            <span className="truncate">{item.label}</span>
            {item.to === "/teacher" ? <span className="ml-auto rounded bg-brand/15 px-1 py-0.5 text-[8px] font-bold tracking-wider text-brand">AI</span> : null}
          </>
        )}
      </NavLink>
    );
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-4 pt-5 pb-4">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-cyan-500 text-white shadow-lg shadow-brand/25">
          <GraduationCap size={18} />
        </div>
        <div className="min-w-0">
          <div className="text-[13px] leading-tight font-bold tracking-tight text-ink">SmartStudy AI</div>
          <div className="truncate text-[9.5px] text-muted">Learn Smarter. Score Higher.</div>
        </div>
        <button className="ml-auto rounded-lg p-1 text-muted hover:bg-card2 lg:hidden" onClick={() => setMobileOpen(false)}>
          <X size={16} />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-3">
        <div className="px-2 pt-2 pb-1.5 text-[9px] font-bold tracking-[0.14em] text-muted/70 uppercase">Workspace</div>
        {WORKSPACE.map(navLink)}
        <div className="px-2 pt-4 pb-1.5 text-[9px] font-bold tracking-[0.14em] text-muted/70 uppercase">Insights</div>
        {SYSTEM.map(navLink)}
      </nav>

      <div className="space-y-2 border-t border-line px-3 py-3">
        <div className="flex items-center gap-2 rounded-xl border border-line bg-card2/60 px-2.5 py-2">
          <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", gemini?.configured ? "bg-success" : "bg-danger")} />
          <div className="min-w-0">
            <div className="truncate text-[10px] font-semibold text-ink">{gemini?.configured ? "Gemini connected" : "AI offline"}</div>
            <div className="truncate text-[9px] text-muted">{gemini?.model || "check settings"}</div>
          </div>
        </div>
        <button
          onClick={toggleTheme}
          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[11.5px] font-medium text-muted hover:bg-card2 hover:text-ink"
        >
          <span className="flex items-center gap-2">
            {theme === "dark" ? <Moon size={14} /> : <Sun size={14} />}
            {theme === "dark" ? "Dark theme" : "Light theme"}
          </span>
          <span className="flex h-4 w-7 items-center rounded-full bg-brand/20 p-0.5">
            <span className={cn("h-3 w-3 rounded-full bg-brand transition-transform", theme === "dark" ? "translate-x-3" : "translate-x-0")} />
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-surface">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-line bg-surface2/80 backdrop-blur-xl lg:block">{sidebar}</aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="animate-rise absolute inset-y-0 left-0 w-[260px] border-r border-line bg-surface2">{sidebar}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur-xl sm:px-6">
          <button className="rounded-lg p-1.5 text-muted hover:bg-card2 hover:text-ink lg:hidden" onClick={() => setMobileOpen(true)}>
            <Menu size={18} />
          </button>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-ink">{page.title}</div>
            <div className="hidden truncate text-[10px] text-muted sm:block">{page.subtitle}</div>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            {context.topicName ? (
              <span className="hidden max-w-[220px] items-center gap-1 truncate rounded-lg border border-line bg-card px-2 py-1 text-[10px] text-muted sm:inline-flex">
                <Search size={10} className="text-brand" /> {context.topicName}
              </span>
            ) : null}
            <button
              onClick={() => setChatOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-2.5 py-1.5 text-[11px] font-medium text-ink hover:border-brand/40"
            >
              <MessageSquare size={13} className="text-brand" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>
            <button onClick={toggleTheme} className="rounded-xl border border-line bg-card p-1.5 text-muted hover:text-ink" title="Toggle theme">
              {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <div className="ml-1 grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-brand to-cyan-500 text-[10px] font-bold text-white">
              {initials("Student")}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 sm:py-6">{children}</main>

        <footer className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-[10px] text-muted sm:px-6">
          <span className="flex items-center gap-1.5">
            <Sparkles size={11} className="text-brand" /> SmartStudy AI · Learn Smarter. Understand Deeper. Score Higher.
          </span>
          <span>AI outputs are study aids — always verify against your course material.</span>
        </footer>
      </div>

      <button
        onClick={() => setChatOpen(true)}
        className="fixed right-4 bottom-4 z-30 grid h-11 w-11 place-items-center rounded-full bg-brand text-white shadow-xl shadow-brand/30 transition-transform hover:scale-105 sm:right-6 sm:bottom-6"
        title="Open AI assistant"
      >
        <MessageSquare size={18} />
      </button>
      <ChatAssistant />
    </div>
  );
}
