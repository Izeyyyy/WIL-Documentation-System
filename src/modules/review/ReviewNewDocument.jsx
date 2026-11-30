"use client";

import { useState } from "react";
import AppShell from "../components/AppShell";
import Status from "../components/Status";
import { FileList } from "../components/ReviewParts";
import { ProvisionalList, ProvisionalDetail } from "../components/ProvisionalParts";
import { api, formatDate, formatDateTime, useApi } from "../lib/api";
import admin from "@/Assets/css/Admin.module.css";
import styles from "@/Assets/css/ReviewNewDocuments.module.css";

const stripExtension = (name) => name.replace(/\.[A-Za-z0-9]{1,5}$/, "");

/** UC-2.2 Review New Documents: Needs Classification and Provisional Codes. */
export default function ReviewNewDocuments({ role, user, params = {}, onNavigate }) {
  const review = useApi("/api/review");
  const categories = useApi("/api/reference-codes/categories");
  const purposes = useApi("/api/reference-codes/purposes");
  const runs = useApi("/api/sync");
  const [tab, setTab] = useState(params.tab === "provisional" ? "provisional" : "needs");
  const [selected, setSelected] = useState({ needs: null, provisional: params.id ?? null });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const queue = review.data?.queue ?? [];
  const provisional = review.data?.provisional ?? [];
  const options = { categories: categories.data ?? [], purposes: purposes.data ?? [] };
  const lastRun = (runs.data ?? []).find((r) => r.status !== "running");

  const needsFiles = queue.map((f) => ({
    id: f.drive_file_id, name: f.name, location: f.folder_path || "Top folder", date: formatDate(f.created_time), status: "No code yet",
  }));
  const provFiles = provisional.map((d) => ({
    id: d.id, name: d.drive_files.name, location: d.drive_files.folder_path || "Top folder", date: formatDate(d.registered_at), code: d.document_code,
  }));

  const queued = queue.find((f) => f.drive_file_id === (selected.needs ?? queue[0]?.drive_file_id));
  const doc = provisional.find((d) => d.id === (selected.provisional ?? provisional[0]?.id));

  const needsDetail = queued && {
    key: queued.drive_file_id, name: queued.name, driveFileId: queued.drive_file_id, driveUrl: queued.web_view_link,
    values: { title: stripExtension(queued.name) },
  };
  const provDetail = doc && {
    key: `${doc.id}-${doc.updated_at}`, code: doc.document_code, name: doc.drive_files.name, driveFileId: doc.drive_file_id,
    driveUrl: doc.drive_files.web_view_link,
    values: { category: doc.category_code, purpose: doc.purpose_code, title: doc.title, date: doc.document_date, description: doc.description },
  };

  async function run(action) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ ok: true, text: await action() });
      review.reload();
    } catch (e) {
      setMessage({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  const clean = (values) => ({
    title: values.title || null,
    description: values.description || null,
    document_date: values.document_date || null,
  });
  const driveNote = (written) => (written ? "" : " The code will be written to Drive on the next sync.");

  const register = (values) =>
    run(async () => {
      const { document, codeWritten } = await api("/api/documents/register", {
        method: "POST",
        body: {
          driveFileId: queued.drive_file_id, categoryCode: values.category_code, purposeCode: values.purpose_code,
          title: values.title, ...(values.description ? { description: values.description } : {}),
          ...(values.document_date ? { documentDate: values.document_date } : {}),
        },
      });
      setSelected((s) => ({ ...s, needs: null }));
      return `Registered as ${document.document_code}.${driveNote(codeWritten)}`;
    });

  const confirm = (values) =>
    run(async () => {
      const corrected = values.category_code !== doc.category_code || values.purpose_code !== doc.purpose_code;
      const { document, codeWritten } = await api(`/api/documents/${doc.id}/confirm`, {
        method: "POST",
        body: { updated_at: doc.updated_at, category_code: values.category_code, purpose_code: values.purpose_code, ...clean(values) },
      });
      setSelected((s) => ({ ...s, provisional: null }));
      return corrected
        ? `${doc.document_code} was retired. New confirmed code: ${document.document_code}.${driveNote(codeWritten)}`
        : `${document.document_code} confirmed.`;
    });

  const exclude = () => {
    if (!window.confirm(`Exclude "${queued.name}"? It will never be registered or coded.`)) return;
    run(async () => {
      await api("/api/review/exclude", { method: "POST", body: { driveFileId: queued.drive_file_id } });
      setSelected((s) => ({ ...s, needs: null }));
      return `${queued.name} was excluded.`;
    });
  };

  const syncNow = () =>
    run(async () => {
      await api("/api/sync", { method: "POST", body: {} });
      runs.reload();
      return "Sync started. New files appear here when it finishes.";
    });

  const tabs = [
    { key: "needs", label: "Needs Classification", count: queue.length },
    { key: "provisional", label: "Provisional Codes", count: provisional.length },
  ];

  return (
    <AppShell role={role} user={user} active="review" section="Register Documents" page="Review New Documents" onNavigate={onNavigate}>
      <div className={styles.page}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Review New Documents</h1>
            <p className={styles.subtitle}>
              {tab === "needs"
                ? "Classify files no rule could match, then register them with a confirmed code."
                : "Confirm the codes the system assigned automatically, or correct the category or purpose."}
            </p>
          </div>
          <div className={styles.sync}>
            <span>Last sync: {formatDateTime(lastRun?.finished_at)}</span>
            <button type="button" className={styles.syncBtn} disabled={busy} onClick={syncNow}>Sync now</button>
          </div>
        </div>

        <div className={styles.tabs} role="tablist">
          {tabs.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
              className={`${styles.tab} ${tab === t.key ? styles.tabActive : ""}`}
              onClick={() => { setTab(t.key); setMessage(null); }}>
              {t.label}
              <span className={styles.count}>{t.count}</span>
            </button>
          ))}
        </div>

        {message && <div className={message.ok ? admin.success : admin.error} role="status">{message.text}</div>}

        <Status loading={review.loading && !review.data} error={review.error || categories.error} onRetry={review.reload}>
          {tab === "needs" ? (
            <div className={styles.columnsProv}>
              <FileList files={needsFiles} selectedId={queued?.drive_file_id} onSelect={(id) => setSelected((s) => ({ ...s, needs: id }))} />
              <ProvisionalDetail mode="register" detail={needsDetail} options={options} busy={busy} onSubmit={register} onExclude={exclude} />
            </div>
          ) : (
            <div className={styles.columnsProv}>
              <ProvisionalList files={provFiles} selectedId={doc?.id} onSelect={(id) => setSelected((s) => ({ ...s, provisional: id }))} />
              <ProvisionalDetail mode="confirm" detail={provDetail} options={options} busy={busy} onSubmit={confirm} />
            </div>
          )}
        </Status>
      </div>
    </AppShell>
  );
}
