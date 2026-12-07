import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import { cn } from "../lib/utils";

/* ------------------------------------------------------------------ buttons */
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "soft" | "ghost" | "danger";
  size?: "sm" | "md";
  loading?: boolean;
  icon?: ReactNode;
};

export function Button({ variant = "primary", size = "md", loading, icon, className, children, disabled, ...rest }: ButtonProps) {
  const variantClass = {
    primary: "btn-primary",
    soft: "btn-soft",
    ghost: "btn-ghost",
    danger: "btn-danger",
  }[variant];
  return (
    <button
      className={cn(variantClass, size === "sm" && "px-2.5 py-1.5 text-xs", className)}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 size={14} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ cards */
export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("card p-5", className)} {...rest}>
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
  icon,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex items-start justify-between gap-3", className)}>
      <div className="flex items-start gap-2.5">
        {icon ? <div className="mt-0.5 text-brand">{icon}</div> : null}
        <div>
          <h3 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs leading-relaxed text-muted">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ badges */
export function Badge({ children, tone = "border-line bg-card2 text-muted", className }: { children: ReactNode; tone?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold tracking-wide", tone, className)}>
      {children}
    </span>
  );
}

export function ImportanceBadge({ value }: { value: string }) {
  const tone = {
    HIGH: "border-danger/30 bg-danger/10 text-danger",
    MEDIUM: "border-warn/30 bg-warn/10 text-warn",
    LOW: "border-success/30 bg-success/10 text-success",
  }[value] ?? "border-line bg-card2 text-muted";
  return <Badge tone={tone}>{value}</Badge>;
}

export function StatusBadge({ value }: { value: string }) {
  const label = value.replace("_", " ").toLowerCase();
  const tone = {
    COMPLETED: "border-success/30 bg-success/10 text-success",
    IN_PROGRESS: "border-brand/30 bg-brandsoft text-brand",
    NOT_STARTED: "border-line bg-card2 text-muted",
  }[value] ?? "border-line bg-card2 text-muted";
  return <Badge tone={tone} className="capitalize">{label}</Badge>;
}

/* ------------------------------------------------------------------ progress */
export function Progress({ value, className, tone = "bg-brand" }: { value: number; className?: string; tone?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-card2", className)}>
      <div className={cn("h-full rounded-full transition-all duration-500", tone)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function ProgressRing({ value, size = 92, stroke = 8, label }: { value: number; size?: number; stroke?: number; label?: string }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, value)) / 100) * circumference;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--brand)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-lg font-bold text-ink">{Math.round(value)}%</div>
        {label ? <div className="text-[9px] font-medium tracking-wide text-muted uppercase">{label}</div> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ states */
export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted">
      <Loader2 size={16} className="animate-spin text-brand" />
      {label ?? "Working…"}
    </div>
  );
}

export function LoadingBlock({ title, steps }: { title: string; steps?: string[] }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!steps?.length) return;
    const timer = setInterval(() => setIndex((value) => (value + 1) % steps.length), 2600);
    return () => clearInterval(timer);
  }, [steps]);
  return (
    <div className="card p-6">
      <div className="flex items-center gap-3">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-brandsoft">
          <Loader2 size={18} className="animate-spin text-brand" />
        </div>
        <div>
          <div className="text-sm font-semibold text-ink">{title}</div>
          {steps?.length ? <div className="text-xs text-muted">{steps[index]}</div> : null}
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {[0, 1, 2].map((row) => (
          <div key={row} className="h-2.5 rounded-full bg-card2" style={{ width: `${90 - row * 18}%` }}>
            <div className="h-full w-1/3 rounded-full shimmer" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-card2/40 px-6 py-10 text-center">
      {icon ? <div className="grid h-11 w-11 place-items-center rounded-2xl bg-card text-brand">{icon}</div> : null}
      <div className="text-sm font-semibold text-ink">{title}</div>
      {description ? <p className="max-w-sm text-xs leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ modal */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handler);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        className={cn("card animate-rise max-h-[90vh] w-full overflow-y-auto rounded-b-none p-0 sm:rounded-2xl", wide ? "max-w-3xl" : "max-w-lg")}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-ink">{title}</h3>
            {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-muted hover:bg-card2 hover:text-ink">
            <X size={16} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ inputs */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-muted">{hint}</span> : null}
    </label>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; icon?: ReactNode }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-card2/60 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
            value === tab.id ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, hint, icon, tone }: { label: string; value: ReactNode; hint?: string; icon?: ReactNode; tone?: string }) {
  return (
    <div className="card card-hover p-4">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">{label}</span>
        <span className={cn("grid h-7 w-7 place-items-center rounded-lg bg-card2", tone ?? "text-brand")}>{icon}</span>
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-ink">{value}</div>
      {hint ? <div className="mt-0.5 text-[11px] text-muted">{hint}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ toasts */
type Toast = { id: number; message: string; tone: "success" | "error" | "info" };
const ToastContext = createContext<{ push: (message: string, tone?: Toast["tone"]) => void }>({ push: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((message: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setItems((current) => [...current, { id, message, tone }]);
    setTimeout(() => setItems((current) => current.filter((item) => item.id !== id)), 5200);
  }, []);
  const value = useMemo(() => ({ push }), [push]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[320px] flex-col gap-2">
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              "animate-rise pointer-events-auto flex items-start gap-2 rounded-xl border bg-card px-3.5 py-3 text-xs shadow-lg",
              item.tone === "error" && "border-danger/40 text-danger",
              item.tone === "success" && "border-success/40 text-success",
              item.tone === "info" && "border-line text-ink",
            )}
          >
            {item.tone === "error" ? <AlertCircle size={15} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={15} className="mt-0.5 shrink-0" />}
            <span className="leading-relaxed">{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
