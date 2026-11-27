import { useMemo } from "react";
import {
  ArrowRight, BarChart3, CheckCircle2, ClipboardList, Download, EyeOff, FileSearch, Layers, ListChecks, MessageSquare, Trash2, Upload, Users, Send,
} from "lucide-react";
import { useApp } from "../state.jsx";
import { decisionTone, displayName, timeAgo } from "../lib/format.js";
import { Layout } from "../components/Layout.jsx";
import { DistributionBar, ScoreHistogram } from "../components/charts.jsx";
import { HeroIllustration } from "../components/Illustrations.jsx";
import { Badge, Button, EmptyState, ScorePill, SectionHeader, Skeleton, StatCard } from "../components/ui.jsx";

const ACTIVITY_ICON = { screen: Upload, decision: ListChecks, export: Download, remove: Trash2, clear: Trash2, ats: Send, import: Layers };

function Hero() {
  const { navigate } = useApp();
  const steps = [
    { icon: ClipboardList, title: "Describe the role", text: "Paste a job description or start from a template, then set must-have and nice-to-have skills." },
    { icon: Upload, title: "Upload resumes", text: "Drop up to 100 PDF, DOCX or TXT files. Duplicates and unreadable files are flagged, not silently dropped." },
    { icon: FileSearch, title: "Review the ranking", text: "See transparent scores, skill gaps and highlighted resumes. Decide, take notes and export." },
  ];
  return (
    <div className="space-y-6">
      <section className="card overflow-hidden">
        <div className="grid items-center gap-6 p-6 sm:p-10 lg:grid-cols-2">
          <div>
            <Badge tone="brand">Resume screening workspace</Badge>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900 dark:text-white sm:text-4xl">
              Shortlist the right candidates in minutes, not days.
            </h2>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-ink-600 dark:text-ink-300">
              InterviewFilterer scores every resume against your job description, shows exactly which skills match or are missing,
              and keeps a private shortlist with notes, decisions and ready-to-send emails.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button variant="primary" size="lg" icon={Upload} onClick={() => navigate("/screen")}>Start screening</Button>
              <Button size="lg" onClick={() => navigate("/monitoring")}>See model monitoring</Button>
            </div>
            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ink-500 dark:text-ink-400">
              {["No sign-up needed", "Resumes never stored on the server", "Blind-review mode"].map((t) => (
                <li key={t} className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden />{t}</li>
              ))}
            </ul>
          </div>
          <HeroIllustration className="mx-auto w-full max-w-md" />
        </div>
      </section>
      <section className="grid gap-4 md:grid-cols-3">
        {steps.map((s, i) => (
          <div key={s.title} className="card p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400"><s.icon className="h-5 w-5" aria-hidden /></span>
              <span className="eyebrow">Step {i + 1}</span>
            </div>
            <h3 className="mt-3 font-semibold text-ink-900 dark:text-white">{s.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-500 dark:text-ink-400">{s.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}

export default function Overview() {
  const { workspace, hydrated, anonymized, navigate } = useApp();
  const candidates = workspace.candidates;

  const stats = useMemo(() => {
    const n = candidates.length;
    const counts = { strong: 0, moderate: 0, weak: 0 };
    const decisions = { Proceed: 0, Hold: 0, Reject: 0 };
    candidates.forEach((c) => {
      counts[c.classification === "Strong Match" ? "strong" : c.classification === "Moderate" ? "moderate" : "weak"] += 1;
      decisions[c.decision] = (decisions[c.decision] || 0) + 1;
    });
    const avg = n ? Math.round((candidates.reduce((s, c) => s + c.score, 0) / n) * 10) / 10 : 0;
    const missing = new Map();
    candidates.forEach((c) => c.gap_analysis.must_have_missing.forEach((s) => missing.set(s, (missing.get(s) || 0) + 1)));
    const gaps = [...missing.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { n, counts, decisions, avg, gaps, reviewed: candidates.filter((c) => c.notes).length };
  }, [candidates]);

  const top = useMemo(() => [...candidates].sort((a, b) => b.score - a.score).slice(0, 5), [candidates]);

  if (!hydrated) {
    return (
      <Layout title="Overview">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
      </Layout>
    );
  }

  if (!candidates.length) {
    return (
      <Layout title="Overview">
        <Hero />
      </Layout>
    );
  }

  return (
    <Layout
      title="Overview"
      subtitle="Your current screening at a glance."
      actions={<Button variant="primary" icon={Upload} onClick={() => navigate("/screen")}>Screen more resumes</Button>}
    >
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard icon={Users} tone="brand" label="Candidates" value={stats.n} sub={`${stats.reviewed} with notes`} />
          <StatCard icon={BarChart3} label="Average match" value={`${stats.avg}%`} sub="across the workspace" />
          <StatCard icon={CheckCircle2} tone="good" label="Strong matches" value={stats.counts.strong} sub="score 80 or above" />
          <StatCard icon={ListChecks} tone="neutral" label="Shortlisted" value={stats.decisions.Proceed} sub={`${stats.decisions.Hold} on hold · ${stats.decisions.Reject} rejected`} />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <section className="card p-5 lg:col-span-2">
            <SectionHeader title="Score distribution" description="Candidates per 10-point score band, shaded by match strength." />
            <div className="mt-5"><ScoreHistogram scores={candidates.map((c) => c.score)} /></div>
            <div className="mt-5 border-t border-ink-100 pt-5 dark:border-ink-800"><DistributionBar counts={stats.counts} /></div>
          </section>

          <section className="card p-5">
            <SectionHeader title="Most common gaps" description="Must-have skills missing most often." />
            {stats.gaps.length ? (
              <ul className="mt-4 space-y-3">
                {stats.gaps.map(([skill, count]) => (
                  <li key={skill}>
                    <div className="mb-1 flex justify-between text-[13px]">
                      <span className="font-medium text-ink-800 dark:text-ink-100">{skill}</span>
                      <span className="tabular text-ink-500">{count} of {stats.n}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-ink-100 dark:bg-ink-800">
                      <div className="h-full rounded-full bg-ink-400 dark:bg-ink-500" style={{ width: `${(count / stats.n) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-ink-500 dark:text-ink-400">Every candidate covers all must-have skills, or none were set.</p>
            )}
          </section>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <section className="card lg:col-span-2">
            <div className="p-5 pb-2">
              <SectionHeader title="Top candidates" actions={<Button size="sm" variant="ghost" onClick={() => navigate("/candidates")}>View all <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Button>} />
            </div>
            <ul className="divide-y divide-ink-100 dark:divide-ink-800">
              {top.map((c, i) => (
                <li key={c.id}>
                  <a href="#/candidates" className="flex items-center gap-3 px-5 py-3 hover:bg-ink-50 dark:hover:bg-ink-800/50">
                    <span className="tabular w-6 text-[13px] font-medium text-ink-400">#{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink-900 dark:text-white">{displayName(c, anonymized)}</p>
                      <p className="truncate text-xs text-ink-500">{c.gap_analysis.must_have_matched.length}/{c.gap_analysis.must_have_matched.length + c.gap_analysis.must_have_missing.length} must-haves · {c.skills.slice(0, 3).join(", ")}</p>
                    </div>
                    <Badge tone={decisionTone(c.decision)} dot>{c.decision}</Badge>
                    <ScorePill score={c.score} classification={c.classification} />
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5">
            <SectionHeader title="Recent activity" />
            {workspace.activity.length ? (
              <ol className="mt-4 space-y-4">
                {workspace.activity.slice(0, 7).map((a) => {
                  const I = ACTIVITY_ICON[a.kind] || MessageSquare;
                  return (
                    <li key={a.id} className="flex gap-3">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-100 text-ink-500 dark:bg-ink-800 dark:text-ink-400"><I className="h-3.5 w-3.5" aria-hidden /></span>
                      <div className="min-w-0">
                        <p className="text-[13px] text-ink-700 dark:text-ink-200">{a.text}</p>
                        <p className="text-xs text-ink-400">{timeAgo(a.at)}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <EmptyState icon={EyeOff} title="No activity yet" className="py-6" />
            )}
          </section>
        </div>
      </div>
    </Layout>
  );
}
