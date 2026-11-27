import { useState } from "react";
import { Activity, ExternalLink, Eye, EyeOff, LayoutDashboard, LogOut, Monitor, Moon, Settings, ShieldCheck, Sun, Upload, Users } from "lucide-react";
import { useApp } from "../state.jsx";
import { Button, Menu, cx } from "./ui.jsx";

export const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/screen", label: "Screen resumes", short: "Screen", icon: Upload },
  { to: "/candidates", label: "Candidates", icon: Users },
  { to: "/monitoring", label: "Model monitoring", short: "Monitoring", icon: Activity },
  { to: "/settings", label: "Settings", icon: Settings },
];

function Logo() {
  return (
    <a href="#/" className="flex items-center gap-2.5 rounded-lg" aria-label="InterviewFilterer home">
      <img src="/static/icons/mark.svg" alt="" width="28" height="28" className="h-7 w-7 rounded-md dark:ring-1 dark:ring-ink-600" />
      <span className="font-display text-[18px] font-semibold tracking-tight text-ink-900 dark:text-white">InterviewFilterer</span>
    </a>
  );
}

function ThemeMenu() {
  const { theme, setTheme } = useApp();
  const ActiveIcon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <Menu
      label="Colour theme"
      width="w-40"
      trigger={({ toggle, ...aria }) => (
        <Button variant="ghost" size="icon" onClick={toggle} aria-label="Change colour theme" title="Colour theme" {...aria}>
          <ActiveIcon className="h-[18px] w-[18px]" />
        </Button>
      )}
      items={[
        { label: "Light", icon: Sun, onClick: () => setTheme("light"), checked: theme === "light" },
        { label: "Dark", icon: Moon, onClick: () => setTheme("dark"), checked: theme === "dark" },
        { label: "System", icon: Monitor, onClick: () => setTheme("system"), checked: theme === "system" },
      ]}
    />
  );
}

function UserMenu() {
  const { me, signOut } = useApp();
  if (!me?.authenticated) return null;
  const { name, email, picture } = me.user;
  const initials = name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
  return (
    <Menu
      label="Account"
      width="w-64"
      trigger={({ toggle, ...aria }) => (
        <button type="button" onClick={toggle} {...aria} className="ml-1 flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-brand-100 text-xs font-semibold text-brand-700 ring-2 ring-white transition hover:ring-brand-200 dark:bg-brand-500/20 dark:text-brand-200 dark:ring-ink-900" aria-label={`Account: ${name}`}>
          {picture ? <img src={picture} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.display = "none")} /> : initials}
        </button>
      )}
      items={[
        { label: name, description: email, onClick: () => {} },
        { divider: true },
        { label: "Home page", icon: ExternalLink, onClick: () => window.location.assign("/") },
        { label: "Sign out", icon: LogOut, onClick: signOut },
      ]}
    />
  );
}

