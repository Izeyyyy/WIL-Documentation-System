"use client";

import { useState } from "react";
import AppShell from "../components/AppShell";
import Status from "../components/Status";
import { TemplateList, TemplateForm, REPORT_TYPES } from "../components/TemplateParts";
import { api, useApi } from "../lib/api";
import admin from "@/Assets/css/Admin.module.css";
import styles from "@/Assets/css/ReportTemplates.module.css";

const codeOptions = (rows) => Object.fromEntries((rows ?? []).map((r) => [r.code, `${r.code} – ${r.name}`]));

/** UC-4.1 Manage Report Templates (Administrator only). */
export default function ReportTemplates({ role, user, onNavigate }) {
  const templates = useApi("/api/templates");
  const categories = useApi("/api/reference-codes/categories");
  const purposes = useApi("/api/reference-codes/purposes");
  const [selectedId, setSelectedId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const list = templates.data ?? [];
  const selected = list.find((t) => t.id === selectedId);

  async function run(action, success) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await action();
      if (success) setMessage({ ok: true, text: success });
      return result;
    } catch (e) {
      setMessage({ ok: false, text: e.message });
      return null;
    } finally {
      setBusy(false);
    }
  }

  const scan = (doc) => run(() => api("/api/templates/scan", { method: "POST", body: { google_doc: doc } }));

  async function save(values) {
    const saved = await run(
      () => api(selected ? `/api/templates/${selected.id}` : "/api/templates", { method: selected ? "PUT" : "POST", body: { ...values, is_active: selected?.is_active ?? true } }),
      "Template saved."
    );
    if (saved) {
      setSelectedId(saved.id);
      templates.reload();
    }
  }

  async function toggleActive() {
    const ok = await run(
      () => api(`/api/templates/${selected.id}`, { method: "PATCH", body: { is_active: !selected.is_active } }),
      selected.is_active ? "Template deactivated. It can no longer be used to generate reports." : "Template activated."
    );
    if (ok) templates.reload();
  }

  const initial = selected && {
    google_doc: selected.google_doc_id,
    name: selected.name,
    report_type: selected.report_type,
    output_folder: selected.output_folder_id,
    category_code: selected.category_code,
    purpose_code: selected.purpose_code ?? "",
    fields: selected.template_fields,
  };

  return (
    <AppShell role={role} user={user} active="templates" section="Reports" page="Report Templates" onNavigate={onNavigate}>
      <div className={styles.page}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Report Templates</h1>
            <p className={styles.subtitle}>Connect office-approved Google Docs templates and map their placeholders to system data.</p>
          </div>
          <span className={admin.toolbar} style={{ margin: 0 }}>
            {selected && (
              <button type="button" className={selected.is_active ? admin.btnDanger : admin.btn} disabled={busy} onClick={toggleActive}>
                {selected.is_active ? "Deactivate" : "Activate"}
              </button>
            )}
            <button type="button" className={styles.addBtn} onClick={() => { setSelectedId(null); setMessage(null); }}>
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              Add template
            </button>
          </span>
        </div>

        {message && <div className={message.ok ? admin.success : admin.error} role="status">{message.text}</div>}

        <Status loading={templates.loading && !templates.data} error={templates.error} onRetry={templates.reload}>
          <div className={styles.columns}>
            <TemplateList
              templates={list.map((t) => ({
                id: t.id,
                name: t.name,
                type: REPORT_TYPES[t.report_type],
                typeKey: t.report_type,
                // Adjust these field names if your API uses different ones
                date: t.updated_at ?? t.created_at,
                placeholders: t.template_fields.length,
                status: t.is_active ? "Active" : "Inactive",
              }))}
              selectedId={selectedId}
              onSelect={(id) => { setSelectedId(id); setMessage(null); }}
            />
            <TemplateForm
              key={selectedId ?? "new"}
              initial={initial ?? undefined}
              isNew={!selected}
              busy={busy}
              categories={codeOptions(categories.data)}
              purposes={codeOptions(purposes.data)}
              onScan={scan}
              onCancel={() => setSelectedId(null)}
              onSave={save}
            />
          </div>
        </Status>
      </div>
    </AppShell>
  );
}