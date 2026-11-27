import { forwardRef, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, CheckCircle2, ChevronDown, Info, Loader2, X, XCircle } from "lucide-react";

export const cx = (...parts) => parts.filter(Boolean).join(" ");

/* ------------------------------------------------------------------ Button */

const BUTTON_VARIANTS = {
  primary:
    "bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800 disabled:bg-brand-600/50 dark:disabled:bg-brand-600/40",
  secondary:
    "border border-ink-200 bg-white text-ink-700 shadow-sm hover:bg-ink-50 hover:border-ink-300 dark:border-ink-700 dark:bg-ink-900 dark:text-ink-200 dark:hover:bg-ink-800",
  ghost: "text-ink-600 hover:bg-ink-100 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-ink-800 dark:hover:text-white",
  danger: "bg-rose-600 text-white shadow-sm hover:bg-rose-700 disabled:bg-rose-600/50",
  "danger-ghost": "text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10",
};
const BUTTON_SIZES = {
  sm: "h-8 gap-1.5 rounded-lg px-2.5 text-[13px]",
  md: "h-9 gap-2 rounded-lg px-3.5 text-sm",
  lg: "h-11 gap-2 rounded-xl px-5 text-[15px]",
  icon: "h-9 w-9 justify-center rounded-lg",
  "icon-sm": "h-8 w-8 justify-center rounded-lg",
};

export const Button = forwardRef(function Button(
  { variant = "secondary", size = "md", loading = false, icon: IconCmp, className, children, disabled, type = "button", ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cx(
        "inline-flex shrink-0 select-none items-center font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : IconCmp ? <IconCmp className="h-4 w-4" aria-hidden /> : null}
      {children}
    </button>
  );
});

/* ------------------------------------------------------------------- Badge */

const TONES = {
  good: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/25",
  warn: "bg-amber-50 text-amber-800 ring-amber-600/25 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/25",
  bad: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/25",
  brand: "bg-brand-50 text-brand-700 ring-brand-600/20 dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-400/25",
  neutral: "bg-ink-100 text-ink-600 ring-ink-500/15 dark:bg-ink-800 dark:text-ink-300 dark:ring-ink-600/40",
};
const DOTS = { good: "bg-emerald-500", warn: "bg-amber-500", bad: "bg-rose-500", brand: "bg-brand-500", neutral: "bg-ink-400" };

export function Badge({ tone = "neutral", dot = false, className, children }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset", TONES[tone], className)}>
      {dot && <span className={cx("h-1.5 w-1.5 rounded-full", DOTS[tone])} aria-hidden />}
      {children}
    </span>
  );
}

export function ScorePill({ score, classification, size = "md" }) {
  const tone = classification === "Strong Match" ? "good" : classification === "Moderate" ? "warn" : "bad";
  return (
    <span
      title={`${classification} · ${score}%`}
      className={cx(
        "tabular inline-flex items-center justify-center rounded-md font-semibold ring-1 ring-inset",
        TONES[tone],
        size === "lg" ? "min-w-[3.75rem] px-2.5 py-1 text-base" : "min-w-[3.25rem] px-2 py-0.5 text-[13px]"
      )}
    >
      {Math.round(score)}
      <span className="ml-px text-[0.8em] font-medium opacity-70">%</span>
    </span>
  );
}

/** Thin horizontal meter, 0-100. */
export function Meter({ value, tone = "brand", className, label }) {
  const fill = { brand: "bg-brand-500", good: "bg-emerald-500", warn: "bg-amber-500", bad: "bg-rose-500", neutral: "bg-ink-400" }[tone];
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-ink-100 dark:bg-ink-800", className)} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} aria-label={label}>
      <div className={cx("h-full rounded-full transition-[width] duration-500 ease-out", fill)} style={{ width: `${v}%` }} />
    </div>
  );
}

/* ------------------------------------------------------------------ Fields */

export function Field({ label, hint, error, htmlFor, children, className, aside }) {
  return (
    <div className={className}>
      {(label || aside) && (
        <div className="flex items-baseline justify-between gap-2">
          {label && <label htmlFor={htmlFor} className="label">{label}</label>}
          {aside}
        </div>
      )}
      {children}
      {error ? (
        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> {error}
        </p>
      ) : hint ? (
        <p className="hint">{hint}</p>
      ) : null}
    </div>
  );
}

