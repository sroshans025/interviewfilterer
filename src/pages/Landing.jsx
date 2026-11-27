import { useEffect, useState } from "react";
import {
  Activity, ArrowRight, BarChart3, Check, CheckCircle2, ChevronDown, EyeOff, FileSearch, Gauge,
  Github, Layers, Lock, Mail, Menu as MenuIcon, Moon, ShieldCheck, Sparkles, Sun, Upload, Users, X,
} from "lucide-react";
import { HeroIllustration } from "../components/Illustrations.jsx";
import { cx } from "../components/ui.jsx";

const REPO_URL = "https://github.com/sroshans025/interviewfilterer";

/* ------------------------------------------------------------- helpers */

function useSession() {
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

/** Screenshot with lazy loading, fixed aspect ratio and an illustrated fallback. */
function Shot({ name, alt, eager = false, className }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={cx("flex aspect-[16/10] items-center justify-center bg-ink-50 p-8 dark:bg-ink-900", className)}>
        <HeroIllustration className="w-full max-w-md" />
      </div>
    );
  }
  const common = {
    alt,
    width: 1440,
    height: 900,
    decoding: "async",
    onError: () => setFailed(true),
    className: cx("block aspect-[16/10] w-full object-cover object-top", className),
  };
  return (
    <>
      <img src={`/static/img/${name}-light.jpg`} loading={eager ? "eager" : "lazy"} fetchpriority={eager ? "high" : undefined} {...common} className={cx(common.className, "dark:hidden")} />
      <img src={`/static/img/${name}-dark.jpg`} loading="lazy" {...common} alt="" aria-hidden className={cx(common.className, "hidden dark:block")} />
    </>
  );
}

function BrowserFrame({ children, url = "interviewfilterer.vercel.app/app", className }) {
  return (
    <div className={cx("overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-[0_30px_80px_-20px_rgba(30,54,175,0.35)] ring-1 ring-black/5 dark:border-ink-700 dark:bg-ink-900 dark:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)]", className)}>
      <div className="flex items-center gap-2 border-b border-ink-100 bg-ink-50/80 px-4 py-2.5 dark:border-ink-800 dark:bg-ink-950/60">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <div className="mx-auto flex max-w-xs flex-1 items-center justify-center gap-1.5 rounded-md bg-white px-3 py-1 text-[11px] text-ink-500 ring-1 ring-ink-200 dark:bg-ink-900 dark:text-ink-400 dark:ring-ink-700">
          <Lock className="h-3 w-3" aria-hidden />
          {url}
        </div>
        <span className="w-12" />
      </div>
      {children}
    </div>
  );
}

