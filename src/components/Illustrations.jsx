// Product illustrations drawn as SVG: lightweight, sharp at any size and theme-aware.

function ResumeCard({ x, y, w = 150, score, tone, lines = 3, rotate = 0, name = 0 }) {
  const toneFill = { good: "fill-emerald-500", warn: "fill-amber-500", bad: "fill-rose-500" }[tone];
  const toneBg = {
    good: "fill-emerald-50 dark:fill-emerald-500/15",
    warn: "fill-amber-50 dark:fill-amber-500/15",
    bad: "fill-rose-50 dark:fill-rose-500/15",
  }[tone];
  const toneText = { good: "fill-emerald-700 dark:fill-emerald-300", warn: "fill-amber-700 dark:fill-amber-300", bad: "fill-rose-700 dark:fill-rose-300" }[tone];
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect width={w} height="64" rx="10" className="fill-white stroke-ink-200 dark:fill-ink-900 dark:stroke-ink-700" strokeWidth="1" />
      <circle cx="20" cy="22" r="9" className="fill-brand-100 dark:fill-brand-500/25" />
      <rect x="35" y="15" width={48 + name * 8} height="6" rx="3" className="fill-ink-700 dark:fill-ink-200" />
      <rect x="35" y="25" width="34" height="4" rx="2" className="fill-ink-300 dark:fill-ink-600" />
      {Array.from({ length: lines }).map((_, i) => (
        <rect key={i} x="12" y={40 + i * 7} width={[w - 60, w - 80, w - 95][i]} height="3.5" rx="1.75" className="fill-ink-200 dark:fill-ink-700" />
      ))}
      <rect x={w - 44} y="12" width="34" height="20" rx="6" className={toneBg} />
      <text x={w - 27} y="26" textAnchor="middle" fontSize="10.5" fontWeight="600" className={toneText} fontFamily="Inter Variable, system-ui">
        {score}
      </text>
      <rect x={w - 44} y="42" width="34" height="4" rx="2" className="fill-ink-100 dark:fill-ink-800" />
      <rect x={w - 44} y="42" width={34 * (score / 100)} height="4" rx="2" className={toneFill} />
    </g>
  );
}

export function HeroIllustration({ className }) {
  return (
    <svg viewBox="0 0 420 300" className={className} role="img" aria-label="Resumes being scored and ranked against a job description">
      <defs>
        <pattern id="if-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" fill="none" className="stroke-ink-200/70 dark:stroke-ink-800" strokeWidth="1" />
        </pattern>
      </defs>
      <rect x="10" y="10" width="400" height="280" rx="24" fill="url(#if-grid)" />

      {/* Incoming pile */}
      <g opacity="0.95">
        <rect x="34" y="70" width="96" height="124" rx="10" className="fill-white stroke-ink-200 dark:fill-ink-900 dark:stroke-ink-700" transform="rotate(-8 82 132)" />
        <rect x="38" y="66" width="96" height="124" rx="10" className="fill-white stroke-ink-200 dark:fill-ink-900 dark:stroke-ink-700" transform="rotate(4 86 128)" />
        <g transform="translate(40 64)">
          <rect width="96" height="124" rx="10" className="fill-white stroke-ink-300 dark:fill-ink-900 dark:stroke-ink-600" />
          <rect x="12" y="14" width="44" height="6" rx="3" className="fill-ink-700 dark:fill-ink-200" />
          <rect x="12" y="25" width="30" height="4" rx="2" className="fill-brand-400" />
          {[40, 50, 60, 76, 86, 96, 106].map((y, i) => (
            <rect key={y} x="12" y={y} width={[70, 60, 66, 72, 54, 64, 40][i]} height="3.5" rx="1.75" className="fill-ink-200 dark:fill-ink-700" />
          ))}
        </g>
      </g>

      {/* Filter funnel */}
      <g transform="translate(160 102)">
        <path d="M0 0h56l-20 26v24l-16 8V26z" className="fill-brand-600" />
        <path d="M0 0h56l-20 26v24l-16 8V26z" fill="none" className="stroke-brand-700" strokeWidth="1" strokeLinejoin="round" />
      </g>
      <path d="M140 128h14" className="stroke-ink-300 dark:stroke-ink-600" strokeWidth="2" strokeDasharray="3 4" strokeLinecap="round" />
      <path d="M222 128h14" className="stroke-brand-400" strokeWidth="2" strokeLinecap="round" />
      <path d="M232 123l6 5-6 5" fill="none" className="stroke-brand-400" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

      {/* Ranked results */}
      <ResumeCard x={246} y={44} score={92} tone="good" name={2} />
      <ResumeCard x={246} y={118} score={71} tone="warn" name={1} />
      <ResumeCard x={246} y={192} score={38} tone="bad" lines={2} />
      <g transform="translate(232 54)">
        <circle r="9" className="fill-emerald-500" />
        <path d="M-4 0l3 3 5-6" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function EmptyResultsIllustration({ className }) {
  return (
    <svg viewBox="0 0 220 150" className={className} role="img" aria-label="No candidates yet">
      <ellipse cx="110" cy="132" rx="78" ry="8" className="fill-ink-100 dark:fill-ink-800" />
      <g transform="translate(58 22) rotate(-6)">
        <rect width="80" height="100" rx="10" className="fill-white stroke-ink-200 dark:fill-ink-900 dark:stroke-ink-700" />
      </g>
      <g transform="translate(74 18)">
        <rect width="80" height="104" rx="10" className="fill-white stroke-ink-300 dark:fill-ink-900 dark:stroke-ink-600" />
        <circle cx="20" cy="22" r="9" className="fill-brand-100 dark:fill-brand-500/25" />
        <rect x="34" y="16" width="34" height="5" rx="2.5" className="fill-ink-600 dark:fill-ink-300" />
        <rect x="34" y="25" width="22" height="4" rx="2" className="fill-ink-300 dark:fill-ink-600" />
        {[44, 53, 62, 76, 85].map((y, i) => (
          <rect key={y} x="12" y={y} width={[56, 48, 52, 40, 50][i]} height="3.5" rx="1.75" className="fill-ink-200 dark:fill-ink-700" />
        ))}
      </g>
      <g transform="translate(150 86)">
        <circle r="20" className="fill-brand-600" />
        <path d="M-7 0h14M0 -7v14" stroke="white" strokeWidth="3" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function MonitoringIllustration({ className }) {
  return (
    <svg viewBox="0 0 220 150" className={className} role="img" aria-label="No screening runs recorded yet">
      <rect x="20" y="20" width="180" height="110" rx="14" className="fill-white stroke-ink-200 dark:fill-ink-900 dark:stroke-ink-700" />
      {[50, 72, 94].map((y) => (
        <line key={y} x1="36" x2="184" y1={y} y2={y} className="stroke-ink-100 dark:stroke-ink-800" strokeWidth="1" />
      ))}
      <line x1="36" x2="184" y1="66" y2="66" className="stroke-ink-400" strokeWidth="1.5" strokeDasharray="4 4" />
      <polyline points="36,92 66,80 96,84 126,62 156,70 184,54" fill="none" className="stroke-brand-500" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {[[36, 92], [66, 80], [96, 84], [126, 62], [156, 70], [184, 54]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="4" className="fill-white stroke-brand-500 dark:fill-ink-900" strokeWidth="2" />
      ))}
      <rect x="36" y="108" width="40" height="6" rx="3" className="fill-ink-200 dark:fill-ink-700" />
    </svg>
  );
}
