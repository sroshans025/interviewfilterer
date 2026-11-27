import { displayName } from "./format.js";

function rows(candidates, anonymized) {
  return candidates.map((c, i) => ({
    Rank: i + 1,
    Candidate: displayName(c, anonymized),
    Email: anonymized ? "" : c.email || "",
    Phone: anonymized ? "" : c.phone || "",
    "Match score": c.score,
    Classification: c.classification,
    Decision: c.decision,
    "Experience (years)": c.experience_years ?? "",
    Education: c.education,
    Location: c.location,
    "Must-have matched": c.gap_analysis.must_have_matched.join(", "),
    "Must-have missing": c.gap_analysis.must_have_missing.join(", "),
    Skills: c.skills.join(", "),
    Notes: c.notes || "",
    "Source file": c.filename,
  }));
}

// Prevent spreadsheet formula injection from resume-derived text.
function safeCell(value) {
  const s = String(value ?? "");
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stamp = () => new Date().toISOString().slice(0, 10);

export function exportCsv(candidates, anonymized) {
  const data = rows(candidates, anonymized);
  const headers = Object.keys(data[0]);
  const esc = (v) => {
    const s = typeof v === "number" ? String(v) : safeCell(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.join(","), ...data.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\r\n");
  download(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }), `candidates-${stamp()}.csv`);
}

export async function exportXlsx(candidates, anonymized) {
  const XLSX = await import("xlsx");
  const data = rows(candidates, anonymized).map((r) =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "number" ? v : safeCell(v)]))
  );
  const sheet = XLSX.utils.json_to_sheet(data);
  sheet["!cols"] = Object.keys(data[0]).map((k) => ({ wch: Math.min(40, Math.max(10, k.length + 2)) }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Candidates");
  const buffer = XLSX.write(book, { bookType: "xlsx", type: "array" });
  download(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `candidates-${stamp()}.xlsx`
  );
}

export function exportWorkspaceJson(workspace) {
  const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: "application/json" });
  download(blob, `interviewfilterer-workspace-${stamp()}.json`);
}
