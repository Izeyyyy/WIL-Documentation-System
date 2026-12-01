"use client";

import { useState } from "react";
import AppShell from "../components/AppShell";
import Status from "../components/Status";
import { downloadCsv, formatDateTime, query, useApi } from "../lib/api";
import styles from "@/Assets/css/Admin.module.css";

// Row changes come from database triggers (INSERT/UPDATE/DELETE on a table); the rest are app events.
const ACTIONS = [
  "INSERT", "UPDATE", "DELETE", "SIGN_IN", "SIGN_IN_FAILED", "SIGN_OUT", "FILE_EXCLUDED",
  "AUDIT_LOG_EXPORTED", "DOCUMENTS_EXPORTED", "DRIVE_CONNECTED", "DRIVE_CONNECTION_FAILED",
  "SYNC_RUN", "APP_PROPERTIES_WRITE_FAILED", "REPORT_GENERATED", "REPORT_FAILED",
];
const ENTITIES = [
  "auth", "profiles", "documents", "drive_files", "drive_config", "categories", "purposes",
  "required_field_rules", "classification_rules", "report_templates", "template_fields",
  "generated_reports", "sync_runs", "audit_logs",
];
const EMPTY = { from: "", to: "", actorId: "", action: "", entityType: "" };

function Changes({ oldValues, newValues }) {
  if (!oldValues && !newValues) return "—";
  return (
    <pre className={styles.json}>
      {oldValues && <>Old: {JSON.stringify(oldValues, null, 1)}{"\n"}</>}
      {newValues && <>New: {JSON.stringify(newValues, null, 1)}</>}
    </pre>
  );
}

/** UC-1.3 View Audit Logs (Administrator only). */
export default function AuditLog({ role, user, onNavigate }) {
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [exportError, setExportError] = useState(null);
  const [exporting, setExporting] = useState(false);
  const { data, error, loading, reload } = useApi(`/api/audit-logs${query({ ...filters, page })}`);
  const users = useApi("/api/users?page=1");

  const change = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      await downloadCsv(`/api/audit-logs/export${query(filters)}`, `audit-log-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e) {
      setExportError(e.message);
    } finally {
      setExporting(false);
    }
  }

  const logs = data?.logs ?? [];
  const pagination = data?.pagination;

  return (
    <AppShell role={role} user={user} active="audit" section="Administration" page="Audit Log" onNavigate={onNavigate}>
      <div className={styles.page}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Audit Log</h1>
            <p className={styles.subtitle}>Every sign-in and every change to users, codes, documents, templates and the Drive connection. Entries cannot be edited or deleted.</p>
          </div>
          <button type="button" className={styles.btnPrimary} onClick={exportCsv} disabled={exporting}>
            {exporting ? "Exporting…" : "Export CSV"}
          </button>
        </div>

        <div className={styles.card}>
          <div className={styles.formRow}>
            <label className={styles.field}>From<input type="date" value={filters.from} onChange={(e) => change("from", e.target.value)} /></label>
            <label className={styles.field}>To<input type="date" value={filters.to} onChange={(e) => change("to", e.target.value)} /></label>
            <label className={styles.field}>
              User
              <select value={filters.actorId} onChange={(e) => change("actorId", e.target.value)}>
                <option value="">All users</option>
                {(users.data?.users ?? []).map((u) => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
              </select>
            </label>
            <label className={styles.field}>
              Action
              <select value={filters.action} onChange={(e) => change("action", e.target.value)}>
                <option value="">All actions</option>
                {ACTIONS.map((a) => <option key={a}>{a}</option>)}
              </select>
            </label>
            <label className={styles.field}>
              Entity
              <select value={filters.entityType} onChange={(e) => change("entityType", e.target.value)}>
                <option value="">All entities</option>
                {ENTITIES.map((a) => <option key={a}>{a}</option>)}
              </select>
            </label>
            <button type="button" className={styles.btn} onClick={() => { setFilters(EMPTY); setPage(1); }}>Clear filters</button>
          </div>
        </div>

        {exportError && <div className={styles.error} role="alert">{exportError}</div>}

        <Status loading={loading && !data} error={error} onRetry={reload} empty={logs.length === 0} emptyText="No activity found for these filters.">
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th><th>Changes</th></tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td>{formatDateTime(log.created_at)}</td>
                    <td>{log.actor_email || (log.actor_id ? log.actor_id : "System")}</td>
                    <td className={styles.mono}>{log.action}</td>
                    <td>
                      {log.entity_type || "—"}
                      {log.entity_id && <div className={`${styles.mono} ${styles.muted}`}>{log.entity_id}</div>}
                    </td>
                    <td><Changes oldValues={log.old_values} newValues={log.new_values} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pagination && (
            <div className={styles.pager}>
              <span>{pagination.totalCount.toLocaleString()} entries · page {pagination.page} of {Math.max(pagination.totalPages, 1)}</span>
              <span className={styles.pagerBtns}>
                <button type="button" className={styles.btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                <button type="button" className={styles.btn} disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Next</button>
              </span>
            </div>
          )}
        </Status>
      </div>
    </AppShell>
  );
}
