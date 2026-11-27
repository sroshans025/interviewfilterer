import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Briefcase, Check, ChevronLeft, ChevronRight, Copy, GraduationCap, Mail, MapPin, Phone, Search, Send, X,
} from "lucide-react";
import { useApp } from "../state.jsx";
import { api } from "../lib/api.js";
import { DECISIONS, decisionTone, displayName, formatYears, initials, termRegex } from "../lib/format.js";
import { Badge, Button, Callout, Meter, ScorePill, Segmented, Tabs, cx } from "../components/ui.jsx";

function HighlightedText({ text, mustHave, niceToHave, query }) {
  const parts = useMemo(() => {
    const terms = [...mustHave, ...niceToHave];
    const q = query.trim();
    const all = q.length >= 2 ? [...terms, q] : terms;
    const re = termRegex(all);
    if (!re) return [text];
    const mustSet = new Set(mustHave.map((s) => s.toLowerCase()));
    const out = [];
    let last = 0;
    for (const m of text.matchAll(re)) {
      if (m.index > last) out.push(text.slice(last, m.index));
      const word = m[0];
      const key = word.toLowerCase().replace(/[\s-]+/g, " ");
      const kind = q && key === q.toLowerCase() ? "query" : mustSet.has(key) ? "must" : "nice";
      out.push(
        <mark
          key={m.index}
          className={cx(
            "rounded px-0.5",
            kind === "must" && "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
            kind === "nice" && "bg-brand-100 text-brand-900 dark:bg-brand-500/20 dark:text-brand-100",
            kind === "query" && "bg-amber-200 text-amber-950 dark:bg-amber-400/30 dark:text-amber-100"
          )}
        >
          {word}
        </mark>
      );
      last = m.index + word.length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }, [text, mustHave, niceToHave, query]);
  return <div className="whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed text-ink-700 dark:text-ink-200">{parts}</div>;
}

function emailTemplate(c, decision, { anonymized, companyName, senderName, jobTitle }) {
  const name = anonymized ? "[Candidate name]" : (c.name || "there").split(" ")[0];
  const role = jobTitle || "the role";
  const company = companyName || "our team";
  const sign = `Best regards,\n${senderName || "The Recruiting Team"}${companyName ? `\n${companyName}` : ""}`;
  const strengths = c.gap_analysis.must_have_matched.slice(0, 3).join(", ") || c.skills.slice(0, 3).join(", ");
  if (decision === "Proceed") {
    return {
      subject: `Interview invitation: ${role}`,
      body: `Hi ${name},\n\nThank you for applying for ${role} at ${company}. We enjoyed reading about your background${strengths ? `, particularly your experience with ${strengths}` : ""}.\n\nWe'd like to invite you to a 30-minute conversation with the hiring team. Could you share a few times that work for you over the next week?\n\n${sign}`,
    };
  }
  if (decision === "Hold") {
    return {
      subject: `Your application for ${role}`,
      body: `Hi ${name},\n\nThank you for applying for ${role} at ${company}. We're still reviewing applications and wanted to let you know your profile is under consideration.\n\nWe'll be in touch as soon as we have an update, and we may reach out about other roles that fit your experience.\n\n${sign}`,
    };
  }
  return {
    subject: `Update on your application for ${role}`,
    body: `Hi ${name},\n\nThank you for your interest in ${role} at ${company} and for the time you put into your application.\n\nAfter careful review we've decided to move forward with candidates whose experience more closely matches the requirements for this position. We appreciate your interest and wish you every success in your search.\n\n${sign}`,
  };
}

export default function CandidateDrawer({ candidate, onClose, onPrev, onNext, position }) {
  const { dispatch, anonymized, settings, config, toast, workspace } = useApp();
  const [tab, setTab] = useState("overview");
  const [notes, setNotes] = useState(candidate.notes || "");
  const [saved, setSaved] = useState(true);
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState(null);
  const [pushing, setPushing] = useState(false);
  const timer = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    setNotes(candidate.notes || "");
    setSaved(true);
    setEmail(null);
    setQuery("");
  }, [candidate.id]);

  useEffect(() => {
    const onKey = (e) => {
      if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) {
        if (e.key === "Escape") document.activeElement.blur();
        return;
      }
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" || e.key === "j") onNext?.();
      if (e.key === "ArrowLeft" || e.key === "k") onPrev?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, onNext, onPrev]);

  useEffect(() => panelRef.current?.focus(), []);

  const name = displayName(candidate, anonymized);
  const tpl = emailTemplate(candidate, candidate.decision, { anonymized, ...settings, jobTitle: candidate.jobTitle });
  const draft = email ?? `Subject: ${tpl.subject}\n\n${tpl.body}`;

  const setDecision = (decision) => {
    if (decision === candidate.decision) return;
    dispatch({
      type: "updateCandidate",
      id: candidate.id,
      patch: { decision },
      activity: { kind: "decision", text: `Marked ${displayName(candidate, true)} as ${decision}`, candidateId: candidate.id },
    });
    setEmail(null);
    toast(`Decision set to ${decision}.`, "success");
  };

  const onNotes = (value) => {
    setNotes(value);
    setSaved(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      dispatch({ type: "updateCandidate", id: candidate.id, patch: { notes: value } });
      setSaved(true);
    }, 500);
  };

  const pushAts = async () => {
    setPushing(true);
    try {
      const res = await api.pushToAts({
        candidate_id: candidate.id,
        name: anonymized ? null : candidate.name,
        email: anonymized ? null : candidate.email,
        score: candidate.score,
        recommendation: candidate.decision,
        notes: notes || null,
        job_title: candidate.jobTitle || null,
        skills: candidate.skills,
      });
      dispatch({ type: "updateCandidate", id: candidate.id, patch: { atsSentAt: Date.now() }, activity: { kind: "ats", text: `Sent ${displayName(candidate, true)} to the ATS` } });
      toast(res.message, "success");
    } catch (err) {
      toast(err.message, "error", { title: "ATS push failed" });
    } finally {
      setPushing(false);
    }
  };

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      toast("Email copied to clipboard.", "success");
    } catch {
      toast("Clipboard is unavailable. Select the text and copy it manually.", "error");
    }
  };

  const mailto = !anonymized && candidate.email
    ? `mailto:${encodeURIComponent(candidate.email)}?subject=${encodeURIComponent(draft.match(/^Subject: (.*)$/m)?.[1] || tpl.subject)}&body=${encodeURIComponent(draft.replace(/^Subject: .*\n\n?/, ""))}`
    : null;

  const gap = candidate.gap_analysis;
  const mustTotal = gap.must_have_matched.length + gap.must_have_missing.length;
  const b = candidate.score_breakdown || {};

  return createPortal(
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 animate-fade-in bg-ink-950/30" onClick={onClose} aria-hidden />
      <aside
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Candidate profile: ${name}`}
        className="relative flex h-full w-full max-w-xl animate-slide-in flex-col bg-white shadow-pop outline-none dark:bg-ink-900"
      >
        {/* Header */}
        <div className="border-b border-ink-100 px-5 pb-0 pt-4 dark:border-ink-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 text-xs text-ink-500 dark:text-ink-400">
              <Button size="icon-sm" variant="ghost" icon={ChevronLeft} onClick={onPrev} disabled={!onPrev} aria-label="Previous candidate" />
              <span className="tabular">{position}</span>
              <Button size="icon-sm" variant="ghost" icon={ChevronRight} onClick={onNext} disabled={!onNext} aria-label="Next candidate" />
            </div>
            <Button size="icon-sm" variant="ghost" icon={X} onClick={onClose} aria-label="Close profile" />
          </div>
          <div className="mt-3 flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-base font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
              {anonymized ? "?" : initials(candidate.name)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg font-semibold text-ink-900 dark:text-white">{name}</h2>
                <Badge tone={decisionTone(candidate.decision)} dot>{candidate.decision}</Badge>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-500 dark:text-ink-400">
                <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" aria-hidden />{anonymized ? "Hidden" : candidate.email || "No email found"}</span>
                <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" aria-hidden />{anonymized ? "Hidden" : candidate.phone || "No phone found"}</span>
              </div>
            </div>
            <ScorePill score={candidate.score} classification={candidate.classification} size="lg" />
          </div>
          <Tabs
            className="mt-4 border-b-0"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "overview", label: "Overview" },
              { value: "skills", label: "Skills", count: mustTotal ? `${gap.must_have_matched.length}/${mustTotal}` : undefined },
              { value: "resume", label: "Resume" },
              { value: "email", label: "Email" },
            ]}
          />
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 scrollbar-thin">
          {tab === "overview" && (
            <div className="space-y-6">
              <section>
                <h3 className="eyebrow mb-2">Summary</h3>
                <p className="text-sm leading-relaxed text-ink-700 dark:text-ink-200">{candidate.summary}</p>
              </section>
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  { icon: Briefcase, label: "Experience", value: formatYears(candidate.experience_years) },
                  { icon: GraduationCap, label: "Education", value: candidate.education },
                  { icon: MapPin, label: "Location", value: candidate.location },
                ].map(({ icon: I, label, value }) => (
                  <div key={label} className="rounded-xl border border-ink-200 p-3 dark:border-ink-800">
                    <p className="flex items-center gap-1.5 text-xs text-ink-500 dark:text-ink-400"><I className="h-3.5 w-3.5" aria-hidden />{label}</p>
                    <p className="mt-1 truncate text-sm font-medium text-ink-900 dark:text-white" title={value}>{value}</p>
                  </div>
                ))}
              </section>
              <section>
                <h3 className="eyebrow mb-3">How the score was built</h3>
                <div className="space-y-3">
                  {[
                    { label: "Document similarity", value: b.semantic, help: "Overall term overlap with the job description" },
                    { label: "Keyword coverage", value: b.keyword, help: "Share of the description's key terms found in the resume" },
                    ...(b.skills !== null && b.skills !== undefined ? [{ label: "Skill requirements", value: b.skills, help: "Must-haves weighted 80%, nice-to-haves 20%" }] : []),
                  ].map((row) => (
                    <div key={row.label}>
                      <div className="mb-1 flex items-baseline justify-between text-[13px]">
                        <span className="font-medium text-ink-700 dark:text-ink-200">{row.label}</span>
                        <span className="tabular font-semibold text-ink-900 dark:text-white">{Math.round(row.value ?? 0)}%</span>
                      </div>
                      <Meter value={row.value} label={row.label} />
                      <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">{row.help}</p>
                    </div>
                  ))}
                </div>
              </section>
              <section className="rounded-xl bg-ink-50 p-3.5 text-xs text-ink-500 dark:bg-ink-950 dark:text-ink-400">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                  <div><dt>Model</dt><dd className="font-medium text-ink-700 dark:text-ink-200">{candidate.model_name} ({candidate.version_tag})</dd></div>
                  <div><dt>Confidence</dt><dd className="tabular font-medium text-ink-700 dark:text-ink-200">{Math.round(candidate.confidence * 100)}%</dd></div>
                  <div><dt>Extraction</dt><dd className="font-medium text-ink-700 dark:text-ink-200">{candidate.extraction_method === "llm" ? "Claude-assisted" : "Rule-based"}</dd></div>
                  <div><dt>Source file</dt><dd className="truncate font-medium text-ink-700 dark:text-ink-200" title={candidate.filename}>{anonymized ? "Hidden" : candidate.filename}</dd></div>
                </dl>
              </section>
            </div>
          )}

          {tab === "skills" && (
            <div className="space-y-6">
              {[
                { title: "Must-have", matched: gap.must_have_matched, missing: gap.must_have_missing },
                { title: "Nice-to-have", matched: gap.nice_to_have_matched, missing: gap.nice_to_have_missing },
              ].map((group) => (
                <section key={group.title}>
                  <div className="mb-2 flex items-baseline justify-between">
                    <h3 className="eyebrow">{group.title}</h3>
                    {group.matched.length + group.missing.length > 0 && (
                      <span className="tabular text-xs text-ink-500">{group.matched.length} of {group.matched.length + group.missing.length} found</span>
                    )}
                  </div>
                  {group.matched.length + group.missing.length === 0 ? (
                    <p className="text-sm text-ink-500 dark:text-ink-400">No {group.title.toLowerCase()} skills were set for this screening.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {group.matched.map((s) => (
                        <span key={s} className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[13px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                          <Check className="h-3.5 w-3.5" aria-hidden />{s}
                        </span>
                      ))}
                      {group.missing.map((s) => (
                        <span key={s} className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[13px] font-medium text-ink-500 line-through decoration-ink-300 ring-1 ring-inset ring-ink-200 dark:bg-ink-900 dark:text-ink-400 dark:ring-ink-700">
                          <X className="h-3.5 w-3.5 no-underline" aria-hidden />{s}
                        </span>
                      ))}
                    </div>
                  )}
                </section>
              ))}
              <section>
                <h3 className="eyebrow mb-2">All detected skills ({candidate.skills.length})</h3>
                {candidate.skills.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {candidate.skills.map((s) => <Badge key={s}>{s}</Badge>)}
                  </div>
                ) : (
                  <p className="text-sm text-ink-500">No skills from the catalogue were detected.</p>
                )}
              </section>
            </div>
          )}

          {tab === "resume" && (
            <div>
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find in resume…" className="field pl-9" aria-label="Find in resume" />
              </div>
              <div className="mb-3 flex flex-wrap gap-3 text-xs text-ink-500 dark:text-ink-400">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-200 dark:bg-emerald-500/40" />Must-have</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-200 dark:bg-brand-500/40" />Nice-to-have</span>
                {query.trim().length >= 2 && <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-300" />Search</span>}
              </div>
              {anonymized && <Callout tone="warn" title="Blind review is on">The original resume text can include the candidate's name and contact details.</Callout>}
              <div className="mt-3 rounded-xl border border-ink-200 bg-ink-50/60 p-4 dark:border-ink-800 dark:bg-ink-950">
                <HighlightedText text={candidate.raw_text} mustHave={workspace.mustHave.length ? workspace.mustHave : [...gap.must_have_matched]} niceToHave={workspace.niceToHave.length ? workspace.niceToHave : [...gap.nice_to_have_matched]} query={query} />
              </div>
            </div>
          )}

          {tab === "email" && (
            <div className="space-y-3">
              <p className="text-sm text-ink-500 dark:text-ink-400">
                Drafted for a <b className="text-ink-800 dark:text-ink-100">{candidate.decision}</b> decision. Edit freely; set your name and company in Settings.
              </p>
              <textarea value={draft} onChange={(e) => setEmail(e.target.value)} rows={14} className="field font-mono text-[12.5px] leading-relaxed" aria-label="Email draft" />
              <div className="flex flex-wrap gap-2">
                <Button icon={Copy} onClick={copyEmail}>Copy</Button>
                {mailto ? (
                  <a href={mailto} className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white shadow-sm hover:bg-brand-700">
                    <Mail className="h-4 w-4" aria-hidden />Open in email app
                  </a>
                ) : (
                  <span className="self-center text-xs text-ink-500">{anonymized ? "Turn off blind review to email the candidate." : "No email address found in this resume."}</span>
                )}
                {email !== null && <Button variant="ghost" onClick={() => setEmail(null)}>Reset draft</Button>}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="space-y-3 border-t border-ink-100 bg-ink-50/60 px-5 py-4 dark:border-ink-800 dark:bg-ink-950/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented ariaLabel="Decision" value={candidate.decision} onChange={setDecision} options={DECISIONS.map((d) => ({ value: d, label: d }))} />
            <Button
              size="sm"
              icon={Send}
              loading={pushing}
              disabled={!config?.ats_configured}
              onClick={pushAts}
              title={config?.ats_configured ? "Send this candidate to your applicant tracking system" : "Connect an ATS by setting ATS_WEBHOOK_URL on the server"}
            >
              {candidate.atsSentAt ? "Sent to ATS" : "Send to ATS"}
            </Button>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="notes" className="text-[13px] font-medium text-ink-700 dark:text-ink-200">Notes</label>
              <span className="text-xs text-ink-400" aria-live="polite">{saved ? (notes ? "Saved" : "") : "Saving…"}</span>
            </div>
            <textarea id="notes" value={notes} onChange={(e) => onNotes(e.target.value)} rows={2} maxLength={5000} placeholder="Interview notes, concerns, follow-ups…" className="field resize-none" />
          </div>
        </div>
      </aside>
    </div>,
    document.body
  );
}