function AnonymizeToggle() {
  const { anonymized, setAnonymized, toast } = useApp();
  return (
    <button
      type="button"
      onClick={() => {
        setAnonymized(!anonymized);
        toast(anonymized ? "Candidate names and contact details are visible." : "Names and contact details are hidden to reduce bias.", "info");
      }}
      aria-pressed={anonymized}
      className={cx(
        "inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium transition-colors",
        anonymized
          ? "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300"
          : "border-ink-200 bg-white text-ink-600 hover:bg-ink-50 dark:border-ink-700 dark:bg-ink-900 dark:text-ink-300 dark:hover:bg-ink-800"
      )}
      title="Hide names, emails and phone numbers while reviewing"
    >
      {anonymized ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
      <span className="hidden sm:inline">{anonymized ? "Blind review on" : "Blind review"}</span>
    </button>
  );
}

function PrivacyNotice() {
  const [seen, setSeen] = useState(() => localStorage.getItem("if:privacy-ack") === "1");
  const { setAnonymized } = useApp();
  if (seen) return null;
  const close = (anon) => {
    if (anon) setAnonymized(true);
    localStorage.setItem("if:privacy-ack", "1");
    setSeen(true);
  };
  return (
    <div className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-2xl animate-fade-in rounded-2xl border border-ink-200 bg-white p-4 shadow-pop dark:border-ink-700 dark:bg-ink-900 lg:bottom-5" role="region" aria-label="Privacy notice">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <ShieldCheck className="hidden h-7 w-7 shrink-0 text-ink-700 dark:text-ink-300 sm:block" aria-hidden />
        <p className="flex-1 text-[13px] leading-relaxed text-ink-600 dark:text-ink-300">
          <b className="text-ink-900 dark:text-white">Your candidates' data stays with you.</b> Resumes are read in memory to score them and are never stored on the server.
          Results, notes and decisions are saved only in this browser.
        </p>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" onClick={() => close(true)}>Use blind review</Button>
          <Button size="sm" variant="primary" onClick={() => close(false)}>Got it</Button>
        </div>
      </div>
    </div>
  );
}

export function Layout({ title, subtitle, actions, children }) {
  const { route, workspace } = useApp();
  const count = workspace.candidates.length;
  const isActive = (to) => (to === "/" ? route === "/" : route.startsWith(to));

  return (
    <div className="min-h-screen lg:pl-60">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:shadow-pop">Skip to content</a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-ink-200 bg-white px-3 py-4 dark:border-ink-800 dark:bg-ink-900 lg:flex">
        <div className="px-2 pb-6"><Logo /></div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5">
          {NAV.map(({ to, label, icon: IconCmp }) => {
            const active = isActive(to);
            return (
              <a
                key={to}
                href={`#${to}`}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                  active ? "bg-ink-100 text-ink-900 shadow-[inset_2px_0_0_#1a1816] dark:bg-ink-800 dark:text-white dark:shadow-[inset_2px_0_0_#ffd43b]" : "text-ink-600 hover:bg-ink-100 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-ink-800 dark:hover:text-white"
                )}
              >
                <IconCmp className={cx("h-[18px] w-[18px]", active ? "text-ink-900 dark:text-white" : "text-ink-400 group-hover:text-ink-600 dark:group-hover:text-ink-200")} aria-hidden />
                {label}
                {to === "/candidates" && count > 0 && (
                  <span className="tabular ml-auto rounded-md bg-ink-100 px-1.5 text-[11px] font-semibold text-ink-600 dark:bg-ink-800 dark:text-ink-300">{count}</span>
                )}
              </a>
            );
          })}
        </nav>
        <div className="border-t border-ink-200 px-2 pt-4 text-xs text-ink-500 dark:border-ink-800 dark:text-ink-400">
          <p className="font-display text-[14px] italic text-ink-700 dark:text-ink-200">We read resumes. We don't keep them.</p>
          <p className="mt-1 leading-relaxed">Your workspace lives in this browser.</p>
        </div>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-20 border-b border-ink-200/80 bg-white/85 backdrop-blur-md dark:border-ink-800 dark:bg-ink-950/80">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <div className="lg:hidden"><Logo /></div>
          <div className="hidden min-w-0 lg:block">
            <h1 className="truncate font-display text-[22px] font-medium tracking-tight text-ink-900 dark:text-white">{title}</h1>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <AnonymizeToggle />
            <ThemeMenu />
            <UserMenu />
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-[26px] font-medium tracking-tight text-ink-900 dark:text-white lg:hidden">{title}</h1>
            {subtitle && <p className="mt-0.5 text-sm text-ink-500 dark:text-ink-400">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {children}
      </main>

      {/* Mobile bottom navigation */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-ink-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-ink-800 dark:bg-ink-900/95 lg:hidden">
        {NAV.map(({ to, label, short, icon: IconCmp }) => {
          const active = isActive(to);
          return (
            <a key={to} href={`#${to}`} aria-current={active ? "page" : undefined} className={cx("relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium", active ? "text-ink-900 dark:text-white" : "text-ink-500 dark:text-ink-400")}>
              <IconCmp className="h-5 w-5" aria-hidden />
              {short || label}
              {to === "/candidates" && count > 0 && (
                <span className="tabular absolute right-[22%] top-1.5 rounded-full bg-ink-900 px-1.5 text-[10px] font-semibold leading-4 text-white">{count}</span>
              )}
            </a>
          );
        })}
      </nav>

      <PrivacyNotice />
    </div>
  );
}
