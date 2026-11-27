import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Info, Loader2, ShieldCheck } from "lucide-react";
import { BrowserFrame, GoogleMark, Shot, useSession } from "./Landing.jsx";

const ERRORS = {
  cancelled: "Sign-in was cancelled. You can try again whenever you're ready.",
  expired: "Your sign-in attempt timed out. Please try again.",
  state: "We couldn't verify that sign-in request. Please try again.",
  google: "Google couldn't complete the sign-in. Please try again in a moment.",
  unverified: "Your Google account's email address isn't verified.",
  not_allowed: "This Google account doesn't have access to this workspace. Ask your administrator to add you.",
  not_configured: "Google sign-in isn't set up on this server yet.",
  session: "Your session has ended. Please sign in again.",
};

function safeNext(value) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/app";
}

export default function Login() {
  const session = useSession();
  const params = new URLSearchParams(window.location.search);
  const next = safeNext(params.get("next"));
  const error = ERRORS[params.get("error")];
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    document.title = "Sign in · InterviewFilterer";
  }, []);
  useEffect(() => {
    if (session.authenticated) window.location.replace(next);
  }, [session.authenticated, next]);

  return (
    <div className="flex min-h-screen bg-white dark:bg-ink-950">
      {/* Visual panel */}
      <aside className="relative hidden w-[52%] flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-700 via-brand-800 to-ink-950 p-12 text-white lg:flex xl:p-16">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -left-24 -top-24 h-[28rem] w-[28rem] rounded-full bg-brand-400/30 blur-[110px]" />
          <div className="absolute -bottom-40 right-0 h-[26rem] w-[26rem] rounded-full bg-sky-400/20 blur-[110px]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        </div>

        <a href="/" className="relative flex items-center gap-2.5" aria-label="InterviewFilterer home">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/95 shadow-lg">
            <img src="/static/favicon.svg" alt="" width="26" height="26" className="h-[26px] w-[26px]" />
          </span>
          <span className="text-base font-semibold tracking-tight">InterviewFilterer</span>
        </a>

        <div className="relative">
          <h1 className="max-w-md text-4xl font-semibold leading-tight tracking-tight xl:text-[2.75rem]">Welcome back to your shortlist.</h1>
          <ul className="mt-8 space-y-3.5 text-[15px] text-brand-100">
            {["Score a whole stack of resumes in one go", "See every skill match and gap, with evidence", "Your candidates' data stays in your browser"].map((t) => (
              <li key={t} className="flex items-center gap-3"><CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" aria-hidden />{t}</li>
            ))}
          </ul>
        </div>

        <div className="relative -mb-28 mr-[-6rem] rotate-[-2deg] xl:-mb-32">
          <BrowserFrame className="shadow-2xl shadow-black/40">
            <Shot name="dashboard" alt="InterviewFilterer overview dashboard" eager />
          </BrowserFrame>
        </div>
      </aside>

      {/* Sign-in */}
      <main className="relative flex flex-1 flex-col px-6 py-8 sm:px-10">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-50/80 to-transparent dark:from-brand-500/5 lg:hidden" aria-hidden />
        <a href="/" className="relative inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-ink-500 transition hover:bg-ink-100 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-ink-800 dark:hover:text-white">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to home
        </a>

        <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <img src="/static/favicon.svg" alt="" width="48" height="48" className="h-12 w-12 lg:hidden" />
          <h2 className="mt-6 text-3xl font-semibold tracking-tight text-ink-900 dark:text-white lg:mt-0">Sign in</h2>
          <p className="mt-2 text-[15px] text-ink-500 dark:text-ink-400">Use your Google account to open your screening workspace.</p>

          {error && params.get("error") !== "not_configured" && (
            <div role="alert" className="mt-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {error}
            </div>
          )}

          <div className="mt-8">
            {session.loading ? (
              <div className="skeleton h-12 w-full rounded-xl" />
            ) : session.authEnabled ? (
              <a
                href={`/auth/google?next=${encodeURIComponent(next)}`}
                onClick={() => setRedirecting(true)}
                aria-busy={redirecting}
                className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-ink-300 bg-white text-[15px] font-semibold text-ink-800 shadow-sm transition hover:-translate-y-0.5 hover:border-ink-400 hover:shadow-md active:translate-y-0 dark:border-ink-600 dark:bg-ink-900 dark:text-white dark:hover:border-ink-500"
              >
                {redirecting ? <Loader2 className="h-5 w-5 animate-spin text-ink-500" aria-hidden /> : <GoogleMark className="h-5 w-5" />}
                {redirecting ? "Redirecting to Google…" : "Continue with Google"}
              </a>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>Google sign-in isn't set up on this server yet, so the workspace is open without an account.</span>
                </div>
                <button type="button" disabled className="flex h-12 w-full cursor-not-allowed items-center justify-center gap-3 rounded-xl border border-ink-200 bg-ink-50 text-[15px] font-semibold text-ink-400 dark:border-ink-700 dark:bg-ink-900 dark:text-ink-500">
                  <GoogleMark className="h-5 w-5 opacity-50" />
                  Continue with Google
                </button>
                <a href="/app" className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-[15px] font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700">
                  Continue to the workspace <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </a>
              </div>
            )}
          </div>

          <div className="mt-8 flex items-start gap-3 rounded-xl bg-ink-50 p-4 text-[13px] leading-relaxed text-ink-500 dark:bg-ink-900 dark:text-ink-400">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden />
            <p>We only use your Google name, email address and profile photo to sign you in. We never see your password, and resumes you screen are never stored on our servers.</p>
          </div>
        </div>

        <p className="relative text-center text-xs text-ink-400">© {new Date().getFullYear()} InterviewFilterer</p>
      </main>
    </div>
  );
}
