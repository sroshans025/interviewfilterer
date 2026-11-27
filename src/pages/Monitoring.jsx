import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Gauge, Layers, RefreshCw, Target, Timer, Trash2 } from "lucide-react";
import { useApp } from "../state.jsx";
import { api } from "../lib/api.js";
import { formatDateTime, timeAgo } from "../lib/format.js";
import { Layout } from "../components/Layout.jsx";
import { ModelComparison, TrendChart } from "../components/charts.jsx";
import { MonitoringIllustration } from "../components/Illustrations.jsx";
import { Badge, Button, Callout, EmptyState, ErrorState, Field, Modal, ScorePill, SectionHeader, Segmented, Skeleton, StatCard, Toggle } from "../components/ui.jsx";

const MODEL_LABEL = { model_a: "Model A · Keyword-weighted", model_b: "Model B · Similarity-weighted" };

function AdminTokenField({ needed }) {
  const { secrets, setSecrets } = useApp();
  if (!needed) return null;
  return (
    <Field label="Admin token" hint="Required by this server for maintenance actions. Kept for this browser session only." className="mt-4">
      <input type="password" value={secrets.adminToken} onChange={(e) => setSecrets({ adminToken: e.target.value })} className="field" autoComplete="off" />
    </Field>
  );
}

function RunDetail({ runId, onClose }) {
  const [run, setRun] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!runId) return;
    setRun(null);
    setError(null);
    api.run(runId).then(setRun).catch((e) => setError(e.message));
  }, [runId]);
  return (
    <Modal open={!!runId} onClose={onClose} title={run?.job_title || "Screening run"} description={run ? `${formatDateTime(run.timestamp)} · ${MODEL_LABEL[run.model_version]}` : undefined} size="lg">
      {error ? (
        <ErrorState message={error} />
      ) : !run ? (
        <div className="space-y-2 py-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}</div>
      ) : (
        <div className="space-y-4 pb-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Resumes", run.batch_size],
              ["Average", `${run.avg_score}%`],
              ["Baseline", `${run.baseline_score}%`],
              ["Deviation", `${run.drift_deviation_pct}%`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-ink-200 p-3 dark:border-ink-800">
                <p className="text-xs text-ink-500">{k}</p>
                <p className="tabular mt-0.5 font-semibold text-ink-900 dark:text-white">{v}</p>
              </div>
            ))}
          </div>
          {run.drift_detected && <Callout tone="warn" icon={AlertTriangle} title="Outside the expected range">This run's average deviates more than the drift threshold from its baseline.</Callout>}
          <div>
            <p className="eyebrow mb-2">Scores in this run</p>
            <p className="mb-2 text-xs text-ink-500">Only anonymous references and metrics are stored on the server, never names or resume content.</p>
            <ul className="divide-y divide-ink-100 rounded-xl border border-ink-200 dark:divide-ink-800 dark:border-ink-800">
              {run.candidates.map((c) => (
                <li key={c.ref} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                  <span className="font-mono text-xs text-ink-500">{c.ref.slice(0, 8)}</span>
                  <span className="text-ink-500">{c.classification}</span>
                  <span className="tabular ml-auto text-xs text-ink-400">{c.latency_ms} ms · conf {Math.round(c.confidence * 100)}%</span>
                  <ScorePill score={c.score} classification={c.classification} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function Monitoring() {
  const { config, secrets, toast, metricsVersion, bumpMetrics, navigate } = useApp();
  const [metrics, setMetrics] = useState(null);
  const [metricsError, setMetricsError] = useState(null);
  const [runs, setRuns] = useState(null);
  const [runsError, setRunsError] = useState(null);
  const [page, setPage] = useState(1);
  const [model, setModel] = useState("");
  const [driftOnly, setDriftOnly] = useState(false);
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [detail, setDetail] = useState(null);

  const loadMetrics = useCallback(() => {
    setMetricsError(null);
    api.metrics().then(setMetrics).catch((e) => setMetricsError(e.message));
  }, []);
  const loadRuns = useCallback(() => {
    setRunsError(null);
    api.runs({ page, perPage: 8, model, drift: driftOnly }).then(setRuns).catch((e) => setRunsError(e.message));
  }, [page, model, driftOnly]);

  useEffect(loadMetrics, [loadMetrics, metricsVersion]);
  useEffect(loadRuns, [loadRuns, metricsVersion]);
  useEffect(() => setPage(1), [model, driftOnly]);

  const act = async (kind) => {
    setBusy(kind);
    try {
      if (kind === "recalibrate") {
        const res = await api.recalibrate(secrets.adminToken);
        toast(res.message, res.status === "success" ? "success" : "info");
      } else {
        const res = await api.clearRuns(secrets.adminToken);
        toast(`Cleared ${res.removed} run${res.removed === 1 ? "" : "s"} from the history.`, "success");
      }
      setConfirm(null);
      bumpMetrics();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(null);
    }
  };

  const loading = !metrics && !metricsError;
  const empty = metrics && metrics.total_runs === 0;
  const last = metrics?.last_run;

  return (
    <Layout
      title="Model monitoring"
      subtitle="Track score quality across screening runs, compare scoring models and catch drift early."
      actions={
        <>
          <Button icon={RefreshCw} onClick={() => { loadMetrics(); loadRuns(); }}>Refresh</Button>
          <Button variant="primary" icon={Target} onClick={() => setConfirm("recalibrate")} disabled={empty || loading}>Recalibrate baseline</Button>
        </>
      }
    >
      {metricsError ? (
        <div className="card"><ErrorState message={metricsError} onRetry={loadMetrics} /></div>
      ) : empty ? (
        <div className="card">
          <EmptyState illustration={<MonitoringIllustration className="w-full" />} title="No screening runs yet" actions={<Button variant="primary" onClick={() => navigate("/screen")}>Run your first screening</Button>}>
            Every batch you screen is logged here with its average score, latency and drift against the baseline.
          </EmptyState>
        </div>
      ) : (
        <div className="space-y-6">
          {metrics && metrics.history_persistent === false && (
            <Callout tone="warn" title="Run history on this server is temporary">
              It's kept in short-lived storage, so totals can differ between page loads and may reset. Connect a Postgres database
              (set <code className="font-mono text-[12px]">DATABASE_URL</code>) to keep it permanently.
            </Callout>
          )}
          {last?.drift_detected && (
            <Callout tone="warn" icon={AlertTriangle} title="The latest run drifted from the baseline" action={<Button size="sm" onClick={() => setConfirm("recalibrate")}>Recalibrate</Button>}>
              Average {last.avg_score}% vs baseline {last.baseline_score}% ({last.drift_deviation_pct}% deviation). If the role or candidate pool has changed, recalibrate the baseline to recent runs.
            </Callout>
          )}

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard loading={loading} tone="brand" label="Screening runs" value={metrics?.total_runs} sub={`${metrics?.total_candidates ?? "–"} resumes scored`} />
            <StatCard loading={loading} label="Average score" value={metrics?.avg_score != null ? `${metrics.avg_score}%` : "–"} sub={`Baseline ${metrics?.baseline_score ?? "–"}%`} />
            <StatCard loading={loading} tone={metrics?.drift_runs ? "warn" : "neutral"} label="Runs with drift" value={metrics?.drift_runs} sub={`Threshold ±${metrics?.drift_threshold_pct ?? 15}%`} />
            <StatCard loading={loading} label="Avg scoring time" value={metrics?.avg_latency_ms != null ? `${metrics.avg_latency_ms} ms` : "–"} sub="per resume" />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <section className="card p-5 lg:col-span-2">
              <SectionHeader title="Score trend" description={`Last ${metrics?.trend.length ?? 0} runs. Hover a point for details.`} />
              <div className="mt-4">
                {loading ? <Skeleton className="h-60 w-full" /> : <TrendChart points={metrics.trend} baseline={metrics.baseline_score} thresholdPct={metrics.drift_threshold_pct} />}
              </div>
            </section>
            <section className="card p-5">
              <SectionHeader title="Model comparison" description="Average score per scoring model across all runs." />
              <div className="mt-5">
                {loading ? (
                  <div className="space-y-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
                ) : (
                  <ModelComparison rows={metrics.per_model.map((r) => ({ ...r, label: MODEL_LABEL[r.model_version] || r.model_version }))} />
                )}
                {metrics && metrics.per_model.length < 2 && (
                  <p className="mt-4 text-xs text-ink-500 dark:text-ink-400">Screen a batch with the other model (switch it on the Screen page) to compare them side by side.</p>
                )}
              </div>
            </section>
          </div>

          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3">
              <SectionHeader title="Run history" description="Only aggregate metrics are stored. No names or resume text." />
              <div className="flex flex-wrap items-center gap-3">
                <Segmented size="sm" ariaLabel="Filter by model" value={model} onChange={setModel} options={[{ value: "", label: "All" }, { value: "model_a", label: "Model A" }, { value: "model_b", label: "Model B" }]} />
                <div className="w-40"><Toggle checked={driftOnly} onChange={setDriftOnly} label="Drift only" /></div>
              </div>
            </div>
            {runsError ? (
              <ErrorState message={runsError} onRetry={loadRuns} />
            ) : !runs ? (
              <div className="space-y-2 p-5 pt-0">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
            ) : runs.items.length === 0 ? (
              <EmptyState icon={Layers} title="No runs match these filters" />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-y border-ink-100 text-xs font-medium text-ink-500 dark:border-ink-800 dark:text-ink-400">
                        <th className="py-2.5 pl-5">Run</th>
                        <th className="py-2.5">Model</th>
                        <th className="py-2.5 text-right">Resumes</th>
                        <th className="py-2.5 text-right">Average</th>
                        <th className="py-2.5 text-right">Deviation</th>
                        <th className="py-2.5 pr-5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink-100 dark:divide-ink-800">
                      {runs.items.map((r) => (
                        <tr key={r.run_id} onClick={() => setDetail(r.run_id)} className="cursor-pointer hover:bg-ink-50 dark:hover:bg-ink-800/50">
                          <td className="py-3 pl-5">
                            <button type="button" className="text-left font-medium text-ink-900 hover:text-brand-700 dark:text-white dark:hover:text-brand-300" onClick={(e) => { e.stopPropagation(); setDetail(r.run_id); }}>
                              {r.job_title || "Untitled role"}
                            </button>
                            <p className="text-xs text-ink-500" title={formatDateTime(r.timestamp)}>{timeAgo(r.timestamp)}</p>
                          </td>
                          <td className="py-3 text-[13px] text-ink-600 dark:text-ink-300">{r.model_version === "model_b" ? "Model B" : "Model A"}</td>
                          <td className="tabular py-3 text-right text-[13px]">{r.batch_size}</td>
                          <td className="tabular py-3 text-right font-medium text-ink-900 dark:text-white">{r.avg_score}%</td>
                          <td className="tabular py-3 text-right text-[13px] text-ink-600 dark:text-ink-300">{r.drift_deviation_pct}%</td>
                          <td className="py-3 pr-5 text-right">{r.drift_detected ? <Badge tone="warn" dot>Drift</Badge> : <Badge tone="good" dot>Stable</Badge>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-between border-t border-ink-100 px-5 py-3 text-[13px] text-ink-500 dark:border-ink-800">
                  <span className="tabular">Page {runs.page} of {runs.pages} · {runs.total} runs</span>
                  <div className="flex gap-1">
                    <Button size="icon-sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page" />
                    <Button size="icon-sm" icon={ChevronRight} disabled={page >= runs.pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page" />
                  </div>
                </div>
              </>
            )}
          </section>

          <div className="flex justify-end">
            <Button variant="danger-ghost" size="sm" icon={Trash2} onClick={() => setConfirm("clear")}>Clear run history</Button>
          </div>
        </div>
      )}

      <RunDetail runId={detail} onClose={() => setDetail(null)} />

      <Modal
        open={confirm === "recalibrate"}
        onClose={() => setConfirm(null)}
        title="Recalibrate the baseline?"
        description="The baseline becomes the average of the three most recent runs. Future runs are checked for drift against it."
        footer={<><Button onClick={() => setConfirm(null)}>Cancel</Button><Button variant="primary" loading={busy === "recalibrate"} onClick={() => act("recalibrate")}>Recalibrate</Button></>}
      >
        <p className="text-sm text-ink-600 dark:text-ink-300">Current baseline: <b className="tabular">{metrics?.baseline_score}%</b></p>
        <AdminTokenField needed={config?.admin_protected} />
      </Modal>
      <Modal
        open={confirm === "clear"}
        onClose={() => setConfirm(null)}
        title="Clear all run history?"
        description="This permanently deletes every logged run and its metrics on the server. Candidates in your workspace are not affected."
        footer={<><Button onClick={() => setConfirm(null)}>Cancel</Button><Button variant="danger" loading={busy === "clear"} onClick={() => act("clear")}>Clear history</Button></>}
      >
        <AdminTokenField needed={config?.admin_protected} />
      </Modal>
    </Layout>
  );
}
