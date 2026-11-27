import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, Menu as MenuIcon, Moon, Plus, Sun, X } from "lucide-react";
import { MarkedResume } from "../components/MarkedResume.jsx";
import { cx } from "../components/ui.jsx";

const REPO_URL = "https://github.com/sroshans025/interviewfilterer";

/* ------------------------------------------------------------- helpers */

export function useSession() {
  const [state, setState] = useState({ loading: true, authEnabled: false, authenticated: false });
  useEffect(() => {
    fetch("/api/me", { headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((d) => setState({ loading: false, authEnabled: d.auth_enabled, authenticated: d.authenticated, user: d.user }))
      .catch(() => setState({ loading: false, authEnabled: false, authenticated: false }));
  }, []);
  return state;
}

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("if:theme", next ? "dark" : "light");
    setDark(next);
  };
  return [dark, toggle];
}

const appHref = (s) => (s.authenticated || !s.authEnabled ? "/app" : "/login");

export function Wordmark({ className, size = "md" }) {
  return (
    <a href="/" className={cx("flex items-center gap-2.5", className)} aria-label="InterviewFilterer home">
      <img src="/static/icons/mark.svg" alt="" width="28" height="28" className={cx("rounded-md dark:ring-1 dark:ring-ink-600", size === "lg" ? "h-8 w-8" : "h-7 w-7")} />
      <span className={cx("font-display font-semibold tracking-tight text-ink-900 dark:text-white", size === "lg" ? "text-[21px]" : "text-[19px]")}>InterviewFilterer</span>
    </a>
  );
}

/** Product screenshot with lazy loading, fixed aspect ratio and a typeset fallback. */
export function Shot({ name, alt, eager = false, className }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={cx("flex aspect-[16/10] items-center justify-center bg-ink-100 p-8 dark:bg-ink-900", className)}>
        <MarkedResume compact />
      </div>
    );
  }
  const common = { width: 1440, height: 900, decoding: "async", onError: () => setFailed(true) };
  const cls = cx("block aspect-[16/10] w-full object-cover object-top", className);
  return (
    <>
      <img src={`/static/img/${name}-light.jpg`} alt={alt} loading={eager ? "eager" : "lazy"} fetchpriority={eager ? "high" : undefined} {...common} className={cx(cls, "dark:hidden")} />
      <img src={`/static/img/${name}-dark.jpg`} alt="" aria-hidden loading="lazy" {...common} className={cx(cls, "hidden dark:block")} />
    </>
  );
}

function Figure({ n, caption, image, alt, eager }) {
  return (
    <figure>
      <div className="overflow-hidden rounded-md border border-ink-300/80 bg-white shadow-paper dark:border-ink-700 dark:bg-ink-900">
        <Shot name={image} alt={alt} eager={eager} />
      </div>
      <figcaption className="mt-3 flex gap-3 font-mono text-[12px] leading-relaxed text-ink-500 dark:text-ink-400">
        <span className="shrink-0 text-ink-900 dark:text-white">Fig. {n}</span>
        <span>{caption}</span>
      </figcaption>
    </figure>
  );
}

