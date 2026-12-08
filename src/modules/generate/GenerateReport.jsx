"use client";

import { useState } from "react";
import AppShell from "../components/AppShell";
import Status from "../components/Status";
import { Step, TemplatePicker, ReportForm, AttachedDocs, MissingAlert, GenerateCard, ResultCard } from "../components/GenerateParts";
import { api, formatDate, formatDateTime, query, useApi } from "../lib/api";
import admin from "@/Assets/css/Admin.module.css";
import styles from "@/Assets/css/GenerateReport.module.css";

const SYSTEM_PREVIEW = {
  today: () => new Date().toLocaleDateString("en-US", { timeZone: "Asia/Manila", dateStyle: "long" }),
  report_code: () => "Assigned when the report is generated",
};

/** UC-4.2 Generate Report (Records Staff and Administrators). */
export default function GenerateReport({ role, user, me, onNavigate }) {
  const templates = useApi("/api/templates");
  const purposes = useApi("/api/reference-codes/purposes");
  const reports = useApi("/api/reports");
  const active = (templates.data ?? []).filter((t) => t.is_active);

  const [templateId, setTemplateId] = useState(null);
  const [title, setTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [values, setValues] = useState({});
  const [touched, setTouched] = useState({});
  const [attached, setAttached] = useState([]);
  const [draftId, setDraftId] = useState(null);
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState(null);
  const [result, setResult] = useState(null);
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState("");
  const found = useApi(searching && search.trim() ? `/api/documents${query({ q: search.trim() })}` : null);

  const template = active.find((t) => t.id === templateId) ?? active[0];
  const fields = (template?.template_fields ?? []).map((f) => ({
    name: f.placeholder,
    label: f.label,
    required: f.is_required && f.source !== "system",
    type: f.source === "system" ? "readonly" : f.data_type,
    value: f.source === "system" ? (f.source_key === "prepared_by" ? me?.full_name || me?.email : SYSTEM_PREVIEW[f.source_key]?.()) : undefined,
    placeholder: f.source === "document" ? "Filled from the first related document" : undefined,
  }));
  const needsPurpose = template && !template.purpose_code;
  const missing = [
    ...(title.trim() ? [] : [{ name: "__title", label: "Report title" }]),
    ...(needsPurpose && !purpose ? [{ name: "__purpose", label: "Purpose" }] : []),
    ...fields.filter((f) => f.required && !String(values[f.name] ?? "").trim()),
  ];

  function chooseTemplate(id) {
    setTemplateId(id);
    setValues({});
    setTouched({});
    setDraftId(null);
  }

  // A related document pre-fills empty fields whose value comes from a document.
  function attach(doc) {
    if (attached.some((d) => d.id === doc.id)) return;
    setAttached((a) => [...a, { id: doc.id, code: doc.document_code, title: doc.title || doc.file_name }]);
    const fills = {};
    for (const f of template?.template_fields ?? []) {
      if (f.source === "document" && !String(values[f.placeholder] ?? "").trim() && doc[f.source_key]) fills[f.placeholder] = String(doc[f.source_key]);
    }
    setValues((v) => ({ ...v, ...fills }));
    setSearching(false);
    setSearch("");
  }

  const body = () => ({
    template_id: template.id,
    title: title.trim(),
    purpose_code: needsPurpose ? purpose || null : null,
    values,
    related_document_ids: attached.map((d) => d.id),
    ...(draftId ? { draft_id: draftId } : {}),
  });

  async function run(key, action) {
    setBusy(key);
    setMessage(null);
    try {
      await action();
    } catch (e) {
      setMessage({ ok: false, text: e.message });
    } finally {
      setBusy(null);
      reports.reload();
    }
  }

  const saveDraft = () =>
    run("draft", async () => {
      if (!title.trim()) throw new Error("Give the draft a title first.");
      const saved = await api("/api/reports", { method: "POST", body: body() });
      setDraftId(saved.id);
      setMessage({ ok: true, text: "Draft saved." });
    });

  const generate = () => {
    if (missing.length) {
      setTouched(Object.fromEntries(fields.map((f) => [f.name, true])));
      return;
    }
    return run("generate", async () => {
      const r = await api("/api/reports/generate", { method: "POST", body: body() });
      setResult({
        code: r.document.document_code,
        title: r.document.title,
        status: "Registered",
        location: "Output folder",
        createdAt: `${formatDateTime(r.report.generated_at)} · ${(r.durationMs / 1000).toFixed(1)} s`,
        url: r.url,
      });
      setDraftId(null);
      if (r.warning) setMessage({ ok: false, text: r.warning });
    });
  };

  function loadDraft(d) {
    setTemplateId(d.template_id);
    setTitle(d.title ?? "");
    setPurpose(d.purpose_code ?? "");
    setValues(d.input_values ?? {});
    setAttached([]);
    setDraftId(d.id);
    setResult(null);
    setMessage({ ok: true, text: `Loaded "${d.title}". Related documents must be attached again.` });
  }

  function reset() {
    setResult(null);
    setValues({});
    setTouched({});
    setTitle("");
    setAttached([]);
    setDraftId(null);
  }

  const drafts = (reports.data ?? []).filter((r) => r.status !== "generated");

  return (
    <AppShell role={role} user={user} active="generate" section="Reports" page="Generate Report" onNavigate={onNavigate}>
      <div className={styles.page}>
        <h1 className={styles.title}>Generate Report</h1>
        <p className={styles.subtitle}>Fill in a template and create a new Google Doc in the reports folder.</p>
        {message && <div className={message.ok ? admin.success : admin.error} role="status">{message.text}</div>}

        <Status loading={templates.loading && !templates.data} error={templates.error} onRetry={templates.reload}
          empty={active.length === 0}
          emptyText={role === "admin" ? "No active templates yet. Add one under Report Templates." : "No active templates yet. Ask the Administrator to add one."}>
          <div className={styles.columns}>
            <section className={styles.card} aria-label="Report form">
              <Step n={1} title="Choose a template" />
              <TemplatePicker
                templates={active.map((t) => ({ id: t.id, name: t.name, inputs: t.template_fields.filter((f) => f.source !== "system").length }))}
                value={template?.id}
                onChange={chooseTemplate}
              />

              <Step n={2} title="Fill in the report details" />
              <div className={admin.formRow} style={{ marginBottom: 14 }}>
                <label className={admin.field}>
                  Report title *
                  <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Becomes the Google Doc name" />
                </label>
                {needsPurpose && (
                  <label className={admin.field}>
                    Purpose *
                    <select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                      <option value="">—</option>
                      {(purposes.data ?? []).map((p) => <option key={p.code} value={p.code}>{p.code} – {p.name}</option>)}
                    </select>
                  </label>
                )}
              </div>
              <ReportForm
                fields={fields}
                values={values}
                touched={touched}
                programs={[]}
                preparedBy=""
                onChange={(name, value) => setValues((v) => ({ ...v, [name]: value }))}
                onBlur={(name) => setTouched((t) => ({ ...t, [name]: true }))}
              />

              <Step n={3} title="Attach related documents" hint="(optional, pre-fills document fields)" />
              <AttachedDocs items={attached} onRemove={(id) => setAttached((a) => a.filter((d) => d.id !== id))} onAdd={() => setSearching(true)} />
              {searching && (
                <div className={admin.card} style={{ marginTop: 10 }}>
                  <label className={admin.field}>
                    Find a registered document
                    <input autoFocus type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Code or title" />
                  </label>
                  {(found.data?.rows ?? []).slice(0, 8).map((d) => (
                    <button key={d.id} type="button" className={admin.linkBtn} style={{ display: "block", marginTop: 8 }} onClick={() => attach(d)}>
                      {d.document_code} — {d.title || d.file_name}
                    </button>
                  ))}
                  {found.data && found.data.rows.length === 0 && <p className={admin.muted}>No documents match.</p>}
                </div>
              )}
            </section>

            <aside className={styles.side}>
              <MissingAlert missing={missing} />
              <GenerateCard disabled={missing.length > 0 || Boolean(busy)} busy={busy === "generate"} folder="the template's output folder" onGenerate={generate} />
              <button type="button" className={admin.btn} style={{ width: "100%", marginTop: 10 }} disabled={Boolean(busy) || !template} onClick={saveDraft}>
                {busy === "draft" ? "Saving…" : draftId ? "Update draft" : "Save as draft"}
              </button>
              {result && <ResultCard result={result} onAnother={reset} />}

              {drafts.length > 0 && (
                <div className={admin.card} style={{ marginTop: 16 }}>
                  <h2 className={admin.cardTitle}>Your drafts and failed attempts</h2>
                  {drafts.map((d) => (
                    <p key={d.id} style={{ margin: "6px 0" }}>
                      <button type="button" className={admin.linkBtn} onClick={() => loadDraft(d)}>{d.title || "Untitled"}</button>{" "}
                      <span className={admin.muted}>{d.status === "failed" ? "failed" : "draft"} · {formatDate(d.updated_at)}</span>
                    </p>
                  ))}
                </div>
              )}
            </aside>
          </div>
        </Status>
      </div>
    </AppShell>
  );
}