export function Select({ value, onChange, options, className, ...rest }) {
  return (
    <div className={cx("relative", className)}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="field appearance-none pr-8" {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
    </div>
  );
}

export function Toggle({ checked, onChange, label, description, id }) {
  const autoId = useId();
  const tid = id || autoId;
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={tid} className="text-sm font-medium text-ink-800 dark:text-ink-100">{label}</label>
        {description && <p className="mt-0.5 text-[13px] text-ink-500 dark:text-ink-400">{description}</p>}
      </div>
      <button
        id={tid}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-brand-600" : "bg-ink-200 dark:bg-ink-700"
        )}
      >
        <span className={cx("inline-block h-5 w-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
      </button>
    </div>
  );
}

export function Segmented({ value, onChange, options, size = "md", ariaLabel }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex rounded-lg bg-ink-100 p-0.5 dark:bg-ink-800">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cx(
              "rounded-md font-medium transition-all",
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-[13px]",
              active ? "bg-white text-ink-900 shadow-sm dark:bg-ink-950 dark:text-white" : "text-ink-500 hover:text-ink-800 dark:text-ink-400 dark:hover:text-ink-100"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------- Tabs / Menu */

export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div role="tablist" className={cx("flex gap-1 overflow-x-auto border-b border-ink-200 dark:border-ink-800", className)}>
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cx(
              "relative -mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-[13px] font-medium transition-colors",
              active ? "border-brand-600 text-brand-700 dark:border-brand-400 dark:text-brand-300" : "border-transparent text-ink-500 hover:text-ink-800 dark:text-ink-400 dark:hover:text-ink-100"
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={cx("tabular rounded px-1.5 text-[11px]", active ? "bg-brand-50 dark:bg-brand-500/15" : "bg-ink-100 dark:bg-ink-800")}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function useOnClickOutside(ref, handler, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const listener = (e) => {
      if (ref.current && !ref.current.contains(e.target)) handler(e);
    };
    const key = (e) => e.key === "Escape" && handler(e);
    document.addEventListener("mousedown", listener);
    document.addEventListener("touchstart", listener);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", listener);
      document.removeEventListener("touchstart", listener);
      document.removeEventListener("keydown", key);
    };
  }, [ref, handler, active]);
}

