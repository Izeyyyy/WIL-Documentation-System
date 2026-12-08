"use client";

import { useState } from "react";
import AppShell from "../components/AppShell";
import Status from "../components/Status";
import { api, formatDate, formatDateTime, useApi } from "../lib/api";
import styles from "@/Assets/css/Admin.module.css";

const FIELD_LABELS = { title: "Title", description: "Description", document_date: "Document date" };

/** UC-3.2 Preview and Open Document, UC-2.3 Update Document Record (edit + history tabs). */
export default function DocumentDetail({ role, user, params = {}, onNavigate }) {
  const canEdit = role === "admin" || role === "staff";
  const [tab, setTab] = useState(canEdit && params.tab === "edit" ? "edit" : "details");
  const doc = useApi(params.id ? `/api/documents/${params.id}` : null);
  const d = doc.data;
  const file = d?.drive_files;
  const removed = file && (file.registration_status === "removed" || file.is_trashed);

  const tabs = [["details", "Details"], ...(canEdit ? [["edit", "Edit"], ["history", "History"]] : [])];

  return (
    <AppShell role={role} user={user} active="masterlist" section="Find Documents" page="Document" onNavigate={onNavigate}>
      <div className={styles.page}>
        <p><button type="button" className={styles.linkBtn} onClick={() => onNavigate("masterlist")}>← Back to the Masterlist</button></p>
        <Status loading={doc.loading && !d} error={doc.error || (!params.id && "No document selected.")} onRetry={doc.reload}>
          {d && (
            <>
              <div className={styles.titleRow}>
                <div>
                  <h1 className={styles.title}>
                    <span className={styles.mono} style={{ fontSize: 22 }}>{d.document_code}</span>{" "}
                    <span className={`${styles.pill} ${d.code_status === "confirmed" ? styles.pillOk : styles.pillWarn}`}>
                      {d.code_status === "confirmed" ? "Confirmed" : "Provisional"}
                    </span>{" "}
                    {removed && <span className={`${styles.pill} ${styles.pillBad}`}>Removed from Drive</span>}
                  </h1>
                  <p className={styles.subtitle}>{d.title || file?.name}</p>
                </div>
                {file?.web_view_link && !removed && (
                  <a className={styles.btnPrimary} style={{ display: "inline-flex", alignItems: "center" }} href={file.web_view_link} target="_blank" rel="noreferrer">
                    Open in Google Drive
                  </a>
                )}
              </div>

              <div className={styles.tabs} role="tablist">
                {tabs.map(([key, label]) => (
                  <button key={key} type="button" role="tab" aria-selected={tab === key}
                    className={`${styles.tab} ${tab === key ? styles.tabActive : ""}`} onClick={() => setTab(key)}>
                    {label}
                  </button>
                ))}
              </div>

              {tab === "details" && <Details d={d} file={file} removed={removed} />}
              {tab === "edit" && <EditForm d={d} onSaved={doc.reload} onNavigate={onNavigate} />}
              {tab === "history" && <History id={d.id} />}
            </>
          )}
        </Status>
      </div>
    </AppShell>
  );
}

function Details({ d, file, removed }) {
  return (
    <div className={styles.split}>
      <section className={styles.card}>
        <dl className={styles.dl}>
          <dt>Document code</dt><dd className={styles.mono}>{d.document_code}</dd>
          <dt>Category</dt><dd>{d.category_code} – {d.categories?.name}</dd>
          <dt>Purpose</dt><dd>{d.purpose_code} – {d.purposes?.name} ({d.purposes?.group_name})</dd>
          <dt>Title</dt><dd>{d.title || "—"}</dd>
          <dt>Description</dt><dd>{d.description || "—"}</dd>
          <dt>Document date</dt><dd>{formatDate(d.document_date)}</dd>
          <dt>Record</dt>
          <dd>
            {d.record_status === "complete" ? "Complete" : `Incomplete: missing ${d.missing_fields.map((f) => FIELD_LABELS[f] ?? f).join(", ")}`}
          </dd>
          <dt>Registered</dt><dd>{formatDateTime(d.registered_at)}</dd>
          <dt>File name</dt><dd>{file?.name}</dd>
          <dt>Folder</dt><dd>{file?.folder_path || "Top folder"}</dd>
        </dl>
      </section>
      <section className={styles.card}>
        {removed ? (
          <p className={styles.notice}>This file was removed from the Shared Drive (deleted, trashed or moved out). Its record is kept.</p>
        ) : (
          <>
            <iframe
              src={`https://drive.google.com/file/d/${encodeURIComponent(d.drive_file_id)}/preview`}
              title={`Preview of ${d.title || file?.name}`}
              style={{ width: "100%", height: 480, border: "1px solid #e4e4e0", borderRadius: 6 }}
            />
            <p className={styles.muted}>
              The preview uses your own Google account. If it asks for access, your account cannot see this file:
              ask the Administrator to add you to the Shared Drive.
            </p>
          </>
        )}
      </section>
    </div>
  );
}

