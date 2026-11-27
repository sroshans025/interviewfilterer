import { useId, useState } from "react";
import { X } from "lucide-react";
import { cx } from "./ui.jsx";
import { parseSkills } from "../lib/format.js";

/** Tag input for skills: Enter or comma adds, Backspace on empty removes the last tag, paste splits lists. */
export function SkillInput({ value, onChange, placeholder, tone = "brand", max = 40, id, ariaLabel }) {
  const [draft, setDraft] = useState("");
  const autoId = useId();
  const inputId = id || autoId;

  const add = (raw) => {
    const incoming = parseSkills(raw).map((s) => s.slice(0, 60));
    if (!incoming.length) return;
    const existing = new Set(value.map((v) => v.toLowerCase()));
    const next = [...value, ...incoming.filter((s) => !existing.has(s.toLowerCase()))].slice(0, max);
    onChange(next);
    setDraft("");
  };

  const chip =
    tone === "brand"
      ? "bg-brand-50 text-brand-700 ring-brand-600/20 dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-400/25"
      : "bg-ink-100 text-ink-700 ring-ink-500/15 dark:bg-ink-800 dark:text-ink-200 dark:ring-ink-600/40";

  return (
    <div
      className="field flex min-h-[42px] cursor-text flex-wrap items-center gap-1.5 px-2 py-1.5"
      onClick={() => document.getElementById(inputId)?.focus()}
    >
      {value.map((skill) => (
        <span key={skill} className={cx("inline-flex items-center gap-1 rounded-md py-0.5 pl-2 pr-1 text-[13px] font-medium ring-1 ring-inset", chip)}>
          {skill}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange(value.filter((v) => v !== skill));
            }}
            className="rounded p-0.5 opacity-60 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
            aria-label={`Remove ${skill}`}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        id={inputId}
        value={draft}
        aria-label={ariaLabel}
        onChange={(e) => {
          const v = e.target.value;
          if (/[,;]/.test(v)) add(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => draft && add(draft)}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (/[,;\n]/.test(text)) {
            e.preventDefault();
            add(text);
          }
        }}
        placeholder={value.length ? "" : placeholder}
        className="min-w-[8rem] flex-1 border-0 bg-transparent px-1 py-0.5 text-sm outline-none placeholder:text-ink-400 focus:ring-0 dark:placeholder:text-ink-500"
      />
    </div>
  );
}
