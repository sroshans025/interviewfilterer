import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, CheckCircle2, ChevronDown, FileText, FlaskConical, Loader2, Play, RotateCcw, Sparkles, Square, Trash2, UploadCloud, XCircle,
} from "lucide-react";
import { useApp } from "../state.jsx";
import { api, ApiError } from "../lib/api.js";
import { JD_PRESETS, SAMPLE_RESUMES, suggestSkillsFromJd } from "../lib/presets.js";
import { formatBytes, termRegex, uid } from "../lib/format.js";
import { Layout } from "../components/Layout.jsx";
import { SkillInput } from "../components/SkillInput.jsx";
import { Badge, Button, Callout, Field, Menu, Meter, Segmented, cx } from "../components/ui.jsx";

const ACCEPT = [".pdf", ".docx", ".txt"];
const MIN_JD = 30;

function extOf(name) {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i).toLowerCase() : "";
}

function StatusChip({ item }) {
  switch (item.status) {
    case "uploading":
      return <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 dark:text-brand-400"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />Scoring</span>;
    case "done":
      return <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden />Scored</span>;
    case "skipped":
      return <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400" title={item.reason}><AlertTriangle className="h-3.5 w-3.5" aria-hidden />Skipped</span>;
    case "error":
      return <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400" title={item.reason}><XCircle className="h-3.5 w-3.5" aria-hidden />Failed</span>;
    default:
      return <span className="text-xs text-ink-400">Ready</span>;
  }
}

