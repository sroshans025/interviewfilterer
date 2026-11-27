import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownUp, ChevronLeft, ChevronRight, Download, FileJson, FileSpreadsheet, FileText, Filter, Search, Trash2, Upload, X,
} from "lucide-react";
import { useApp } from "../state.jsx";
import { exportCsv, exportWorkspaceJson, exportXlsx } from "../lib/export.js";
import { CLASSES, DECISIONS, decisionTone, displayName, formatYears, initials } from "../lib/format.js";
import { Layout } from "../components/Layout.jsx";
import { EmptyResultsIllustration } from "../components/Illustrations.jsx";
import { Badge, Button, EmptyState, Field, Menu, Meter, Modal, ScorePill, Select, Skeleton, Tabs, cx, useOnClickOutside } from "../components/ui.jsx";
import CandidateDrawer from "./CandidateDrawer.jsx";

const SORTS = [
  { value: "score-desc", label: "Score: high to low" },
  { value: "score-asc", label: "Score: low to high" },
  { value: "coverage-desc", label: "Must-have coverage" },
  { value: "exp-desc", label: "Experience: most first" },
  { value: "name-asc", label: "Name: A to Z" },
  { value: "added-desc", label: "Recently added" },
];

const DEFAULT_FILTERS = { minScore: 0, minExp: 0, education: "All", location: "All", classification: "All" };

const coverage = (c) => {
  const total = c.gap_analysis.must_have_matched.length + c.gap_analysis.must_have_missing.length;
  return total ? c.gap_analysis.must_have_matched.length / total : null;
};