function EditForm({ d, onSaved, onNavigate }) {
  const categories = useApi("/api/reference-codes/categories");
  const purposes = useApi("/api/reference-codes/purposes");
  const [values, setValues] = useState({
    title: d.title ?? "", description: d.description ?? "", document_date: d.document_date ?? "",
    category_code: d.category_code, purpose_code: d.purpose_code,
  });
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const provisional = d.code_status === "provisional";
  const reclassified = values.category_code !== d.category_code || values.purpose_code !== d.purpose_code;

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api(`/api/documents/${d.id}`, {
        method: "PATCH",
        body: {
          updated_at: d.updated_at,
          title: values.title || null,
          description: values.description || null,
          document_date: values.document_date || null,
          ...(provisional ? {} : { category_code: values.category_code, purpose_code: values.purpose_code }),
        },
      });
      setMessage({ ok: true, text: "Saved. Completeness was re-checked." });
      onSaved();
    } catch (e) {
      setMessage({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value });

  return (
    <form className={styles.card} onSubmit={save}>
      {message && <div className={message.ok ? styles.success : styles.error} role="status">{message.text}</div>}
      <div className={styles.formRow}>
        <label className={styles.field} style={{ gridColumn: "span 2" }}>Title<input value={values.title} onChange={set("title")} /></label>
        <label className={styles.field}>Document date<input type="date" value={values.document_date} onChange={set("document_date")} /></label>
      </div>
      <label className={styles.field} style={{ marginTop: 12 }}>Description<textarea value={values.description} onChange={set("description")} /></label>

      {provisional ? (
        <p className={styles.notice} style={{ marginTop: 14 }}>
          This document has a provisional code. Change its category or purpose on the{" "}
          <button type="button" className={styles.linkBtn} onClick={() => onNavigate("review", { tab: "provisional", id: d.id })}>
            Review New Documents
          </button>{" "}
          screen, where the code is corrected.
        </p>
      ) : (
        <div className={styles.formRow} style={{ marginTop: 12 }}>
          <label className={styles.field}>
            Category
            <select value={values.category_code} onChange={set("category_code")}>
              {(categories.data ?? []).map((c) => <option key={c.code} value={c.code}>{c.code} – {c.name}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            Purpose
            <select value={values.purpose_code} onChange={set("purpose_code")}>
              {(purposes.data ?? []).map((p) => <option key={p.code} value={p.code}>{p.code} – {p.name}</option>)}
            </select>
          </label>
        </div>
      )}
      {reclassified && (
        <p className={styles.notice} style={{ marginTop: 12 }}>
          The confirmed code <b className={styles.mono}>{d.document_code}</b> will not change. The new category and purpose are
          recorded and the change is kept in the history.
        </p>
      )}
      <p style={{ marginTop: 14 }}>
        <button type="submit" className={styles.btnPrimary} disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
      </p>
    </form>
  );
}

function History({ id }) {
  const history = useApi(`/api/documents/${id}/history`);
  const rows = history.data ?? [];
  return (
    <Status loading={history.loading && !history.data} error={history.error} onRetry={history.reload} empty={rows.length === 0} emptyText="No history yet.">
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead><tr><th>When</th><th>Who</th><th>Change</th><th>Before</th><th>After</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{formatDateTime(r.created_at)}</td>
                <td>{r.actor}</td>
                <td>{r.action === "INSERT" ? "Registered" : r.action === "UPDATE" ? "Updated" : r.action}</td>
                <td><pre className={styles.json}>{r.old_values ? JSON.stringify(r.old_values, null, 1) : "—"}</pre></td>
                <td><pre className={styles.json}>{r.action === "INSERT" ? r.new_values?.document_code : JSON.stringify(r.new_values, null, 1)}</pre></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Status>
  );
}