export default function Screen() {
  const { workspace, dispatch, settings, setSettings, config, secrets, toast, navigate, bumpMetrics } = useApp();
  const [queue, setQueue] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const inputRef = useRef(null);
  const abortRef = useRef(null);

  const { jd, mustHave, niceToHave } = workspace;
  const setJob = (patch) => dispatch({ type: "setJob", patch });
  const maxFile = config?.max_file_bytes ?? 4 * 1024 * 1024;
  const maxRun = config?.max_files_per_run ?? 100;
  const pending = queue.filter((q) => q.status === "ready" || q.status === "error");

  const addFiles = useCallback(
    (fileList) => {
      const files = Array.from(fileList || []);
      if (!files.length) return;
      const rejected = [];
      const accepted = [];
      setQueue((prev) => {
        const keys = new Set(prev.map((q) => `${q.name}:${q.size}`));
        for (const file of files) {
          const key = `${file.name}:${file.size}`;
          if (!ACCEPT.includes(extOf(file.name))) rejected.push(`${file.name} (unsupported type)`);
          else if (file.size > maxFile) rejected.push(`${file.name} (over ${formatBytes(maxFile)})`);
          else if (keys.has(key)) continue;
          else {
            keys.add(key);
            accepted.push({ id: uid(), file, name: file.name, size: file.size, status: "ready" });
          }
        }
        const room = Math.max(0, maxRun - prev.length);
        if (accepted.length > room) rejected.push(`${accepted.length - room} file(s) over the ${maxRun}-file limit`);
        return [...prev, ...accepted.slice(0, room)];
      });
      setResult(null);
      setTimeout(() => {
        if (rejected.length) toast(`Not added: ${rejected.slice(0, 3).join(", ")}${rejected.length > 3 ? "…" : ""}`, "warning", { title: "Some files were skipped" });
        setErrors((e) => ({ ...e, files: undefined }));
      }, 0);
    },
    [maxFile, maxRun, toast]
  );

  const loadSamples = async () => {
    setLoadingSamples(true);
    try {
      const files = await Promise.all(
        SAMPLE_RESUMES.map(async (name) => {
          const res = await fetch(`/static/samples/${name}`);
          if (!res.ok) throw new Error();
          return new File([await res.blob()], name, { type: "text/plain" });
        })
      );
      addFiles(files);
      if (!jd.trim()) {
        const preset = JD_PRESETS[0];
        setJob({ jd: preset.jd, mustHave: preset.mustHave, niceToHave: preset.niceToHave });
      }
      toast("Three sample resumes added to the queue.", "info");
    } catch {
      toast("Couldn't load the sample resumes.", "error");
    } finally {
      setLoadingSamples(false);
    }
  };

  // "Try the sample resumes" from the overview hands off here
  useEffect(() => {
    if (sessionStorage.getItem("if:load-samples")) {
      sessionStorage.removeItem("if:load-samples");
      loadSamples();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyPreset = (preset) => {
    if (jd.trim() && jd !== preset.jd && !window.confirm("Replace the current job description and skills with this template?")) return;
    setJob({ jd: preset.jd, mustHave: preset.mustHave, niceToHave: preset.niceToHave });
    setErrors({});
    toast(`Loaded the “${preset.title}” template.`, "info");
  };

  const suggest = () => {
    const catalog = config?.skills_catalog || [];
    const { mustHave: m, niceToHave: n } = suggestSkillsFromJd(jd, catalog, termRegex);
    if (!m.length && !n.length) {
      toast("No known skills found in the description. Add them manually.", "info");
      return;
    }
    const merge = (a, b) => [...a, ...b.filter((x) => !a.some((y) => y.toLowerCase() === x.toLowerCase()))];
    setJob({ mustHave: merge(mustHave, m), niceToHave: merge(niceToHave, n.filter((x) => !mustHave.includes(x))) });
    toast(`Added ${m.length + n.length} skill${m.length + n.length === 1 ? "" : "s"} found in the description.`, "success");
  };

  const validate = () => {
    const next = {};
    if (jd.trim().length < MIN_JD) next.jd = `Add a job description (at least ${MIN_JD} characters).`;
    if (!pending.length) next.files = "Add at least one resume to screen.";
    setErrors(next);
    return !Object.keys(next).length;
  };

  const chunk = (items) => {
    const perRequest = secrets.apiKey || config?.llm_server_key ? 5 : config?.max_files_per_request ?? 25;
    const budget = (config?.max_request_bytes ?? 4 * 1024 * 1024) - 256 * 1024;
    const chunks = [];
    let current = [];
    let bytes = 0;
    for (const item of items) {
      if (current.length && (current.length >= perRequest || bytes + item.size > budget)) {
        chunks.push(current);
        current = [];
        bytes = 0;
      }
      current.push(item);
      bytes += item.size;
    }
    if (current.length) chunks.push(current);
    return chunks;
  };

  const run = async () => {
    if (!validate()) return;
    const items = pending;
    const chunks = chunk(items);
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setResult(null);
    setProgress({ done: 0, total: items.length });
    setQueue((q) => q.map((x) => (items.includes(x) ? { ...x, status: "ready", reason: undefined } : x)));

    const knownHashes = new Set(workspace.candidates.map((c) => c.content_hash));
    let runId = null;
    let scored = 0;
    let skipped = 0;
    let drift = false;
    let lastRun = null;
    let failure = null;
    const jobTitle = (jd.match(/^(?:role|title|position)\s*[:-]\s*(.+)$/im)?.[1] || jd.trim().split("\n")[0]).slice(0, 120);

    for (const group of chunks) {
      if (controller.signal.aborted) break;
      const ids = new Set(group.map((g) => g.id));
      setQueue((q) => q.map((x) => (ids.has(x.id) ? { ...x, status: "uploading" } : x)));
      const fd = new FormData();
      fd.append("jd", jd);
      fd.append("must_have_skills", mustHave.join(", "));
      fd.append("nice_to_have_skills", niceToHave.join(", "));
      fd.append("model_version", settings.model);
      if (runId) fd.append("run_id", runId);
      if (secrets.apiKey) fd.append("api_key", secrets.apiKey);
      fd.append("known_hashes", [...knownHashes].join(","));
      group.forEach((g) => fd.append("resumes", g.file, g.name));

      try {
        const data = await api.process(fd, controller.signal);
        runId = data.run_summary.run_id;
        lastRun = data.run_summary;
        drift = data.drift_detected;
        data.candidates.forEach((c) => knownHashes.add(c.content_hash));
        dispatch({
          type: "addCandidates",
          candidates: data.candidates.map((c) => ({ ...c, runId, jobTitle })),
          activity: { kind: "screen", text: `Screened ${data.candidates.length} resume${data.candidates.length === 1 ? "" : "s"} for ${jobTitle}` },
        });
        const skippedBy = new Map(data.skipped.map((s) => [s.filename, s.reason]));
        scored += data.candidates.length;
        skipped += data.skipped.length;
        setQueue((q) => q.map((x) => (ids.has(x.id) ? (skippedBy.has(x.name) ? { ...x, status: "skipped", reason: skippedBy.get(x.name) } : { ...x, status: "done" }) : x)));
      } catch (err) {
        if (err.name === "AbortError") break;
        if (err instanceof ApiError && err.code === "no_valid_resumes") {
          const skippedBy = new Map((err.details?.skipped || []).map((s) => [s.filename, s.reason]));
          skipped += group.length;
          setQueue((q) => q.map((x) => (ids.has(x.id) ? { ...x, status: "skipped", reason: skippedBy.get(x.name) || err.message } : x)));
        } else {
          failure = err.message;
          setQueue((q) => q.map((x) => (ids.has(x.id) ? { ...x, status: "error", reason: err.message } : x)));
          if (err.status === 400 || err.status === 429) break;
        }
      }
      setProgress((p) => ({ ...p, done: Math.min(p.total, p.done + group.length) }));
    }

    setRunning(false);
    abortRef.current = null;
    if (scored) bumpMetrics();
    const cancelled = controller.signal.aborted;
    setResult({ scored, skipped, drift, run: lastRun, failure, cancelled });
    if (cancelled) {
      toast("Screening stopped. Already-scored resumes were kept.", "info");
      setQueue((q) => q.map((x) => (x.status === "uploading" ? { ...x, status: "ready" } : x)));
    } else if (scored) {
      toast(
        `${scored} resume${scored === 1 ? "" : "s"} scored${skipped ? `, ${skipped} skipped` : ""}.${drift ? " The batch average is outside the baseline's expected range." : ""}`,
        drift ? "warning" : "success",
        { title: drift ? "Screening complete · drift detected" : "Screening complete", action: { label: "Review candidates", onClick: () => navigate("/candidates") } }
      );
    } else if (failure) {
      toast(failure, "error", { title: "Screening failed" });
    } else {
      toast("None of the files could be screened. Check the reasons in the queue.", "warning");
    }
  };

  const counts = useMemo(() => {
    const c = { ready: 0, done: 0, skipped: 0, error: 0, uploading: 0 };
    queue.forEach((q) => (c[q.status] += 1));
    return c;
  }, [queue]);

  const models = config?.models || [
    { id: "model_a", label: "Model A · Keyword-weighted", description: "" },
    { id: "model_b", label: "Model B · Similarity-weighted", description: "" },
  ];
  const activeModel = models.find((m) => m.id === settings.model) || models[0];
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <Layout
      title="Screen resumes"
      subtitle="Describe the role, add resumes, and get every candidate scored and ranked in seconds."
    >
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Step 1: role */}
        <section className="card p-5 lg:col-span-3" aria-labelledby="step-role">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[12px] text-ink-400">01</span>
              <h2 id="step-role" className="font-display text-[20px] font-medium text-ink-900 dark:text-white">Define the role</h2>
            </div>
            <Menu
              label="Job description templates"
              width="w-72"
              trigger={({ toggle, ...aria }) => (
                <Button size="sm" onClick={toggle} {...aria}>
                  Templates <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                </Button>
              )}
              items={JD_PRESETS.map((p) => ({ label: p.title, description: `${p.mustHave.slice(0, 3).join(", ")}…`, icon: FileText, onClick: () => applyPreset(p) }))}
            />
          </div>

          <Field
            label="Job description"
            htmlFor="jd"
            error={errors.jd}
            aside={<span className="tabular text-xs text-ink-400">{jd.length.toLocaleString()} / 20,000</span>}
          >
            <textarea
              id="jd"
              value={jd}
              maxLength={20000}
              onChange={(e) => {
                setJob({ jd: e.target.value });
                if (errors.jd && e.target.value.trim().length >= MIN_JD) setErrors((x) => ({ ...x, jd: undefined }));
              }}
              rows={10}
              placeholder="Paste the job description: role, responsibilities, required experience and skills…"
              className={cx("field resize-y leading-relaxed", errors.jd && "field-invalid")}
              aria-invalid={!!errors.jd}
            />
          </Field>

          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] text-ink-500 dark:text-ink-400">Skills drive the gap analysis and 40% of each score.</p>
              <Button size="sm" variant="ghost" icon={Sparkles} onClick={suggest} disabled={jd.trim().length < MIN_JD}>
                Suggest from description
              </Button>
            </div>
            <Field label="Must-have skills" hint="Press Enter or comma to add. Missing must-haves weigh heavily.">
              <SkillInput value={mustHave} onChange={(v) => setJob({ mustHave: v })} placeholder="e.g. Python, SQL, Docker" ariaLabel="Must-have skills" />
            </Field>
            <Field label="Nice-to-have skills">
              <SkillInput value={niceToHave} onChange={(v) => setJob({ niceToHave: v })} tone="neutral" placeholder="e.g. Kubernetes, AWS" ariaLabel="Nice-to-have skills" />
            </Field>
            <div>
              <p className="label">Scoring model</p>
              <Segmented
                ariaLabel="Scoring model"
                value={settings.model}
                onChange={(v) => setSettings({ model: v })}
                options={models.map((m) => ({ value: m.id, label: m.label.split(" · ")[0] }))}
              />
              <p className="hint">{activeModel.label.split(" · ")[1]}. {activeModel.description} Compare both on the monitoring page.</p>
            </div>
          </div>
        </section>

        {/* Step 2: resumes */}
        <section className="flex flex-col gap-4 lg:col-span-2" aria-labelledby="step-resumes">
          <div className="card p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="font-mono text-[12px] text-ink-400">02</span>
              <h2 id="step-resumes" className="font-display text-[20px] font-medium text-ink-900 dark:text-white">Add resumes</h2>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                addFiles(e.dataTransfer.files);
              }}
              className={cx(
                "flex flex-col items-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
                dragging ? "border-ink-900 bg-marker/20 dark:border-ink-200" : errors.files ? "border-rose-300 dark:border-rose-500/50" : "border-ink-200 hover:border-ink-300 dark:border-ink-700 dark:hover:border-ink-600"
              )}
            >
              <div className="mb-3 flex h-11 w-11 items-center justify-center text-ink-500 dark:text-ink-400">
                <UploadCloud className="h-7 w-7" strokeWidth={1.5} aria-hidden />
              </div>
              <p className="text-sm font-medium text-ink-800 dark:text-ink-100">Drop resumes here</p>
              <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">PDF, DOCX or TXT · up to {formatBytes(maxFile)} each · {maxRun} per batch</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button size="sm" variant="primary" onClick={() => inputRef.current?.click()}>Browse files</Button>
                <Button size="sm" icon={FlaskConical} loading={loadingSamples} onClick={loadSamples}>Try sample resumes</Button>
              </div>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept={ACCEPT.join(",")}
                className="sr-only"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = "";
                }}
                aria-label="Choose resume files"
              />
            </div>
            {errors.files && <p className="mt-2 flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400" role="alert"><AlertTriangle className="h-3.5 w-3.5" />{errors.files}</p>}

            {queue.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-ink-600 dark:text-ink-300">
                    {queue.length} file{queue.length === 1 ? "" : "s"}
                    {counts.done > 0 && <span className="text-ink-400"> · {counts.done} scored</span>}
                    {counts.skipped > 0 && <span className="text-ink-400"> · {counts.skipped} skipped</span>}
                  </span>
                  <button type="button" className="font-medium text-ink-500 hover:text-rose-600 disabled:opacity-50 dark:text-ink-400" disabled={running} onClick={() => setQueue([])}>
                    Clear all
                  </button>
                </div>
                <ul className="max-h-72 divide-y divide-ink-100 overflow-y-auto rounded-lg border border-ink-200 scrollbar-thin dark:divide-ink-800 dark:border-ink-800">
                  {queue.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 px-3 py-2.5">
                      <FileText className={cx("h-4 w-4 shrink-0", extOf(item.name) === ".pdf" ? "text-rose-500" : extOf(item.name) === ".docx" ? "text-brand-500" : "text-ink-400")} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink-800 dark:text-ink-100" title={item.name}>{item.name}</p>
                        <p className="truncate text-xs text-ink-400" title={item.reason}>{item.reason || formatBytes(item.size)}</p>
                      </div>
                      <StatusChip item={item} />
                      <button
                        type="button"
                        disabled={running}
                        onClick={() => setQueue((q) => q.filter((x) => x.id !== item.id))}
                        className="rounded p-1 text-ink-400 hover:bg-ink-100 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-ink-800"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Run */}
          <div className="card p-5">
            {running ? (
              <div aria-live="polite">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-medium text-ink-800 dark:text-ink-100">Scoring {progress.done} of {progress.total}…</span>
                  <span className="tabular text-ink-500">{pct}%</span>
                </div>
                <Meter value={Math.max(4, pct)} label="Screening progress" />
                <Button className="mt-4 w-full justify-center" icon={Square} onClick={() => abortRef.current?.abort()}>Stop</Button>
              </div>
            ) : (
              <>
                <Button variant="primary" size="lg" className="w-full justify-center" icon={Play} onClick={run}>
                  {pending.length ? `Screen ${pending.length} resume${pending.length === 1 ? "" : "s"}` : "Screen resumes"}
                </Button>
                <p className="mt-2 text-center text-xs text-ink-500 dark:text-ink-400">
                  {secrets.apiKey || config?.llm_server_key ? "Claude-assisted extraction is on." : "Rule-based extraction · add an Anthropic key in Settings for richer parsing."}
                </p>
              </>
            )}
            {result && !running && (
              <div className="mt-4 space-y-2">
                {result.scored > 0 && (
                  <Callout
                    tone="good"
                    icon={CheckCircle2}
                    title={`${result.scored} candidate${result.scored === 1 ? "" : "s"} added`}
                    action={<Button size="sm" variant="primary" onClick={() => navigate("/candidates")}>Review</Button>}
                  >
                    Average score {result.run?.avg_score}%{result.skipped ? ` · ${result.skipped} skipped` : ""}
                  </Callout>
                )}
                {result.drift && (
                  <Callout tone="warn" icon={AlertTriangle} title="Score drift detected">
                    This batch averages {result.run?.avg_score}% against a {result.run?.baseline_score}% baseline. <a className="font-semibold underline" href="#/monitoring">Open monitoring</a>
                  </Callout>
                )}
                {result.failure && (
                  <Callout tone="bad" icon={XCircle} title="Some files failed" action={<Button size="sm" icon={RotateCcw} onClick={run}>Retry</Button>}>
                    {result.failure}
                  </Callout>
                )}
              </div>
            )}
          </div>

          {workspace.candidates.length > 0 && (
            <p className="text-center text-xs text-ink-500 dark:text-ink-400">
              <Badge tone="neutral">{workspace.candidates.length}</Badge> candidates already in your workspace · duplicates are skipped automatically
            </p>
          )}
        </section>
      </div>
    </Layout>
  );
}