function GoogleMark({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function PrimaryCta({ session, size = "lg", label }) {
  const href = session.authenticated || !session.authEnabled ? "/app" : "/login";
  const text = label || (session.authenticated ? "Open your workspace" : session.authEnabled ? "Get started with Google" : "Start screening free");
  return (
    <a
      href={href}
      className={cx(
        "group inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:-translate-y-0.5 hover:bg-brand-700 hover:shadow-xl hover:shadow-brand-600/30 active:translate-y-0",
        size === "lg" ? "h-12 px-6 text-[15px]" : "h-10 px-4 text-sm"
      )}
    >
      {session.authEnabled && !session.authenticated && (
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white"><GoogleMark className="h-4 w-4" /></span>
      )}
      {text}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </a>
  );
}

/* ---------------------------------------------------------------- nav */

const LINKS = [
  ["#features", "Features"],
  ["#how-it-works", "How it works"],
  ["#privacy", "Privacy"],
  ["#faq", "FAQ"],
];

function Nav({ session }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [dark, toggleTheme] = useTheme();
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header className={cx("fixed inset-x-0 top-0 z-40 transition-all", scrolled || open ? "border-b border-ink-200/70 bg-white/80 backdrop-blur-xl dark:border-ink-800 dark:bg-ink-950/80" : "border-b border-transparent")}>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-5 sm:px-8">
        <a href="/" className="flex items-center gap-2.5" aria-label="InterviewFilterer home">
          <img src="/static/favicon.svg" alt="" width="32" height="32" className="h-8 w-8" />
          <span className="text-[15px] font-semibold tracking-tight text-ink-900 dark:text-white">InterviewFilterer</span>
        </a>
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} className="rounded-lg px-3 py-2 text-sm font-medium text-ink-600 transition-colors hover:bg-ink-100/70 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-ink-800 dark:hover:text-white">{label}</a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={toggleTheme} className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-500 hover:bg-ink-100 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-ink-800 dark:hover:text-white" aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>
            {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          {!session.authenticated && session.authEnabled && (
            <a href="/login" className="hidden h-9 items-center rounded-lg px-3 text-sm font-semibold text-ink-700 hover:bg-ink-100 dark:text-ink-200 dark:hover:bg-ink-800 sm:inline-flex">Sign in</a>
          )}
          <a href={session.authenticated || !session.authEnabled ? "/app" : "/login"} className="hidden h-9 items-center gap-1.5 rounded-lg bg-ink-900 px-3.5 text-sm font-semibold text-white transition hover:bg-ink-700 dark:bg-white dark:text-ink-900 dark:hover:bg-ink-200 sm:inline-flex">
            {session.authenticated ? "Open app" : "Get started"} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </a>
          <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800 md:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Toggle menu">
            {open ? <X className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav aria-label="Mobile" className="animate-fade-in border-t border-ink-100 px-5 pb-5 pt-2 dark:border-ink-800 md:hidden">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 text-[15px] font-medium text-ink-700 hover:bg-ink-100 dark:text-ink-200 dark:hover:bg-ink-800">{label}</a>
          ))}
          <div className="mt-3 grid grid-cols-2 gap-2">
            {session.authEnabled && !session.authenticated && <a href="/login" className="flex h-11 items-center justify-center rounded-xl border border-ink-200 text-sm font-semibold dark:border-ink-700">Sign in</a>}
            <a href={session.authenticated || !session.authEnabled ? "/app" : "/login"} className={cx("flex h-11 items-center justify-center rounded-xl bg-brand-600 text-sm font-semibold text-white", (!session.authEnabled || session.authenticated) && "col-span-2")}>
              {session.authenticated ? "Open app" : "Get started"}
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}

/* --------------------------------------------------------------- hero */

function FloatingCard({ className, children, delay = "0s" }) {
  return (
    <div className={cx("absolute hidden animate-float rounded-2xl border border-ink-200/80 bg-white/95 p-3.5 shadow-pop backdrop-blur dark:border-ink-700 dark:bg-ink-900/95 lg:block", className)} style={{ animationDelay: delay }} aria-hidden>
      {children}
    </div>
  );
}

