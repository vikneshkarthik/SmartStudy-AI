import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type Theme = "light" | "dark";
export interface StudyContext {
  subjectId: number | null;
  subjectName: string;
  topicId: number | null;
  topicName: string;
}

interface AppValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  context: StudyContext;
  setContext: (context: Partial<StudyContext>) => void;
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
}

const AppContext = createContext<AppValue | null>(null);
const THEME_KEY = "smartstudy-theme";
const CONTEXT_KEY = "smartstudy-context";

function readTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "light" || stored === "dark") return stored;
  return "dark";
}

function readContext(): StudyContext {
  try {
    const raw = localStorage.getItem(CONTEXT_KEY);
    if (raw) return { subjectId: null, subjectName: "", topicId: null, topicName: "", ...JSON.parse(raw) };
  } catch {
    /* ignore malformed state */
  }
  return { subjectId: null, subjectName: "", topicId: null, topicName: "" };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readTheme);
  const [context, setContextState] = useState<StudyContext>(readContext);
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const setTheme = useCallback((value: Theme) => setThemeState(value), []);
  const toggleTheme = useCallback(() => setThemeState((current) => (current === "dark" ? "light" : "dark")), []);

  const setContext = useCallback((update: Partial<StudyContext>) => {
    setContextState((current) => {
      const next = { ...current, ...update };
      localStorage.setItem(CONTEXT_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme, context, setContext, chatOpen, setChatOpen }),
    [theme, setTheme, toggleTheme, context, setContext, chatOpen],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
