import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { formatDateTime } from "../lib/format.js";

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function Tooltip({ x, y, width, children }) {
  if (x === null) return null;
  const left = Math.min(Math.max(x, 80), Math.max(80, width - 80));
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-ink-200 bg-white px-3 py-2 text-xs shadow-pop dark:border-ink-700 dark:bg-ink-900"
      style={{ left, top: y - 10 }}
      role="status"
    >
      {children}
    </div>
  );
}

const ORD = { "Strong Match": "var(--viz-ord-strong)", Moderate: "var(--viz-ord-moderate)", Weak: "var(--viz-ord-weak)" };

/* -------------------------------------------- Score trend vs baseline */

export function TrendChart({ points, baseline, thresholdPct, height = 240 }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const pad = { top: 16, right: 16, bottom: 28, left: 36 };
  const innerW = Math.max(0, width - pad.left - pad.right);
  const innerH = height - pad.top - pad.bottom;
  const n = points.length;
  const xAt = (i) => pad.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const yAt = (v) => pad.top + innerH - (Math.max(0, Math.min(100, v)) / 100) * innerH;
  const band = baseline * (thresholdPct / 100);
  const path = points.map((p, i) => `${i ? "L" : "M"}${xAt(i).toFixed(1)},${yAt(p.avg_score).toFixed(1)}`).join(" ");
  const tickEvery = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(innerW / 90))));

  const onMove = (e) => {
    if (!n) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const i = n === 1 ? 0 : Math.round(((x - pad.left) / innerW) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  const hp = hover !== null ? points[hover] : null;

  return (
    <div className="viz relative" ref={ref}>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500 dark:text-ink-400">
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: "var(--viz-series-1)" }} />Average match score per run</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: "var(--viz-ref)" }} />Baseline {baseline}%</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-4 rounded-sm" style={{ background: "var(--viz-band)" }} />Expected range (±{thresholdPct}%)</span>
        <span className="inline-flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" style={{ color: "var(--viz-critical)" }} aria-hidden />Drift detected</span>
      </div>
      {width > 0 && (
        <svg width={width} height={height} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label={`Average match score across ${n} runs compared with a baseline of ${baseline}%`}>
          {[0, 25, 50, 75, 100].map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={yAt(t)} y2={yAt(t)} stroke={t === 0 ? "var(--viz-axis)" : "var(--viz-grid)"} strokeWidth="1" />
              <text x={pad.left - 8} y={yAt(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--viz-text)" className="tabular">{t}</text>
            </g>
          ))}
          <rect x={pad.left} width={innerW} y={yAt(Math.min(100, baseline + band))} height={Math.max(0, yAt(Math.max(0, baseline - band)) - yAt(Math.min(100, baseline + band)))} fill="var(--viz-band)" />
          <line x1={pad.left} x2={width - pad.right} y1={yAt(baseline)} y2={yAt(baseline)} stroke="var(--viz-ref)" strokeWidth="1.5" strokeDasharray="5 4" />
          {points.map((p, i) =>
            i % tickEvery === 0 || i === n - 1 ? (
              <text key={p.run_id} x={xAt(i)} y={height - 8} textAnchor={n === 1 ? "middle" : i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="11" fill="var(--viz-text)">
                {new Date(p.timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </text>
            ) : null
          )}
          {hp && <line x1={xAt(hover)} x2={xAt(hover)} y1={pad.top} y2={pad.top + innerH} stroke="var(--viz-axis)" strokeWidth="1" />}
          {n > 1 && <path d={path} fill="none" stroke="var(--viz-series-1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
          {points.map((p, i) => (
            <circle
              key={p.run_id}
              cx={xAt(i)}
              cy={yAt(p.avg_score)}
              r={hover === i ? 5.5 : 4}
              fill={p.drift_detected ? "var(--viz-critical)" : "var(--viz-series-1)"}
              stroke="var(--viz-surface)"
              strokeWidth="2"
            />
          ))}
        </svg>
      )}
      {hp && (
        <Tooltip x={xAt(hover)} y={yAt(hp.avg_score) + 28} width={width}>
          <p className="font-semibold text-ink-900 dark:text-white">{formatDateTime(hp.timestamp)}</p>
          <p className="tabular mt-1 text-ink-600 dark:text-ink-300">Average score <b className="text-ink-900 dark:text-white">{hp.avg_score}%</b></p>
          <p className="tabular text-ink-600 dark:text-ink-300">{hp.batch_size} resume{hp.batch_size === 1 ? "" : "s"} · {hp.model_version === "model_b" ? "Model B" : "Model A"}</p>
          {hp.drift_detected && (
            <p className="mt-1 flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400"><AlertTriangle className="h-3.5 w-3.5" aria-hidden />Outside expected range</p>
          )}
        </Tooltip>
      )}
    </div>
  );
}

/* ------------------------------------- Strong / Moderate / Weak split */

export function DistributionBar({ counts }) {
  const [hover, setHover] = useState(null);
  const total = counts.strong + counts.moderate + counts.weak;
  const segs = [
    { key: "Strong Match", label: "Strong", value: counts.strong },
    { key: "Moderate", label: "Moderate", value: counts.moderate },
    { key: "Weak", label: "Weak", value: counts.weak },
  ];
  if (!total) return null;
  return (
    <div className="viz">
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded" role="img" aria-label={segs.map((s) => `${s.label}: ${s.value}`).join(", ")}>
        {segs.filter((s) => s.value > 0).map((s) => (
          <div
            key={s.key}
            onMouseEnter={() => setHover(s.key)}
            onMouseLeave={() => setHover(null)}
            className="h-full first:rounded-l last:rounded-r transition-opacity"
            style={{ width: `${(s.value / total) * 100}%`, background: ORD[s.key], opacity: hover && hover !== s.key ? 0.45 : 1 }}
            title={`${s.label}: ${s.value} (${Math.round((s.value / total) * 100)}%)`}
          />
        ))}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {segs.map((s) => (
          <div key={s.key} onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)}>
            <dt className="flex items-center gap-1.5 text-xs text-ink-500 dark:text-ink-400">
              <span className="h-2 w-2 rounded-sm" style={{ background: ORD[s.key] }} aria-hidden />
              {s.label}
            </dt>
            <dd className="tabular mt-0.5 text-sm font-semibold text-ink-900 dark:text-white">
              {s.value} <span className="font-normal text-ink-500 dark:text-ink-400">· {Math.round((s.value / total) * 100)}%</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* ------------------------------------------------ Score histogram */

export function ScoreHistogram({ scores, height = 180 }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const bins = useMemo(() => {
    const b = Array.from({ length: 10 }, (_, i) => ({ from: i * 10, to: i * 10 + 10, count: 0 }));
    scores.forEach((s) => (b[Math.min(9, Math.floor(s / 10))].count += 1));
    return b;
  }, [scores]);
  const max = Math.max(1, ...bins.map((b) => b.count));
  const pad = { top: 18, bottom: 24, left: 4, right: 4 };
  const innerH = height - pad.top - pad.bottom;
  const slot = (width - pad.left - pad.right) / bins.length;
  const barW = Math.max(4, slot - 6);
  // Colour each band by the classification of its midpoint (Strong >= 80, Moderate >= 55).
  const cls = (from) => (from + 5 >= 80 ? "Strong Match" : from + 5 >= 55 ? "Moderate" : "Weak");

  return (
    <div className="viz relative" ref={ref}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Number of candidates in each 10-point score band" onMouseLeave={() => setHover(null)}>
          <line x1={pad.left} x2={width - pad.right} y1={pad.top + innerH} y2={pad.top + innerH} stroke="var(--viz-axis)" />
          {bins.map((b, i) => {
            const h = (b.count / max) * innerH;
            const x = pad.left + i * slot + (slot - barW) / 2;
            const y = pad.top + innerH - h;
            const r = Math.min(4, barW / 2, h);
            return (
              <g key={b.from} onMouseEnter={() => setHover(i)}>
                <rect x={pad.left + i * slot} y={pad.top} width={slot} height={innerH} fill="transparent" />
                {b.count > 0 && (
                  <path
                    d={`M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${y + h} Z`}
                    fill={ORD[cls(b.from)]}
                    opacity={hover === null || hover === i ? 1 : 0.5}
                  />
                )}
                {b.count > 0 && (
                  <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--viz-text)" className="tabular">{b.count}</text>
                )}
                {i % 2 === 0 && (
                  <text x={pad.left + i * slot} y={height - 6} fontSize="11" fill="var(--viz-text)" className="tabular">{b.from}</text>
                )}
              </g>
            );
          })}
          <text x={width - pad.right} y={height - 6} textAnchor="end" fontSize="11" fill="var(--viz-text)">100</text>
        </svg>
      )}
      {hover !== null && width > 0 && (
        <Tooltip x={pad.left + hover * slot + slot / 2} y={pad.top + innerH - (bins[hover].count / max) * innerH} width={width}>
          <p className="font-semibold text-ink-900 dark:text-white">Score {bins[hover].from}–{bins[hover].to === 100 ? 100 : bins[hover].to - 1}</p>
          <p className="tabular text-ink-600 dark:text-ink-300">{bins[hover].count} candidate{bins[hover].count === 1 ? "" : "s"}</p>
        </Tooltip>
      )}
    </div>
  );
}

/* -------------------------------------- Model A/B comparison bars */

export function ModelComparison({ rows }) {
  const [hover, setHover] = useState(null);
  if (!rows.length) return null;
  return (
    <div className="viz space-y-4">
      {rows.map((r) => (
        <div key={r.model_version} className="relative" onMouseEnter={() => setHover(r.model_version)} onMouseLeave={() => setHover(null)}>
          <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
            <span className="font-medium text-ink-800 dark:text-ink-100">{r.label}</span>
            <span className="tabular font-semibold text-ink-900 dark:text-white">{r.avg_score}%</span>
          </div>
          <div className="h-2.5 w-full rounded bg-ink-100 dark:bg-ink-800">
            <div className="h-full rounded transition-[width] duration-500" style={{ width: `${r.avg_score}%`, background: "var(--viz-series-1)", opacity: hover && hover !== r.model_version ? 0.5 : 1 }} />
          </div>
          <p className="tabular mt-1 text-xs text-ink-500 dark:text-ink-400">
            {r.runs} run{r.runs === 1 ? "" : "s"} · {r.candidates} resume{r.candidates === 1 ? "" : "s"} · {r.avg_latency_ms} ms avg · confidence {Math.round(r.avg_confidence * 100)}%
          </p>
        </div>
      ))}
    </div>
  );
}