function Hero({ session }) {
  return (
    <section className="relative overflow-hidden pb-20 pt-32 sm:pt-36 lg:pb-28">
      {/* Background: soft glows + fading grid */}
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
        <div className="absolute left-1/2 top-[-18rem] h-[42rem] w-[42rem] -translate-x-1/2 rounded-full bg-brand-400/25 blur-[120px] dark:bg-brand-600/25" />
        <div className="absolute right-[-10rem] top-40 h-[26rem] w-[26rem] rounded-full bg-sky-300/25 blur-[110px] dark:bg-sky-500/10" />
        <div className="absolute left-[-12rem] top-[28rem] h-[24rem] w-[24rem] rounded-full bg-violet-300/20 blur-[110px] dark:bg-violet-600/10" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(100,116,139,0.09)_1px,transparent_1px),linear-gradient(to_bottom,rgba(100,116,139,0.09)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_70%_55%_at_50%_0%,black_40%,transparent_100%)]" />
      </div>

      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <a href="#how-it-works" className="inline-flex animate-fade-in items-center gap-2 rounded-full border border-brand-200/80 bg-white/70 py-1 pl-1 pr-3 text-[13px] font-medium text-brand-800 shadow-sm backdrop-blur transition hover:border-brand-300 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200">
            <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">New</span>
            Model monitoring and blind review
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </a>
          <h1 className="mt-7 text-[2.6rem] font-semibold leading-[1.05] tracking-[-0.035em] text-ink-900 dark:text-white sm:text-6xl lg:text-[4.25rem]">
            Find your best candidates in{" "}
            <span className="relative whitespace-nowrap text-brand-600 dark:text-brand-400">
              minutes
              <svg viewBox="0 0 220 14" className="absolute -bottom-2 left-0 h-3 w-full text-brand-300 dark:text-brand-600" preserveAspectRatio="none" aria-hidden>
                <path d="M2 10c40-7 120-10 216-4" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
              </svg>
            </span>
            , not weeks.
          </h1>
          <p className="mx-auto mt-7 max-w-2xl text-lg leading-relaxed text-ink-600 dark:text-ink-300">
            Drop in a stack of resumes and a job description. InterviewFilterer scores every candidate, shows exactly which skills match or are missing,
            and gives you a ranked shortlist you can review, annotate and export.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <PrimaryCta session={session} />
            <a href="#how-it-works" className="inline-flex h-12 items-center gap-2 rounded-xl border border-ink-200 bg-white/80 px-6 text-[15px] font-semibold text-ink-800 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:border-ink-300 hover:bg-white dark:border-ink-700 dark:bg-ink-900/70 dark:text-ink-100 dark:hover:bg-ink-900">
              See how it works
            </a>
          </div>
          <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-ink-500 dark:text-ink-400">
            {["PDF, DOCX and TXT", "Up to 100 resumes per batch", "Resumes never stored on our servers"].map((t) => (
              <li key={t} className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden />{t}</li>
            ))}
          </ul>
        </div>

        {/* Product visual */}
        <div className="relative mx-auto mt-16 max-w-6xl sm:mt-20">
          <div className="absolute -inset-x-6 -inset-y-6 -z-10 rounded-[2rem] bg-gradient-to-b from-brand-100/70 to-transparent blur-2xl dark:from-brand-500/10" aria-hidden />
          <BrowserFrame>
            <Shot name="candidates" alt="InterviewFilterer candidate ranking with a candidate profile open, showing score breakdown and skill gaps" eager />
          </BrowserFrame>

          <FloatingCard className="-left-10 top-24 w-64" delay="0s">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"><CheckCircle2 className="h-5 w-5" /></span>
              <div>
                <p className="text-[13px] font-semibold text-ink-900 dark:text-white">6 of 6 must-haves</p>
                <p className="text-xs text-ink-500">Python · PyTorch · SQL · Docker…</p>
              </div>
            </div>
          </FloatingCard>
          <FloatingCard className="-right-8 top-12 w-56" delay="1.2s">
            <p className="text-xs font-medium text-ink-500">Top match</p>
            <div className="mt-1 flex items-end justify-between">
              <p className="text-sm font-semibold text-ink-900 dark:text-white">Senior ML Engineer</p>
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-sm font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300">92%</span>
            </div>
            <div className="mt-2.5 h-1.5 rounded-full bg-ink-100 dark:bg-ink-800"><div className="h-full w-[92%] rounded-full bg-emerald-500" /></div>
          </FloatingCard>
          <FloatingCard className="-right-12 bottom-16 w-64" delay="2.1s">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"><Activity className="h-5 w-5" /></span>
              <div>
                <p className="text-[13px] font-semibold text-ink-900 dark:text-white">Drift check passed</p>
                <p className="text-xs text-ink-500">Batch within the expected range</p>
              </div>
            </div>
          </FloatingCard>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- sections */