export function GoogleMark({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function InkButton({ href, children, className }) {
  return (
    <a href={href} className={cx("group inline-flex h-12 items-center gap-2.5 rounded-md bg-ink-900 px-5 text-[15px] font-medium text-ink-50 transition-colors hover:bg-brand-700 dark:bg-ink-50 dark:text-ink-900 dark:hover:bg-marker", className)}>
      {children}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </a>
  );
}

/* ---------------------------------------------------------------- nav */

const LINKS = [
  ["#how", "How it works"],
  ["#scoring", "Scoring"],
  ["#privacy", "Privacy"],
  ["#faq", "Questions"],
];

function Nav({ session }) {
  const [open, setOpen] = useState(false);
  const [dark, toggleTheme] = useTheme();
  return (
    <header className="sticky top-0 z-40 border-b border-ink-200 bg-ink-50/95 backdrop-blur-sm dark:border-ink-800 dark:bg-ink-950/95">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5 sm:px-8">
        <Wordmark />
        <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} className="text-[14px] text-ink-600 underline-offset-4 hover:text-ink-900 hover:underline dark:text-ink-300 dark:hover:text-white">{label}</a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-3">
          <button type="button" onClick={toggleTheme} className="flex h-9 w-9 items-center justify-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-ink-800 dark:hover:text-white" aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>
            {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          {session.authEnabled && !session.authenticated && (
            <a href="/login" className="hidden text-[14px] font-medium text-ink-700 underline-offset-4 hover:underline dark:text-ink-200 sm:inline">Sign in</a>
          )}
          <a href={appHref(session)} className="hidden h-9 items-center rounded-md bg-ink-900 px-4 text-[14px] font-medium text-ink-50 transition-colors hover:bg-brand-700 dark:bg-ink-50 dark:text-ink-900 dark:hover:bg-marker sm:inline-flex">
            {session.authenticated ? "Open the app" : "Start screening"}
          </a>
          <button type="button" className="flex h-9 w-9 items-center justify-center rounded-md text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800 md:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Toggle menu">
            {open ? <X className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav aria-label="Mobile" className="border-t border-ink-200 px-5 pb-5 pt-1 dark:border-ink-800 md:hidden">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="block border-b border-ink-200 py-3 text-[15px] text-ink-800 dark:border-ink-800 dark:text-ink-100">{label}</a>
          ))}
          <div className="mt-4 flex gap-3">
            {session.authEnabled && !session.authenticated && <a href="/login" className="flex h-11 flex-1 items-center justify-center rounded-md border border-ink-300 text-sm font-medium dark:border-ink-700">Sign in</a>}
            <a href={appHref(session)} className="flex h-11 flex-1 items-center justify-center rounded-md bg-ink-900 text-sm font-medium text-ink-50 dark:bg-ink-50 dark:text-ink-900">
              {session.authenticated ? "Open the app" : "Start screening"}
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}

/* --------------------------------------------------------------- hero */

function Hero({ session }) {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.2fr_1fr] lg:pb-28 lg:pt-20">
      <div>
        <p className="eyebrow">Resume screening for recruiters and hiring managers</p>
        <h1 className="mt-6 font-display text-[2.9rem] font-medium leading-[1.02] tracking-[-0.02em] text-ink-900 dark:text-white sm:text-[4rem] lg:text-[3.55rem] xl:text-[3.7rem]">
          <span className="lg:whitespace-nowrap">Read every resume.</span>
          <br />
          <span className="lg:whitespace-nowrap">Interview the <span className="marker italic">right ones.</span></span>
        </h1>
        <p className="mt-7 max-w-[34rem] text-[17px] leading-relaxed text-ink-600 dark:text-ink-300">
          Upload a stack of resumes and the job description. InterviewFilterer reads each one, marks the skills that match and the ones that are
          missing, and ranks the pile so you can spend your time on conversations, not triage.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
          <InkButton href={appHref(session)}>
            {session.authenticated ? "Open your workspace" : session.authEnabled ? "Sign in with Google" : "Start screening"}
          </InkButton>
          <a href="#how" className="text-[15px] font-medium text-ink-800 underline decoration-ink-300 underline-offset-[6px] hover:decoration-ink-900 dark:text-ink-100 dark:decoration-ink-600 dark:hover:decoration-white">
            See how it works
          </a>
        </div>
        <dl className="mt-12 grid max-w-lg grid-cols-3 border-t border-ink-300 pt-5 dark:border-ink-700">
          {[
            ["100", "resumes per batch"],
            ["3", "formats: PDF, DOCX, TXT"],
            ["0", "resumes kept on our servers"],
          ].map(([v, l]) => (
            <div key={l} className="pr-4">
              <dt className="sr-only">{l}</dt>
              <dd className="font-display text-3xl font-medium text-ink-900 dark:text-white">{v}</dd>
              <dd className="mt-1 text-[13px] leading-snug text-ink-500 dark:text-ink-400">{l}</dd>
            </div>
          ))}
        </dl>
      </div>
      <MarkedResume />
    </section>
  );
}

/* ---------------------------------------------------------- sections */

