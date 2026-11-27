import { cx } from "./ui.jsx";

/**
 * A typeset resume marked up the way a recruiter would: highlighted skills, a circled
 * score and margin notes in red pen. Pure HTML/SVG so it's crisp, light and theme-aware.
 */
function Mark({ children, delay = 0 }) {
  return (
    <span className="marker animate-sweep" style={{ animationDelay: `${0.4 + delay}s` }}>
      {children}
    </span>
  );
}

function BackSheet({ className, name, score }) {
  return (
    <div className={cx("absolute rounded-[3px] border border-ink-200 bg-[#fffdf8] p-5 shadow-paper dark:border-ink-700 dark:bg-ink-850", className)} aria-hidden>
      <div className="flex items-start justify-between">
        <div>
          <div className="font-display text-[15px] font-semibold text-ink-800 dark:text-ink-100">{name}</div>
          <div className="mt-2 h-1.5 w-24 rounded-full bg-ink-200 dark:bg-ink-700" />
        </div>
        <span className="font-mono text-[11px] text-ink-400">{score}</span>
      </div>
      <div className="mt-4 space-y-1.5">
        {[88, 72, 80, 64].map((w, i) => (
          <div key={i} className="h-1.5 rounded-full bg-ink-100 dark:bg-ink-800" style={{ width: `${w}%` }} />
        ))}
      </div>
    </div>
  );
}

export function MarkedResume({ className, compact = false }) {
  return (
    <figure className={cx("relative mx-auto w-full max-w-[460px] select-none", className)}>
      <div className="relative pb-6 pl-6 pr-14 pt-8">
        <BackSheet className="left-0 top-0 h-[78%] w-[82%] -rotate-[2.5deg]" name="Marcus Chen" score="52" />
        <BackSheet className="left-3 top-3 h-[80%] w-[84%] rotate-[1.2deg]" name="Elena Rossi" score="40" />

        {/* Front sheet */}
        <div className="relative rounded-[3px] border border-ink-200 bg-[#fffdf8] px-7 py-6 text-ink-700 shadow-paper dark:border-ink-700 dark:bg-ink-850 dark:text-ink-200">
          <div className="flex items-baseline justify-between gap-3 border-b border-ink-200 pb-3 dark:border-ink-700">
            <div>
              <p className="font-display text-[26px] font-semibold leading-none tracking-tight text-ink-900 dark:text-white">Priya Nair</p>
              <p className="mt-1.5 text-[12.5px] text-ink-500 dark:text-ink-400">Staff ML Scientist · Bangalore</p>
            </div>
            <p className="hidden font-mono text-[10.5px] text-ink-400 xl:block">priya.nair@example.com</p>
          </div>

          <div className="mt-3.5 space-y-3.5 text-[12.5px] leading-relaxed">
            <section>
              <p className="eyebrow !text-[9.5px]">Summary</p>
              <p className="mt-1">
                Applied scientist with <Mark delay={0.15}>8 years of experience</Mark> in deep learning and NLP, leading model
                training infrastructure.
              </p>
            </section>
            {!compact && (
              <section>
                <p className="eyebrow !text-[9.5px]">Experience</p>
                <p className="mt-1">
                  <span className="font-medium text-ink-900 dark:text-white">Lumen AI</span> — trained transformer models in{" "}
                  <Mark delay={0.3}>PyTorch</Mark>, shipped inference services with <Mark delay={0.45}>Docker</Mark> on AWS.
                </p>
              </section>
            )}
            <section>
              <p className="eyebrow !text-[9.5px]">Skills</p>
              <p className="mt-1">
                <Mark delay={0.6}>Python</Mark>, PyTorch, <Mark delay={0.75}>Deep Learning</Mark>, <Mark delay={0.9}>SQL</Mark>, Kubernetes,
                MLflow, CI/CD
              </p>
            </section>
            <section>
              <p className="eyebrow !text-[9.5px]">Education</p>
              <p className="mt-1">PhD, Computer Science — IISc</p>
            </section>
          </div>
        </div>

        {/* Red-pen annotations */}
        <div className="pointer-events-none absolute right-0 top-2 w-[92px] text-pen dark:text-[#ff8787]" aria-hidden>
          <div className="relative flex h-[70px] items-center justify-center">
            <span className="font-display text-[34px] font-semibold leading-none">90</span>
            <svg viewBox="0 0 100 74" className="absolute inset-0 h-full w-full" fill="none">
              <path
                d="M58 8C30 4 8 18 9 38c1 22 30 31 55 27 22-4 34-18 30-34C90 14 70 6 46 9"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                className="animate-draw"
                style={{ strokeDasharray: 260, "--len": 260 }}
              />
            </svg>
          </div>
          <p className="mt-1 -rotate-[4deg] text-center font-display text-[15px] italic leading-tight">strong<br />match</p>
        </div>
        <p className="pointer-events-none absolute -right-1 bottom-24 w-[96px] rotate-[3deg] text-center font-display text-[14px] italic leading-tight text-pen dark:text-[#ff8787]" aria-hidden>
          6 / 6<br />must-haves ✓
        </p>
      </div>
      <figcaption className="sr-only">An example resume with matching skills highlighted and a match score of 90 circled.</figcaption>
    </figure>
  );
}