function Stats() {
  const stats = [
    ["100", "resumes per batch"],
    ["< 50 ms", "to score each resume"],
    ["0", "resumes stored on the server"],
    ["3", "export formats: CSV, Excel, JSON"],
  ];
  return (
    <section aria-label="At a glance" className="border-y border-ink-200/70 bg-white/60 dark:border-ink-800 dark:bg-ink-900/40">
      <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-y-8 px-5 py-10 sm:px-8 lg:grid-cols-4">
        {stats.map(([value, label]) => (
          <div key={label} className="text-center">
            <dt className="sr-only">{label}</dt>
            <dd className="text-3xl font-semibold tracking-tight text-ink-900 dark:text-white sm:text-4xl">{value}</dd>
            <dd className="mt-1 text-sm text-ink-500 dark:text-ink-400">{label}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const FEATURES = [
  { icon: Upload, title: "Bulk upload that tells you what happened", text: "Drag in up to 100 PDF, DOCX or TXT files. Duplicates and unreadable scans are flagged with a reason, never silently dropped." },
  { icon: Gauge, title: "Scores you can explain", text: "Every match score is broken into document similarity, keyword coverage and skill requirements, so you can defend each decision." },
  { icon: FileSearch, title: "Skill gaps at a glance", text: "Set must-have and nice-to-have skills and see who covers them, with every match highlighted in the original resume." },
  { icon: EyeOff, title: "Blind review mode", text: "Hide names, emails and phone numbers with one click to keep the first pass about skills and experience." },
  { icon: Mail, title: "Shortlist and follow up", text: "Mark candidates Proceed, Hold or Reject, keep notes, and open ready-to-send interview or rejection emails." },
  { icon: Activity, title: "Model monitoring built in", text: "Track score trends across batches, compare two scoring models side by side and get alerted when results drift." },
];

function Features() {
  return (
    <section id="features" className="scroll-mt-20 py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold text-brand-600 dark:text-brand-400">Everything for the first pass</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink-900 dark:text-white sm:text-4xl">From a pile of resumes to a confident shortlist</h2>
          <p className="mt-4 text-lg text-ink-600 dark:text-ink-300">Built for recruiters and hiring managers who need to move fast without cutting corners.</p>
        </div>
        <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="group relative overflow-hidden rounded-2xl border border-ink-200/80 bg-white p-6 shadow-card transition duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-pop dark:border-ink-800 dark:bg-ink-900 dark:hover:border-brand-500/40">
              <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand-100/0 blur-2xl transition duration-500 group-hover:bg-brand-100/80 dark:group-hover:bg-brand-500/15" aria-hidden />
              <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 transition group-hover:bg-brand-600 group-hover:text-white dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-500/20">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <h3 className="relative mt-5 text-[17px] font-semibold text-ink-900 dark:text-white">{title}</h3>
              <p className="relative mt-2 text-[15px] leading-relaxed text-ink-600 dark:text-ink-400">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const SHOWCASE = [
  {
    eyebrow: "Step 1 · Define the role",
    title: "Describe the job once. Start from a template if you like.",
    text: "Paste a job description and InterviewFilterer suggests the skills it mentions. Mark which ones are must-haves and pick a scoring model.",
    points: ["Five ready-made role templates", "Skill suggestions from your description", "Two scoring models to compare"],
    image: "screen",
    alt: "Screening page with a job description, must-have skills and an upload queue",
    icon: Sparkles,
  },
  {
    eyebrow: "Step 2 · Review the ranking",
    title: "A ranked shortlist with the evidence one click away.",
    text: "Open any candidate to see how their score was built, which skills they cover, and their resume with every match highlighted.",
    points: ["Search, filter and sort by what matters", "Bulk Proceed / Hold / Reject decisions", "Notes and email drafts per candidate"],
    image: "dashboard",
    alt: "Overview dashboard with score distribution, common skill gaps and top candidates",
    icon: Users,
  },
  {
    eyebrow: "Step 3 · Keep scoring honest",
    title: "See when results drift, before they mislead you.",
    text: "Every batch is logged with its average score against a baseline. Compare the two models and recalibrate when your hiring pool changes.",
    points: ["Score trend with an expected-range band", "Side-by-side model comparison", "Exports to CSV, Excel and JSON"],
    image: "monitoring",
    alt: "Model monitoring page with score trend chart, model comparison and run history",
    icon: BarChart3,
  },
];

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 border-t border-ink-200/70 bg-gradient-to-b from-white to-ink-50 py-24 dark:border-ink-800 dark:from-ink-900/40 dark:to-ink-950 sm:py-32">
      <div className="mx-auto max-w-7xl space-y-24 px-5 sm:space-y-32 sm:px-8">
        {SHOWCASE.map((item, i) => (
          <div key={item.title} className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div className={cx(i % 2 === 1 && "lg:order-2")}>
              <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-[13px] font-semibold text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">
                <item.icon className="h-3.5 w-3.5" aria-hidden />{item.eyebrow}
              </span>
              <h3 className="mt-5 text-3xl font-semibold tracking-tight text-ink-900 dark:text-white">{item.title}</h3>
              <p className="mt-4 text-lg leading-relaxed text-ink-600 dark:text-ink-300">{item.text}</p>
              <ul className="mt-7 space-y-3">
                {item.points.map((p) => (
                  <li key={p} className="flex items-center gap-3 text-[15px] text-ink-700 dark:text-ink-200">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"><Check className="h-3.5 w-3.5" aria-hidden /></span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className={cx("relative", i % 2 === 1 && "lg:order-1")}>
              <div className={cx("absolute -inset-4 -z-10 rounded-[2rem] blur-2xl", i === 0 ? "bg-brand-200/50 dark:bg-brand-600/15" : i === 1 ? "bg-sky-200/50 dark:bg-sky-600/10" : "bg-violet-200/40 dark:bg-violet-600/10")} aria-hidden />
              <BrowserFrame className="transition duration-500 hover:-translate-y-1">
                <Shot name={item.image} alt={item.alt} />
              </BrowserFrame>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Privacy() {
  const points = [
    { icon: ShieldCheck, title: "Processed in memory", text: "Resumes are read to score them and discarded. They're never written to disk or a database." },
    { icon: Lock, title: "Your shortlist stays with you", text: "Candidates, notes and decisions are saved in your browser, not on a shared server." },
    { icon: Layers, title: "Metrics only", text: "Run history keeps aggregate scores with anonymous references. No names, contact details or text." },
  ];
  return (
    <section id="privacy" className="relative scroll-mt-20 overflow-hidden bg-ink-950 py-24 text-white sm:py-32">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute left-1/4 top-0 h-96 w-96 rounded-full bg-brand-600/30 blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 h-80 w-80 rounded-full bg-sky-500/15 blur-[120px]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:48px_48px]" />
      </div>
      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15"><ShieldCheck className="h-7 w-7 text-brand-300" aria-hidden /></span>
          <h2 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">Candidate data deserves care</h2>
          <p className="mt-4 text-lg text-ink-300">Privacy isn't a setting here. It's how the product is built.</p>
        </div>
        <div className="mt-16 grid gap-5 md:grid-cols-3">
          {points.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur transition hover:border-white/20 hover:bg-white/[0.07]">
              <Icon className="h-6 w-6 text-brand-300" aria-hidden />
              <h3 className="mt-4 text-[17px] font-semibold">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-300">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const FAQS = [
  ["Which file types are supported?", "PDF, DOCX and plain-text resumes, up to 4 MB each and 100 per batch. Scanned image-only PDFs have no readable text, so they're flagged rather than scored."],
  ["How is the match score calculated?", "Each score combines how closely the resume's wording matches the job description, how many of its key terms appear, and how many of your must-have and nice-to-have skills are present. The breakdown is shown for every candidate."],
  ["Is my candidates' data stored?", "No resume is stored on the server. Your shortlist, notes and decisions are kept in your own browser, and you can back them up or clear them at any time from Settings."],
  ["Can I use Claude for better extraction?", "Yes. Add an Anthropic API key in Settings (kept only for your browser session) and names, education and experience are extracted with Claude instead of the built-in rules."],
  ["Can I send candidates to our ATS?", "Yes. When an ATS webhook is configured on the server, you can send any reviewed candidate, with your decision and notes, straight from their profile."],
];

function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <section id="faq" className="scroll-mt-20 py-24 sm:py-32">
      <div className="mx-auto max-w-3xl px-5 sm:px-8">
        <h2 className="text-center text-3xl font-semibold tracking-tight text-ink-900 dark:text-white sm:text-4xl">Questions, answered</h2>
        <div className="mt-12 divide-y divide-ink-200 rounded-2xl border border-ink-200 bg-white dark:divide-ink-800 dark:border-ink-800 dark:bg-ink-900">
          {FAQS.map(([q, a], i) => {
            const isOpen = open === i;
            return (
              <div key={q}>
                <h3>
                  <button type="button" onClick={() => setOpen(isOpen ? -1 : i)} aria-expanded={isOpen} aria-controls={`faq-${i}`} className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-[16px] font-semibold text-ink-900 transition-colors hover:text-brand-700 dark:text-white dark:hover:text-brand-300">
                    {q}
                    <ChevronDown className={cx("h-5 w-5 shrink-0 text-ink-400 transition-transform duration-200", isOpen && "rotate-180")} aria-hidden />
                  </button>
                </h3>
                <div id={`faq-${i}`} role="region" hidden={!isOpen} className="px-6 pb-5 text-[15px] leading-relaxed text-ink-600 dark:text-ink-300">{a}</div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function FinalCta({ session }) {
  return (
    <section className="px-5 pb-24 sm:px-8 sm:pb-32">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 px-6 py-16 text-center shadow-2xl shadow-brand-900/20 sm:px-16 sm:py-20">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/15 blur-3xl" />
          <div className="absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-sky-300/20 blur-3xl" />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        </div>
        <h2 className="relative mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-white sm:text-5xl">Your next great hire is already in the pile.</h2>
        <p className="relative mx-auto mt-5 max-w-xl text-lg text-brand-100">Screen your first batch in a couple of minutes. No setup, no credit card.</p>
        <div className="relative mt-9 flex justify-center">
          <a href={session.authenticated || !session.authEnabled ? "/app" : "/login"} className="group inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-[15px] font-semibold text-brand-700 shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl">
            {session.authenticated ? "Open your workspace" : "Start screening now"}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </a>
        </div>
      </div>
    </section>
  );
}

function Footer({ session }) {
  return (
    <footer className="border-t border-ink-200/70 dark:border-ink-800">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-5 py-10 sm:flex-row sm:px-8">
        <div className="flex items-center gap-2.5">
          <img src="/static/favicon.svg" alt="" width="28" height="28" className="h-7 w-7" />
          <span className="text-sm font-semibold text-ink-900 dark:text-white">InterviewFilterer</span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-ink-500 dark:text-ink-400">
          <a href="#features" className="hover:text-ink-900 dark:hover:text-white">Features</a>
          <a href="#privacy" className="hover:text-ink-900 dark:hover:text-white">Privacy</a>
          <a href={session.authEnabled && !session.authenticated ? "/login" : "/app"} className="hover:text-ink-900 dark:hover:text-white">{session.authEnabled && !session.authenticated ? "Sign in" : "Open app"}</a>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-ink-900 dark:hover:text-white"><Github className="h-4 w-4" aria-hidden />GitHub</a>
        </nav>
        <p className="text-sm text-ink-400">© {new Date().getFullYear()} InterviewFilterer</p>
      </div>
    </footer>
  );
}

export default function Landing() {
  const session = useSession();
  useEffect(() => {
    document.title = "InterviewFilterer · Find your best candidates in minutes";
  }, []);
  return (
    <div className="min-h-screen bg-ink-50 dark:bg-ink-950">
      <Nav session={session} />
      <main>
        <Hero session={session} />
        <Stats />
        <Features />
        <HowItWorks />
        <Privacy />
        <Faq />
        <FinalCta session={session} />
      </main>
      <Footer session={session} />
    </div>
  );
}

export { BrowserFrame, GoogleMark, Shot, useSession };
