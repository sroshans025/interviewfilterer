export const DECISIONS = ["Proceed", "Hold", "Reject"];
export const CLASSES = ["Strong Match", "Moderate", "Weak"];

export function displayName(c, anonymized) {
  return anonymized ? `Candidate ${c.id.slice(0, 4).toUpperCase()}` : c.name;
}

export function initials(name) {
  return (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatYears(y) {
  if (y === null || y === undefined) return "Not stated";
  return `${y} yr${y === 1 ? "" : "s"}`;
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const UNITS = [
  ["year", 31536000],
  ["month", 2592000],
  ["week", 604800],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];

export function timeAgo(input) {
  const diff = (new Date(input).getTime() - Date.now()) / 1000;
  for (const [unit, secs] of UNITS) {
    if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit);
  }
  return "just now";
}

export function formatDateTime(input) {
  return new Date(input).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function classTone(classification) {
  return classification === "Strong Match" ? "good" : classification === "Moderate" ? "warn" : "bad";
}

export function decisionTone(decision) {
  return decision === "Proceed" ? "good" : decision === "Hold" ? "warn" : decision === "Reject" ? "bad" : "neutral";
}

export function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Case-insensitive whole-term matcher; safe for terms such as C++, C# and Node.js. */
export function termRegex(terms) {
  const cleaned = terms.map((t) => t.trim()).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!cleaned.length) return null;
  const body = cleaned.map((t) => escapeRegExp(t).replace(/\s+/g, "[\\s\\-]+")).join("|");
  return new RegExp(`(?<![A-Za-z0-9])(${body})(?![A-Za-z0-9+#])`, "gi");
}

export function parseSkills(raw) {
  const seen = new Set();
  return (raw || "")
    .split(/[,;\n]/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => {
      const k = s.toLowerCase();
      if (!s || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