function FiltersPopover({ filters, setFilters, educationOptions, locationOptions, activeCount }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOnClickOutside(ref, () => setOpen(false), open);
  return (
    <div className="relative" ref={ref}>
      <Button icon={Filter} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        Filters
        {activeCount > 0 && <span className="tabular rounded bg-brand-600 px-1.5 text-[11px] font-semibold text-white">{activeCount}</span>}
      </Button>
      {open && (
        <div className="absolute left-0 z-30 mt-1.5 w-[min(20rem,calc(100vw-2rem))] animate-fade-in space-y-4 rounded-xl border border-ink-200 bg-white p-4 shadow-pop dark:border-ink-700 dark:bg-ink-900 sm:left-auto sm:right-0">
          <Field label={`Minimum score · ${filters.minScore}%`}>
            <input type="range" min="0" max="100" step="5" value={filters.minScore} onChange={(e) => setFilters({ ...filters, minScore: Number(e.target.value) })} className="w-full" aria-label="Minimum score" />
          </Field>
          <Field label={`Minimum experience · ${filters.minExp} yr${filters.minExp === 1 ? "" : "s"}`}>
            <input type="range" min="0" max="20" value={filters.minExp} onChange={(e) => setFilters({ ...filters, minExp: Number(e.target.value) })} className="w-full" aria-label="Minimum experience" />
          </Field>
          <Field label="Match strength">
            <Select value={filters.classification} onChange={(v) => setFilters({ ...filters, classification: v })} options={[{ value: "All", label: "All" }, ...CLASSES.map((c) => ({ value: c, label: c }))]} />
          </Field>
          <Field label="Education">
            <Select value={filters.education} onChange={(v) => setFilters({ ...filters, education: v })} options={[{ value: "All", label: "Any" }, ...educationOptions.map((e) => ({ value: e, label: e }))]} />
          </Field>
          <Field label="Location">
            <Select value={filters.location} onChange={(v) => setFilters({ ...filters, location: v })} options={[{ value: "All", label: "Any" }, ...locationOptions.map((e) => ({ value: e, label: e }))]} />
          </Field>
          <div className="flex justify-between">
            <Button size="sm" variant="ghost" onClick={() => setFilters(DEFAULT_FILTERS)} disabled={!activeCount}>Reset</Button>
            <Button size="sm" variant="primary" onClick={() => setOpen(false)}>Done</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Candidates() {
  const { workspace, dispatch, hydrated, anonymized, settings, setSettings, toast, navigate } = useApp();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [stage, setStage] = useState("All");
  const [sort, setSort] = useState("score-desc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(new Set());
  const [openId, setOpenId] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const pageSize = settings.pageSize || 10;
  const all = workspace.candidates;

  const educationOptions = useMemo(() => [...new Set(all.map((c) => c.education))].sort(), [all]);
  const locationOptions = useMemo(() => [...new Set(all.map((c) => c.location))].sort(), [all]);
  const activeCount = Object.entries(filters).filter(([k, v]) => v !== DEFAULT_FILTERS[k]).length;

  const stageCounts = useMemo(() => {
    const counts = { All: all.length };
    DECISIONS.forEach((d) => (counts[d] = all.filter((c) => c.decision === d).length));
    return counts;
  }, [all]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = all.filter((c) => {
      if (stage !== "All" && c.decision !== stage) return false;
      if (c.score < filters.minScore) return false;
      if ((c.experience_years ?? 0) < filters.minExp) return false;
      if (filters.education !== "All" && c.education !== filters.education) return false;
      if (filters.location !== "All" && c.location !== filters.location) return false;
      if (filters.classification !== "All" && c.classification !== filters.classification) return false;
      if (q) {
        const hay = `${anonymized ? "" : `${c.name} ${c.email || ""} ${c.filename}`} ${c.skills.join(" ")} ${c.education} ${c.location} ${c.notes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const [field, dir] = sort.split("-");
    const sign = dir === "asc" ? 1 : -1;
    const value = (c) =>
      field === "score" ? c.score : field === "coverage" ? coverage(c) ?? -1 : field === "exp" ? c.experience_years ?? -1 : field === "added" ? c.addedAt || 0 : displayName(c, anonymized).toLowerCase();
    return [...list].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      if (va === vb) return b.score - a.score;
      return (va > vb ? 1 : -1) * sign;
    });
  }, [all, search, filters, stage, sort, anonymized]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  useEffect(() => setPage(1), [search, filters, stage, sort, pageSize]);
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const openIndex = filtered.findIndex((c) => c.id === openId);
  const open = openIndex >= 0 ? filtered[openIndex] : null;
  const ranks = useMemo(() => {
    const byScore = [...all].sort((a, b) => b.score - a.score);
    return new Map(byScore.map((c, i) => [c.id, i + 1]));
  }, [all]);

  const toggle = (id) => setSelected((s) => {
    const n = new Set(s);
    n.has(id) ? n.delete(id) : n.add(id);
    return n;
  });
  const allVisibleSelected = visible.length > 0 && visible.every((c) => selected.has(c.id));
  const toggleAllVisible = () => setSelected((s) => {
    const n = new Set(s);
    visible.forEach((c) => (allVisibleSelected ? n.delete(c.id) : n.add(c.id)));
    return n;
  });

  const bulkDecision = (decision) => {
    dispatch({ type: "bulkUpdate", ids: [...selected], patch: { decision }, activity: { kind: "decision", text: `Marked ${selected.size} candidate${selected.size === 1 ? "" : "s"} as ${decision}` } });
    toast(`${selected.size} candidate${selected.size === 1 ? "" : "s"} marked ${decision}.`, "success");
    setSelected(new Set());
  };

  const removeSelected = () => {
    dispatch({ type: "removeCandidates", ids: [...selected], activity: { kind: "remove", text: `Removed ${selected.size} candidate${selected.size === 1 ? "" : "s"}` } });
    toast(`${selected.size} candidate${selected.size === 1 ? "" : "s"} removed from the workspace.`, "success");
    setSelected(new Set());
    setConfirmRemove(false);
  };

  const doExport = async (kind) => {
    const rows = selected.size ? filtered.filter((c) => selected.has(c.id)) : filtered;
    if (!rows.length) return toast("Nothing to export with the current filters.", "info");
    try {
      if (kind === "csv") exportCsv(rows, anonymized);
      else if (kind === "xlsx") await exportXlsx(rows, anonymized);
      else exportWorkspaceJson({ exportedAt: new Date().toISOString(), jobDescription: workspace.jd, mustHave: workspace.mustHave, niceToHave: workspace.niceToHave, candidates: rows.map(({ raw_text, ...rest }) => rest) });
      dispatch({ type: "log", entry: { kind: "export", text: `Exported ${rows.length} candidate${rows.length === 1 ? "" : "s"} to ${kind.toUpperCase()}` } });
      toast(`Exported ${rows.length} candidate${rows.length === 1 ? "" : "s"}${anonymized ? " (anonymized)" : ""}.`, "success");
    } catch {
      toast("Export failed. Please try again.", "error");
    }
  };

  const clearFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSearch("");
    setStage("All");
  };

  if (!hydrated) {
    return (
      <Layout title="Candidates">
        <div className="card space-y-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
      </Layout>
    );
  }

  if (!all.length) {
    return (
      <Layout title="Candidates" subtitle="Everyone you screen appears here, ranked by match score.">
        <div className="card">
          <EmptyState
            illustration={<EmptyResultsIllustration className="w-full" />}
            title="No candidates yet"
            actions={<Button variant="primary" icon={Upload} onClick={() => navigate("/screen")}>Screen resumes</Button>}
          >
            Upload resumes against a job description and they'll be scored, ranked and ready to review here.
          </EmptyState>
        </div>
      </Layout>
    );
  }

  return (
    <Layout
      title="Candidates"
      subtitle={workspace.jd ? `Ranked for: ${(workspace.jd.match(/^(?:role|title|position)\s*[:-]\s*(.+)$/im)?.[1] || workspace.jd.split("\n")[0]).slice(0, 80)}` : "Ranked by match score."}
      actions={
        <>
          <Menu
            label="Export"
            trigger={({ toggle, ...aria }) => <Button icon={Download} onClick={toggle} {...aria}>Export{selected.size ? ` (${selected.size})` : ""}</Button>}
            items={[
              { label: "CSV", description: "Opens in any spreadsheet app", icon: FileText, onClick: () => doExport("csv") },
              { label: "Excel (.xlsx)", description: "Formatted workbook", icon: FileSpreadsheet, onClick: () => doExport("xlsx") },
              { label: "JSON", description: "Full structured data", icon: FileJson, onClick: () => doExport("json") },
            ]}
          />
          <Button variant="primary" icon={Upload} onClick={() => navigate("/screen")}>Add resumes</Button>
        </>
      }
    >
      <div className="card overflow-visible">
        <Tabs
          className="px-3"
          value={stage}
          onChange={setStage}
          tabs={["All", ...DECISIONS].map((d) => ({ value: d, label: d === "All" ? "All candidates" : d, count: stageCounts[d] }))}
        />

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 p-3 dark:border-ink-800">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={anonymized ? "Search skills, education, location…" : "Search name, skills, location, notes…"} className="field h-9 pl-9" aria-label="Search candidates" />
            {search && (
              <button type="button" onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-400 hover:text-ink-700" aria-label="Clear search"><X className="h-3.5 w-3.5" /></button>
            )}
          </div>
          <FiltersPopover filters={filters} setFilters={setFilters} educationOptions={educationOptions} locationOptions={locationOptions} activeCount={activeCount} />
          <Menu
            label="Sort"
            trigger={({ toggle, ...aria }) => <Button icon={ArrowDownUp} onClick={toggle} {...aria}><span className="hidden sm:inline">{SORTS.find((s) => s.value === sort)?.label}</span><span className="sm:hidden">Sort</span></Button>}
            items={SORTS.map((s) => ({ label: s.label, checked: s.value === sort, onClick: () => setSort(s.value) }))}
          />
        </div>

        {/* Bulk actions */}
        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-brand-100 bg-brand-50/70 px-3 py-2 text-[13px] dark:border-brand-500/20 dark:bg-brand-500/10">
            <span className="font-medium text-brand-800 dark:text-brand-200">{selected.size} selected</span>
            <span className="mx-1 h-4 w-px bg-brand-200 dark:bg-brand-500/30" />
            {DECISIONS.map((d) => <Button key={d} size="sm" onClick={() => bulkDecision(d)}>Mark {d}</Button>)}
            <Button size="sm" variant="danger-ghost" icon={Trash2} onClick={() => setConfirmRemove(true)}>Remove</Button>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected(new Set())}>Clear selection</Button>
          </div>
        )}

        {filtered.length === 0 ? (
          <EmptyState icon={Search} title="No candidates match" actions={<Button onClick={clearFilters}>Clear search and filters</Button>}>
            Try a broader search or loosen the filters.
          </EmptyState>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-ink-100 text-xs font-medium text-ink-500 dark:border-ink-800 dark:text-ink-400">
                    <th className="w-10 py-2.5 pl-4"><input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} aria-label="Select all on this page" className="h-4 w-4 rounded border-ink-300 accent-brand-600" /></th>
                    <th className="w-12 py-2.5">Rank</th>
                    <th className="py-2.5">Candidate</th>
                    <th className="py-2.5">Match</th>
                    <th className="py-2.5">Must-haves</th>
                    <th className="py-2.5">Experience</th>
                    <th className="hidden py-2.5 xl:table-cell">Location</th>
                    <th className="py-2.5 pr-4 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100 dark:divide-ink-800">
                  {visible.map((c) => {
                    const cov = coverage(c);
                    const name = displayName(c, anonymized);
                    return (
                      <tr key={c.id} onClick={() => setOpenId(c.id)} className={cx("group cursor-pointer transition-colors hover:bg-ink-50 dark:hover:bg-ink-800/50", selected.has(c.id) && "bg-brand-50/50 dark:bg-brand-500/5")}>
                        <td className="py-3 pl-4" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Select ${name}`} className="h-4 w-4 rounded border-ink-300 accent-brand-600" />
                        </td>
                        <td className="tabular py-3 text-[13px] font-medium text-ink-400">#{ranks.get(c.id)}</td>
                        <td className="max-w-[16rem] py-3">
                          <div className="flex items-center gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-xs font-semibold text-ink-600 dark:bg-ink-800 dark:text-ink-300">{anonymized ? "?" : initials(c.name)}</span>
                            <div className="min-w-0">
                              <button type="button" onClick={(e) => { e.stopPropagation(); setOpenId(c.id); }} className="block max-w-full truncate text-left font-medium text-ink-900 group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-300">{name}</button>
                              <p className="truncate text-xs text-ink-500 dark:text-ink-400">{c.skills.slice(0, 3).join(" · ") || c.education}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3"><ScorePill score={c.score} classification={c.classification} /></td>
                        <td className="w-36 py-3 pr-6">
                          {cov === null ? (
                            <span className="text-xs text-ink-400">—</span>
                          ) : (
                            <div>
                              <p className="tabular mb-1 text-xs text-ink-600 dark:text-ink-300">{c.gap_analysis.must_have_matched.length} of {c.gap_analysis.must_have_matched.length + c.gap_analysis.must_have_missing.length}</p>
                              <Meter value={cov * 100} tone={cov >= 0.8 ? "good" : cov >= 0.5 ? "warn" : "bad"} label="Must-have coverage" />
                            </div>
                          )}
                        </td>
                        <td className="tabular py-3 text-[13px] text-ink-600 dark:text-ink-300">{formatYears(c.experience_years)}</td>
                        <td className="hidden max-w-[10rem] truncate py-3 text-[13px] text-ink-600 dark:text-ink-300 xl:table-cell">{c.location}</td>
                        <td className="py-3 pr-4 text-right"><Badge tone={decisionTone(c.decision)} dot>{c.decision}</Badge></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-ink-100 dark:divide-ink-800 md:hidden">
              {visible.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-3 py-3">
                  <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Select ${displayName(c, anonymized)}`} className="h-4 w-4 accent-brand-600" />
                  <button type="button" onClick={() => setOpenId(c.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink-900 dark:text-white"><span className="tabular mr-1.5 text-xs text-ink-400">#{ranks.get(c.id)}</span>{displayName(c, anonymized)}</p>
                      <p className="truncate text-xs text-ink-500">{formatYears(c.experience_years)} · {c.location}</p>
                      <div className="mt-1.5"><Badge tone={decisionTone(c.decision)} dot>{c.decision}</Badge></div>
                    </div>
                    <ScorePill score={c.score} classification={c.classification} />
                  </button>
                </li>
              ))}
            </ul>

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 px-4 py-3 text-[13px] text-ink-500 dark:border-ink-800 dark:text-ink-400">
              <div className="flex items-center gap-2">
                <span>Rows</span>
                <Select value={String(pageSize)} onChange={(v) => setSettings({ pageSize: Number(v) })} options={[10, 25, 50].map((n) => ({ value: String(n), label: String(n) }))} className="w-20" aria-label="Rows per page" />
              </div>
              <span className="tabular">{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}</span>
              <div className="flex gap-1">
                <Button size="icon-sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page" />
                <Button size="icon-sm" icon={ChevronRight} disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page" />
              </div>
            </div>
          </>
        )}
      </div>

      {open && (
        <CandidateDrawer
          candidate={open}
          position={`${openIndex + 1} of ${filtered.length}`}
          onClose={() => setOpenId(null)}
          onPrev={openIndex > 0 ? () => setOpenId(filtered[openIndex - 1].id) : null}
          onNext={openIndex < filtered.length - 1 ? () => setOpenId(filtered[openIndex + 1].id) : null}
        />
      )}

      <Modal
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title={`Remove ${selected.size} candidate${selected.size === 1 ? "" : "s"}?`}
        description="They'll be deleted from this browser's workspace, including notes and decisions. This can't be undone."
        size="sm"
        footer={<><Button onClick={() => setConfirmRemove(false)}>Cancel</Button><Button variant="danger" onClick={removeSelected}>Remove</Button></>}
      />
    </Layout>
  );
}
