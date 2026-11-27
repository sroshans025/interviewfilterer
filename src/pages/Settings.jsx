import { useRef, useState } from "react";
import { Download, KeyRound, Monitor, Moon, Sun, Trash2, Upload } from "lucide-react";
import { useApp } from "../state.jsx";
import { exportWorkspaceJson } from "../lib/export.js";
import { Layout } from "../components/Layout.jsx";
import { Badge, Button, Callout, Field, Modal, Segmented, Toggle } from "../components/ui.jsx";

function Section({ title, description, children }) {
  return (
    <section className="card grid gap-6 p-5 sm:p-6 lg:grid-cols-3">
      <div>
        <h2 className="text-[15px] font-semibold text-ink-900 dark:text-white">{title}</h2>
        {description && <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">{description}</p>}
      </div>
      <div className="space-y-5 lg:col-span-2">{children}</div>
    </section>
  );
}

export default function Settings() {
  const { settings, setSettings, secrets, setSecrets, theme, setTheme, config, workspace, dispatch, toast } = useApp();
  const [keyDraft, setKeyDraft] = useState(secrets.apiKey);
  const [keyError, setKeyError] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileRef = useRef(null);

  const saveKey = () => {
    const v = keyDraft.trim();
    if (v && !/^[A-Za-z0-9_-]{20,200}$/.test(v)) {
      setKeyError("That doesn't look like an Anthropic API key.");
      return;
    }
    setKeyError(null);
    setSecrets({ apiKey: v });
    toast(v ? "API key saved for this browser session." : "API key removed.", "success");
  };

  const importWorkspace = async (file) => {
    try {
      const data = JSON.parse(await file.text());
      const list = Array.isArray(data.candidates) ? data.candidates : null;
      const valid = list?.filter((c) => c && typeof c.id === "string" && typeof c.score === "number" && c.gap_analysis && Array.isArray(c.skills));
      if (!valid?.length) throw new Error("No candidates found in this file.");
      dispatch({
        type: "addCandidates",
        candidates: valid.map((c) => ({ raw_text: "", sections: {}, ...c, content_hash: c.content_hash || c.id })),
        activity: { kind: "import", text: `Imported ${valid.length} candidate${valid.length === 1 ? "" : "s"}` },
      });
      if (data.jobDescription && !workspace.jd) dispatch({ type: "setJob", patch: { jd: data.jobDescription, mustHave: data.mustHave || [], niceToHave: data.niceToHave || [] } });
      toast(`Imported ${valid.length} candidate${valid.length === 1 ? "" : "s"}.`, "success");
    } catch (err) {
      toast(err.message.startsWith("No candidates") ? err.message : "This file isn't a valid InterviewFilterer export.", "error");
    }
  };

  return (
    <Layout title="Settings" subtitle="Preferences are stored in this browser.">
      <div className="space-y-6">
        <Section title="Appearance">
          <div>
            <p className="label">Theme</p>
            <Segmented
              ariaLabel="Theme"
              value={theme}
              onChange={setTheme}
              options={[
                { value: "light", label: <span className="inline-flex items-center gap-1.5"><Sun className="h-3.5 w-3.5" />Light</span> },
                { value: "dark", label: <span className="inline-flex items-center gap-1.5"><Moon className="h-3.5 w-3.5" />Dark</span> },
                { value: "system", label: <span className="inline-flex items-center gap-1.5"><Monitor className="h-3.5 w-3.5" />System</span> },
              ]}
            />
          </div>
        </Section>

        <Section title="Screening" description="Defaults used when you screen new resumes.">
          <div>
            <p className="label">Default scoring model</p>
            <Segmented
              ariaLabel="Default scoring model"
              value={settings.model}
              onChange={(v) => setSettings({ model: v })}
              options={(config?.models || []).map((m) => ({ value: m.id, label: m.label }))}
            />
            <p className="hint">{config?.models?.find((m) => m.id === settings.model)?.description}</p>
          </div>
          <Toggle
            checked={settings.anonymizeByDefault}
            onChange={(v) => setSettings({ anonymizeByDefault: v })}
            label="Start in blind review"
            description="Hide names, emails and phone numbers each time you open the app, to reduce unconscious bias."
          />
        </Section>

        <Section title="Email signature" description="Used in the interview, hold and rejection drafts.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your name" htmlFor="sender">
              <input id="sender" className="field" value={settings.senderName} maxLength={80} onChange={(e) => setSettings({ senderName: e.target.value })} placeholder="Jordan Lee" />
            </Field>
            <Field label="Company" htmlFor="company">
              <input id="company" className="field" value={settings.companyName} maxLength={80} onChange={(e) => setSettings({ companyName: e.target.value })} placeholder="Acme Inc." />
            </Field>
          </div>
        </Section>

        <Section title="Claude-assisted extraction" description="Optionally use Claude to read names, education and experience more accurately than the built-in rules.">
          {config?.llm_server_key ? (
            <Callout tone="good" icon={KeyRound} title="Enabled on this server">Every screening uses Claude-assisted extraction. You don't need your own key.</Callout>
          ) : (
            <>
              <Field
                label="Anthropic API key"
                htmlFor="apikey"
                error={keyError}
                hint="Kept only for this browser session and sent over HTTPS with each screening request. It's never stored on the server."
                aside={secrets.apiKey ? <Badge tone="good" dot>Active</Badge> : <Badge>Off</Badge>}
              >
                <div className="flex gap-2">
                  <input id="apikey" type="password" autoComplete="off" spellCheck={false} className="field font-mono" value={keyDraft} onChange={(e) => setKeyDraft(e.target.value)} placeholder="sk-ant-…" />
                  <Button variant="primary" onClick={saveKey}>Save</Button>
                </div>
              </Field>
              {secrets.apiKey && <Button size="sm" variant="ghost" onClick={() => { setKeyDraft(""); setSecrets({ apiKey: "" }); toast("API key removed.", "success"); }}>Remove key</Button>}
            </>
          )}
        </Section>

        <Section title="Integrations">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-ink-800 dark:text-ink-100">Applicant tracking system (ATS)</p>
              <p className="mt-0.5 text-[13px] text-ink-500 dark:text-ink-400">
                {config?.ats_configured ? "Candidates can be sent to your ATS from their profile." : "Set ATS_WEBHOOK_URL (and optionally ATS_WEBHOOK_TOKEN) on the server to enable “Send to ATS”."}
              </p>
            </div>
            <Badge tone={config?.ats_configured ? "good" : "neutral"} dot>{config?.ats_configured ? "Connected" : "Not configured"}</Badge>
          </div>
        </Section>

        <Section title="Workspace data" description="Your candidates, notes and decisions live in this browser only.">
          <div className="flex flex-wrap gap-2">
            <Button icon={Download} disabled={!workspace.candidates.length} onClick={() => { exportWorkspaceJson({ exportedAt: new Date().toISOString(), jobDescription: workspace.jd, mustHave: workspace.mustHave, niceToHave: workspace.niceToHave, candidates: workspace.candidates }); toast("Workspace backup downloaded.", "success"); }}>
              Back up workspace
            </Button>
            <Button icon={Upload} onClick={() => fileRef.current?.click()}>Restore from backup</Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) importWorkspace(f); e.target.value = ""; }} aria-label="Choose a workspace backup file" />
          </div>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 p-4 dark:border-rose-500/25">
            <div>
              <p className="text-sm font-medium text-ink-900 dark:text-white">Clear workspace</p>
              <p className="text-[13px] text-ink-500 dark:text-ink-400">Removes all {workspace.candidates.length} candidates, the job description and activity from this browser.</p>
            </div>
            <Button variant="danger" icon={Trash2} disabled={!workspace.candidates.length && !workspace.jd} onClick={() => setConfirmClear(true)}>Clear</Button>
          </div>
        </Section>
      </div>

      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        size="sm"
        title="Clear the workspace?"
        description="All candidates, notes, decisions and the job description will be deleted from this browser. Download a backup first if you might need them."
        footer={<><Button onClick={() => setConfirmClear(false)}>Cancel</Button><Button variant="danger" onClick={() => { dispatch({ type: "clear" }); setConfirmClear(false); toast("Workspace cleared.", "success"); }}>Clear workspace</Button></>}
      />
    </Layout>
  );
}
