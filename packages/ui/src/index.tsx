import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

export { tokens, type SemanticColorKey, type StatusTokenKey } from "./tokens";
export {
  contrastRatio,
  formatContrastRatio,
  parseHexColor,
  relativeLuminance,
  wcagLevel,
  type WcagLevel,
} from "./contrast";

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/* ---------------- Button ---------------- */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const buttonVariants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-white hover:bg-accent-hover focus-visible:ring-teal-500",
  secondary:
    "bg-surface text-slate-700 border border-slate-300 hover:bg-background focus-visible:ring-slate-400",
  ghost: "text-slate-600 hover:bg-slate-100 focus-visible:ring-slate-400",
  danger: "bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500",
};

export function buttonClassName({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(
    "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors motion-reduce:transition-none",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1",
    "disabled:cursor-not-allowed disabled:opacity-45",
    size === "sm" ? "px-2.5 py-1.5 text-[13px]" : "px-4 py-2 text-sm",
    buttonVariants[variant],
    className,
  );
}

export function Button({ variant = "primary", size = "md", className, ...props }: ButtonProps) {
  return <button className={buttonClassName({ variant, size, className })} {...props} />;
}

/* ---------------- Badge ---------------- */
export type BadgeTone = "amber" | "blue" | "violet" | "emerald" | "slate" | "rose";

const badgeTones: Record<BadgeTone, string> = {
  amber: "bg-amber-50 text-amber-700 ring-amber-600/25",
  blue: "bg-blue-50 text-blue-700 ring-blue-600/25",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/25",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-600/25",
  slate: "bg-slate-100 text-slate-600 ring-slate-500/20",
  rose: "bg-rose-50 text-rose-700 ring-rose-600/25",
};

export function Badge({ tone = "slate", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        badgeTones[tone],
      )}
    >
      {children}
    </span>
  );
}

/* ---------------- Card ---------------- */
export function Card({
  title,
  action,
  children,
  className,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border border-border bg-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
        className,
      )}
    >
      {title ? (
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
          {action}
        </header>
      ) : null}
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

/* ---------------- Form controls ---------------- */
export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-9 rounded-lg border border-slate-300 bg-surface px-3 text-sm text-slate-800",
        "placeholder:text-muted focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30",
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-9 rounded-lg border border-slate-300 bg-surface px-2.5 text-sm text-slate-800",
        "focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

/* ---------------- Table primitives ----------------
   虛擬捲動表格不用 <table>（列高固定 + absolute 定位），
   這裡提供欄位格線共用的 class 常數，讓 header 與 row 對齊。 */
export const tableHeaderClass =
  "grid items-center gap-3 border-b border-border bg-background px-4 text-xs font-semibold uppercase tracking-wide text-muted";
export const tableRowClass =
  "grid items-center gap-3 border-b border-slate-100 px-4 text-sm text-slate-700 hover:bg-teal-50/50 cursor-pointer";

/* ---------------- Toast（presentational；狀態由 app 的 Zustand store 管） ---------------- */
export interface ToastItem {
  id: number;
  title: string;
  description?: string;
  tone: "success" | "error" | "info";
}

const toastTones = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  error: "border-rose-200 bg-rose-50 text-rose-900",
  info: "border-blue-200 bg-blue-50 text-blue-900",
} as const;

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div
      className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-80 flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "pointer-events-auto rounded-xl border px-4 py-3 shadow-lg",
            toastTones[t.tone],
          )}
          role="status"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{t.title}</p>
              {t.description ? (
                <p className="mt-0.5 text-[13px] leading-[1.75] opacity-80">{t.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              aria-label="關閉通知"
              className="text-muted hover:text-slate-600"
              onClick={() => onDismiss(t.id)}
            >
              ✕
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Misc ---------------- */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-lg bg-slate-200/70 motion-reduce:animate-none",
        className,
      )}
      aria-hidden
    />
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center gap-1 py-12 text-center">
      <p className="text-sm font-medium text-slate-600">{title}</p>
      {description ? <p className="text-[13px] leading-[1.75] text-muted">{description}</p> : null}
    </div>
  );
}
