export function cn(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

export function formatDate(value?: string | null, options?: Intl.DateTimeFormatOptions): string {
  if (!value) return "—";
  const date = new Date(value.length <= 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, options ?? { day: "numeric", month: "short", year: "numeric" });
}

export function daysUntil(value?: string | null): number | null {
  if (!value) return null;
  const target = new Date(`${value.slice(0, 10)}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function formatMinutes(minutes: number): string {
  if (!minutes) return "0m";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function truncate(text: string, length = 120): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

export const IMPORTANCE_TONE: Record<string, string> = {
  HIGH: "border-danger/30 bg-danger/10 text-danger",
  MEDIUM: "border-warn/30 bg-warn/10 text-warn",
  LOW: "border-success/30 bg-success/10 text-success",
};

export const STATUS_TONE: Record<string, string> = {
  COMPLETED: "border-success/30 bg-success/10 text-success",
  IN_PROGRESS: "border-brand/30 bg-brandsoft text-brand",
  NOT_STARTED: "border-line bg-card2 text-muted",
};

export const KIND_TONE: Record<string, string> = {
  LEARN: "border-brand/30 bg-brandsoft text-brand",
  PRACTICAL: "border-cyan-400/30 bg-cyan-400/10 text-cyan-500 dark:text-cyan-300",
  PRACTICE: "border-warn/30 bg-warn/10 text-warn",
  REVISION: "border-success/30 bg-success/10 text-success",
  EXAM: "border-danger/30 bg-danger/10 text-danger",
};

export const KIND_LABEL: Record<string, string> = {
  LEARN: "Learn",
  PRACTICAL: "Lab",
  PRACTICE: "Practice",
  REVISION: "Revision",
  EXAM: "Exam",
};

export const SUBJECT_COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6", "#ef4444"];

export function debounce<A extends unknown[]>(fn: (...args: A) => void, delay: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args: A) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}