function SectionHead({ n, kicker, title, children }) {
  return (
    <div className="grid gap-6 border-t border-ink-900 pt-6 dark:border-ink-200 lg:grid-cols-[180px_1fr]">
      <p className="font-mono text-[12px] text-ink-500 dark:text-ink-400">
        <span className="text-ink-900 dark:text-white">{n}</span> — {kicker}
      </p>
      <div>
        <h2 className="max-w-3xl font-display text-[2.1rem] font-medium leading-[1.1] tracking-[-0.015em] text-ink-900 dark:text-white sm:text-[2.6rem]">{title}</h2>
        {children && <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-ink-600 dark:text-ink-300">{children}</p>}
      </div>
    </div>
  );
}

const STEPS = [
  ["Describe the role", "Paste the job description or start from one of five templates. Mark which skills are non-negotiable and which are a bonus. The app suggests skills it finds in your description."],
  ["Drop in the resumes", "Up to 100 PDF, DOCX or text files at a time. Duplicates and unreadable scans are listed with the reason, never silently dropped."],
  ["Review the ranking", "Open anyone to see how their score was built, which skills they cover, and their resume with every match highlighted. Mark Proceed, Hold or Reject and keep notes."],
  ["Follow up and export", "Copy a ready-made interview or rejection email, send the shortlist to your ATS, or export it to CSV, Excel or JSON."],
];

function How() {
  return (
    <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8 lg:py-28">
      <SectionHead n="01" kicker="How it works" title="From an inbox full of attachments to a shortlist you can defend." />
      <ol className="mt-14 grid gap-x-12 lg:ml-[180px] lg:grid-cols-2">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="flex gap-5 border-t border-ink-200 py-6 dark:border-ink-800">
            <span className="font-mono text-[13px] text-ink-400">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <h3 className="text-[17px] font-semibold text-ink-900 dark:text-white">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-600 dark:text-ink-300">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-16 lg:ml-[180px]">
        <Figure n={1} image="candidates" alt="Candidates ranked for a Senior ML Engineer role, with one profile open showing the score breakdown" caption="Eight candidates ranked for a Senior Machine Learning Engineer role. The open profile shows how a 90% score was built." eager />
      </div>
    </section>
  );
}

function Scoring() {
  const parts = [
    ["Document similarity", "How closely the resume's wording overlaps with the job description as a whole."],
    ["Keyword coverage", "The share of the description's key terms that actually appear in the resume."],
    ["Skill requirements", "Your must-haves count for 80%, nice-to-haves for 20%. Missing must-haves pull the score down hard."],
  ];
  return (
    <section id="scoring" className="scroll-mt-20 border-y border-ink-200 bg-white dark:border-ink-800 dark:bg-ink-900">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
        <SectionHead n="02" kicker="Scoring" title="A number you can explain to a hiring manager.">
          No black box. Every score is three parts, shown on every candidate, so you can see why someone ranked where they did.
        </SectionHead>
        <div className="mt-14 grid gap-12 lg:ml-[180px] lg:grid-cols-[1fr_1.15fr]">
          <dl className="divide-y divide-ink-200 border-y border-ink-200 dark:divide-ink-800 dark:border-ink-800">
            {parts.map(([t, d], i) => (
              <div key={t} className="grid grid-cols-[auto_1fr] gap-x-5 py-5">
                <dt className="font-display text-2xl text-ink-400">{["a", "b", "c"][i]}.</dt>
                <dd>
                  <p className="text-[16px] font-semibold text-ink-900 dark:text-white">{t}</p>
                  <p className="mt-1 text-[15px] leading-relaxed text-ink-600 dark:text-ink-300">{d}</p>
                </dd>
              </div>
            ))}
            <div className="py-5 text-[15px] leading-relaxed text-ink-600 dark:text-ink-300">
              Two scoring models are built in. Run a batch with each and compare them on the monitoring page, which also flags batches whose
              scores drift away from your baseline.
            </div>
          </dl>
          <Figure n={2} image="monitoring" alt="Model monitoring with a score trend against the baseline and a comparison of two scoring models" caption="Score trend per batch against the baseline (shaded band), and the two models side by side." />
        </div>
      </div>
    </section>
  );
}

function Features() {
  const items = [
    ["Blind review", "Hide names, emails and phone numbers with one switch, so the first pass is about skills and experience. Exports respect it too."],
    ["Highlighted resumes", "Must-haves in one colour, nice-to-haves in another, plus find-in-resume for anything else you're looking for."],
    ["Decisions and notes", "Proceed, Hold or Reject one at a time or in bulk. Notes save as you type."],
    ["Email drafts", "Interview, hold and rejection emails written for each decision, signed with your name and company."],
    ["Exports", "CSV for any spreadsheet, a formatted Excel workbook, or full JSON. Back up and restore your whole workspace."],
    ["Optional Claude extraction", "Add an Anthropic key and names, education and experience are read by Claude instead of rules."],
  ];
  return (
    <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
      <SectionHead n="03" kicker="The details" title="The small things that make the first pass faster." />
      <div className="mt-14 grid gap-x-12 sm:grid-cols-2 lg:ml-[180px]">
        {items.map(([t, d]) => (
          <div key={t} className="border-t border-ink-200 py-6 dark:border-ink-800">
            <h3 className="text-[16px] font-semibold text-ink-900 dark:text-white">{t}</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-600 dark:text-ink-300">{d}</p>
          </div>
        ))}
      </div>
      <div className="mt-14 grid gap-10 lg:ml-[180px] lg:grid-cols-2">
        <Figure n={3} image="screen" alt="Screening page with a job description, skills and an upload queue" caption="Defining the role: description, must-haves and the upload queue." />
        <Figure n={4} image="dashboard" alt="Overview dashboard with score distribution and common skill gaps" caption="The overview: score distribution, the most common gaps, and who's on the shortlist." />
      </div>
    </section>
  );
}

function Privacy() {
  return (
    <section id="privacy" className="scroll-mt-20 bg-ink-900 text-ink-100 dark:bg-black">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[180px_1fr] lg:py-28">
        <p className="font-mono text-[12px] text-ink-400"><span className="text-white">04</span> — Privacy</p>
        <div>
          <blockquote className="max-w-3xl font-display text-[2.2rem] font-medium leading-[1.12] tracking-[-0.015em] text-white sm:text-[2.9rem]">
            “We read resumes. <span className="italic text-marker">We don't keep them.</span>”
          </blockquote>
          <div className="mt-12 grid gap-8 border-t border-ink-700 pt-8 md:grid-cols-3">
            {[
              ["Read in memory", "Files are parsed to score them and then discarded. They're never written to disk or a database."],
              ["Your shortlist stays local", "Candidates, notes and decisions are saved in your own browser, not on a shared server."],
              ["Metrics only", "Run history keeps scores with anonymous references. No names, contact details or resume text."],
            ].map(([t, d]) => (
              <div key={t}>
                <h3 className="text-[16px] font-semibold text-white">{t}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-300">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

const FAQS = [
  ["Which files can I upload?", "PDF, DOCX and plain-text resumes, up to 4 MB each and 100 per batch. Scanned image-only PDFs have no readable text, so they're flagged rather than scored."],
  ["How is the match score calculated?", "It combines document similarity, keyword coverage and your must-have and nice-to-have skills. The breakdown is shown on every candidate's profile."],
  ["Is my candidates' data stored?", "No resume is stored on the server. Your shortlist, notes and decisions are kept in your browser, and you can back them up or clear them from Settings."],
  ["Can I send candidates to our ATS?", "Yes. When an ATS webhook is configured on the server, you can send any reviewed candidate, with your decision and notes, from their profile."],
  ["Do I need an account?", "When sign-in is enabled you use your Google account, and we only receive your name, email address and photo. Nothing else."],
];

function Faq() {
  return (
    <section id="faq" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8 lg:py-28">
      <SectionHead n="05" kicker="Questions" title="Things people ask before their first batch." />
      <div className="mt-12 border-b border-ink-200 dark:border-ink-800 lg:ml-[180px]">
        {FAQS.map(([q, a], i) => (
          <details key={q} open={i === 0} className="group border-t border-ink-200 dark:border-ink-800">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[17px] font-medium text-ink-900 hover:text-brand-700 dark:text-white dark:hover:text-brand-300 [&::-webkit-details-marker]:hidden">
              {q}
              <Plus className="h-5 w-5 shrink-0 text-ink-400 transition-transform duration-200 group-open:rotate-45" aria-hidden />
            </summary>
            <p className="max-w-3xl pb-6 text-[15px] leading-relaxed text-ink-600 dark:text-ink-300">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Closing({ session }) {
  return (
    <section className="border-t border-ink-200 dark:border-ink-800">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-5 py-20 sm:px-8 lg:flex-row lg:items-end lg:py-24">
        <h2 className="max-w-2xl font-display text-[2.4rem] font-medium leading-[1.05] tracking-[-0.02em] text-ink-900 dark:text-white sm:text-[3.4rem]">
          Your next hire is somewhere in <span className="marker italic">that pile.</span>
        </h2>
        <InkButton href={appHref(session)}>{session.authenticated ? "Open your workspace" : "Start your first batch"}</InkButton>
      </div>
    </section>
  );
}

function Footer({ session }) {
  return (
    <footer className="border-t border-ink-200 dark:border-ink-800">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <Wordmark />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-ink-500 dark:text-ink-400">
          <a href="#how" className="hover:text-ink-900 dark:hover:text-white">How it works</a>
          <a href="#privacy" className="hover:text-ink-900 dark:hover:text-white">Privacy</a>
          <a href={appHref(session)} className="hover:text-ink-900 dark:hover:text-white">{session.authEnabled && !session.authenticated ? "Sign in" : "Open the app"}</a>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-ink-900 dark:hover:text-white">
            Source on GitHub <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </a>
        </nav>
        <p className="font-mono text-[12px] text-ink-400">© {new Date().getFullYear()} InterviewFilterer</p>
      </div>
    </footer>
  );
}

export default function Landing() {
  const session = useSession();
  useEffect(() => {
    document.title = "InterviewFilterer · Read every resume. Interview the right ones.";
  }, []);
  return (
    <div className="min-h-screen bg-ink-50 dark:bg-ink-950">
      <Nav session={session} />
      <main>
        <Hero session={session} />
        <How />
        <Scoring />
        <Features />
        <Privacy />
        <Faq />
        <Closing session={session} />
      </main>
      <Footer session={session} />
    </div>
  );
}
