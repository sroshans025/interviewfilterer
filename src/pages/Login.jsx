import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Info, Loader2 } from "lucide-react";
import { GoogleMark, useSession, Wordmark } from "./Landing.jsx";
import { MarkedResume } from "../components/MarkedResume.jsx";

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
  const errorKey = params.get("error");
  const error = errorKey !== "not_configured" ? ERRORS[errorKey] : null;
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    document.title = "Sign in · InterviewFilterer";
  }, []);
  useEffect(() => {
    if (session.authenticated) window.location.replace(next);
  }, [session.authenticated, next]);

  return (
    <div className="grid min-h-screen bg-ink-50 dark:bg-ink-950 lg:grid-cols-[1fr_1.1fr]">
      {/* Form */}
      <main className="flex flex-col px-6 py-7 sm:px-12">
        <div className="flex items-center justify-between">
          <Wordmark />
          <a href="/" className="inline-flex items-center gap-1.5 text-[14px] text-ink-500 underline-offset-4 hover:text-ink-900 hover:underline dark:text-ink-400 dark:hover:text-white">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Home
          </a>
        </div>

        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-16">
          <p className="eyebrow">Sign in</p>
          <h1 className="mt-4 font-display text-[2.6rem] font-medium leading-[1.05] tracking-[-0.02em] text-ink-900 dark:text-white">
            Back to the <span className="marker italic">shortlist.</span>
          </h1>
          <p className="mt-4 text-[16px] leading-relaxed text-ink-600 dark:text-ink-300">Use your Google account to open your screening workspace.</p>

          {error && (
            <div role="alert" className="mt-7 flex items-start gap-3 border-l-2 border-pen bg-white px-4 py-3 text-[14px] text-ink-800 dark:bg-ink-900 dark:text-ink-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-pen" aria-hidden />
              {error}
            </div>
          )}

          <div className="mt-8">
            {session.loading ? (
              <div className="skeleton h-12 w-full" />
            ) : session.authEnabled ? (
              <a
                href={`/auth/google?next=${encodeURIComponent(next)}`}
                onClick={() => setRedirecting(true)}
                aria-busy={redirecting}
                className="flex h-12 w-full items-center justify-center gap-3 rounded-md border border-ink-300 bg-white text-[15px] font-medium text-ink-900 transition-colors hover:border-ink-900 dark:border-ink-600 dark:bg-ink-900 dark:text-white dark:hover:border-ink-300"
              >
                {redirecting ? <Loader2 className="h-5 w-5 animate-spin text-ink-500" aria-hidden /> : <GoogleMark className="h-5 w-5" />}
                {redirecting ? "Redirecting to Google…" : "Continue with Google"}
              </a>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-3 border-l-2 border-marker-strong bg-white px-4 py-3 text-[14px] text-ink-700 dark:bg-ink-900 dark:text-ink-200">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-500" aria-hidden />
                  <span>Google sign-in isn't set up on this server yet, so the workspace is open without an account.</span>
                </div>
                <button type="button" disabled className="flex h-12 w-full cursor-not-allowed items-center justify-center gap-3 rounded-md border border-ink-200 bg-ink-100 text-[15px] font-medium text-ink-400 dark:border-ink-800 dark:bg-ink-900 dark:text-ink-500">
                  <GoogleMark className="h-5 w-5 opacity-40" />
                  Continue with Google
                </button>
                <a href="/app" className="group flex h-12 w-full items-center justify-center gap-2 rounded-md bg-ink-900 text-[15px] font-medium text-ink-50 transition-colors hover:bg-brand-700 dark:bg-ink-50 dark:text-ink-900 dark:hover:bg-marker">
                  Continue to the workspace <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </a>
              </div>
            )}
          </div>

          <p className="mt-8 border-t border-ink-200 pt-5 text-[13px] leading-relaxed text-ink-500 dark:border-ink-800 dark:text-ink-400">
            We only receive your Google name, email address and photo. We never see your password, and resumes you screen are never stored on our
            servers.
          </p>
        </div>

        <p className="font-mono text-[11px] text-ink-400">© {new Date().getFullYear()} InterviewFilterer</p>
      </main>

      {/* Visual */}
      <aside className="relative hidden items-center justify-center overflow-hidden border-l border-ink-200 bg-ink-100 px-10 dark:border-ink-800 dark:bg-ink-900 lg:flex" aria-hidden>
        <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_31px,rgba(26,24,22,0.06)_31px,rgba(26,24,22,0.06)_32px)] dark:bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_31px,rgba(255,255,255,0.04)_31px,rgba(255,255,255,0.04)_32px)]" />
        <div className="relative w-full max-w-[520px]">
          <MarkedResume />
          <p className="mt-6 text-center font-mono text-[12px] text-ink-500 dark:text-ink-400">Every match highlighted. Every score explained.</p>
        </div>
      </aside>
    </div>
  );
}