/** Accessible click-to-open dropdown menu. items: [{label, icon, onClick, description, disabled}] */
export function Menu({ trigger, items, align = "right", width = "w-56", label }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOnClickOutside(ref, () => setOpen(false), open);
  return (
    <div className="relative" ref={ref}>
      {trigger({ open, toggle: () => setOpen((o) => !o), "aria-expanded": open, "aria-haspopup": "menu" })}
      {open && (
        <div role="menu" aria-label={label} className={cx("absolute z-30 mt-1.5 animate-fade-in rounded-xl border border-ink-200 bg-white p-1 shadow-pop dark:border-ink-700 dark:bg-ink-900", width, align === "right" ? "right-0" : "left-0")}>
          {items.map((item, i) =>
            item.divider ? (
              <div key={i} className="my-1 h-px bg-ink-100 dark:bg-ink-800" />
            ) : (
              <button
                key={item.label}
                role="menuitem"
                type="button"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onClick?.();
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-ink-700 hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-ink-200 dark:hover:bg-ink-800"
              >
                {item.icon && <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" aria-hidden />}
                <span className="min-w-0">
                  <span className="block font-medium">{item.label}</span>
                  {item.description && <span className="block text-xs text-ink-500 dark:text-ink-400">{item.description}</span>}
                </span>
                {item.checked && <Check className="ml-auto mt-0.5 h-4 w-4 text-brand-600" aria-hidden />}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Modal */

export function Modal({ open, onClose, title, description, children, footer, size = "md" }) {
  const panel = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    setTimeout(() => panel.current?.querySelector("input,textarea,button:not([data-close])")?.focus(), 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 animate-fade-in bg-ink-950/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={cx(
          "relative w-full animate-fade-in rounded-t-2xl bg-white shadow-pop dark:bg-ink-900 sm:rounded-2xl",
          size === "lg" ? "sm:max-w-2xl" : size === "sm" ? "sm:max-w-sm" : "sm:max-w-md"
        )}
      >
        <div className="flex items-start justify-between gap-4 px-5 pb-2 pt-5">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-ink-900 dark:text-white">{title}</h2>
            {description && <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">{description}</p>}
          </div>
          <Button data-close variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close dialog" icon={X} />
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-3 scrollbar-thin">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-ink-100 px-5 py-3.5 dark:border-ink-800">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------ States & misc */

export function Skeleton({ className }) {
  return <div className={cx("skeleton", className)} aria-hidden />;
}

export function EmptyState({ illustration, icon: IconCmp, title, children, actions, className }) {
  return (
    <div className={cx("flex flex-col items-center px-6 py-12 text-center", className)}>
      {illustration ? (
        <div className="mb-5 w-full max-w-[220px]">{illustration}</div>
      ) : IconCmp ? (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-ink-100 text-ink-500 dark:bg-ink-800 dark:text-ink-400">
          <IconCmp className="h-6 w-6" aria-hidden />
        </div>
      ) : null}
      <h3 className="text-[15px] font-semibold text-ink-900 dark:text-white">{title}</h3>
      {children && <p className="mt-1.5 max-w-sm text-sm text-ink-500 dark:text-ink-400">{children}</p>}
      {actions && <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  );
}

export function ErrorState({ title = "Couldn't load this", message, onRetry }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center" role="alert">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">
        <XCircle className="h-5 w-5" aria-hidden />
      </div>
      <h3 className="text-sm font-semibold text-ink-900 dark:text-white">{title}</h3>
      {message && <p className="mt-1 max-w-sm text-sm text-ink-500 dark:text-ink-400">{message}</p>}
      {onRetry && <Button className="mt-4" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Callout({ tone = "brand", icon: IconCmp = Info, title, children, action }) {
  const tones = {
    brand: "border-brand-200 bg-brand-50/70 text-brand-900 dark:border-brand-500/25 dark:bg-brand-500/10 dark:text-brand-100",
    warn: "border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100",
    bad: "border-rose-200 bg-rose-50/80 text-rose-900 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-100",
    good: "border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-100",
  };
  return (
    <div className={cx("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm", tones[tone])}>
      <IconCmp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cx("opacity-90", title && "mt-0.5")}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function SectionHeader({ title, description, actions, eyebrow }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h2 className="text-[15px] font-semibold text-ink-900 dark:text-white">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-ink-500 dark:text-ink-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, sub, icon: IconCmp, tone = "neutral", loading }) {
  const iconTone = {
    neutral: "bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300",
    brand: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
    good: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    warn: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    bad: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
  }[tone];
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-ink-500 dark:text-ink-400">{label}</p>
        {IconCmp && (
          <span className={cx("flex h-7 w-7 items-center justify-center rounded-lg", iconTone)}>
            <IconCmp className="h-4 w-4" aria-hidden />
          </span>
        )}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-20" />
      ) : (
        <p className="mt-2 text-2xl font-semibold tracking-tight text-ink-900 dark:text-white">{value}</p>
      )}
      {sub && <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">{sub}</p>}
    </div>
  );
}

/* ----------------------------------------------------------------- Toasts */

const TOAST_ICON = { success: CheckCircle2, error: XCircle, info: Info, warning: AlertTriangle };
const TOAST_TONE = {
  success: "text-emerald-600 dark:text-emerald-400",
  error: "text-rose-600 dark:text-rose-400",
  info: "text-brand-600 dark:text-brand-400",
  warning: "text-amber-600 dark:text-amber-400",
};

export function ToastViewport({ toasts, dismiss }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-auto lg:left-auto lg:right-4 lg:top-4 lg:items-end" aria-live="polite">
      {toasts.map((t) => {
        const IconCmp = TOAST_ICON[t.type] || Info;
        return (
          <div key={t.id} className="pointer-events-auto flex w-full max-w-sm animate-fade-in items-start gap-3 rounded-xl border border-ink-200 bg-white p-3.5 shadow-pop dark:border-ink-700 dark:bg-ink-900">
            <IconCmp className={cx("mt-0.5 h-5 w-5 shrink-0", TOAST_TONE[t.type])} aria-hidden />
            <div className="min-w-0 flex-1 text-sm">
              {t.title && <p className="font-semibold text-ink-900 dark:text-white">{t.title}</p>}
              <p className="text-ink-600 dark:text-ink-300">{t.message}</p>
              {t.action && (
                <button type="button" onClick={() => { t.action.onClick(); dismiss(t.id); }} className="mt-1.5 text-[13px] font-semibold text-brand-600 hover:underline dark:text-brand-400">
                  {t.action.label}
                </button>
              )}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} className="rounded p-0.5 text-ink-400 hover:text-ink-700 dark:hover:text-ink-100" aria-label="Dismiss notification">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
