"use client";

import { useState } from "react";
import Sidebar from "../components/Sidebard";
import TopBar from "../components/TopBar";
import Status from "../components/Status";
import { AuditFilters, AuditTable, EventDetails } from "../components/AuditParts";
import { downloadCsv, formatDateTime, query, useApi } from "../lib/api";
import shell from "@/Assets/css/Dashboard.module.css";
import admin from "@/Assets/css/Admin.module.css";
import styles from "@/Assets/css/AuditLog.module.css";

// Row changes come from database triggers (INSERT/UPDATE/DELETE on a table); the rest are app events.
const ACTIONS = [
  "INSERT", "UPDATE", "DELETE", "SIGN_IN", "SIGN_IN_FAILED", "SIGN_OUT", "USER_CREATED", "FILE_EXCLUDED",
  "AUDIT_LOG_EXPORTED", "DOCUMENTS_EXPORTED", "DOCUMENT_VIEWED", "DRIVE_CONNECTED", "DRIVE_CONNECTION_FAILED",
  "SYNC_RUN", "APP_PROPERTIES_WRITE_FAILED", "REPORT_GENERATED", "REPORT_FAILED",
];
const ENTITIES = [
  "auth", "profiles", "documents", "drive_files", "drive_config", "categories", "purposes",
  "required_field_rules", "classification_rules", "report_templates", "template_fields",
  "generated_reports", "sync_runs", "audit_logs",
];
// Date-range choices and how many days back each starts.
const RANGES = { "Last 7 days": 7, "Last 30 days": 30, "Last 3 months": 92, "Last year": 365, "All time": null };

function fromDate(range) {
  const days = RANGES[range];
  return days ? new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10) : "";
}

const show = (v) => (v === null || v === undefined ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

function toEvent(log) {
  const oldV = log.old_values ?? {};
  const newV = log.new_values ?? {};
  const keys = [...new Set([...Object.keys(oldV), ...Object.keys(newV)])].filter(
    (k) => JSON.stringify(oldV[k]) !== JSON.stringify(newV[k])
  );
  return {
    id: log.id,
    when: formatDateTime(log.created_at),
    whenFull: new Date(log.created_at).toLocaleString(),
    user: log.actor_email || (log.actor_id ? log.actor_id : "System"),
    action: log.action,
    entity: log.entity_id ? `${log.entity_type} · ${log.entity_id}` : log.entity_type || "—",
    details: keys.length ? keys.join(", ") : "—",
    changes: keys.map((k) => ({ label: k, old: k in oldV ? show(oldV[k]) : null, new: k in newV ? show(newV[k]) : null })),
  };
}

/** UC-1.3 View Audit Logs (Administrator only). */
export default function AuditLog({ role = "admin", user = {}, onNavigate = () => {} }) {
  const [filters, setFilters] = useState({ range: "Last 30 days", user: "", action: "", entity: "" });
  const [pageNo, setPageNo] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [exportError, setExportError] = useState(null);
  const [exporting, setExporting] = useState(false);

  const users = useApi("/api/users?page=1");
  const userIds = Object.fromEntries((users.data?.users ?? []).map((u) => [u.email, u.id]));
  const apiFilters = {
    from: fromDate(filters.range),
    actorId: userIds[filters.user] ?? "",
    action: filters.action,
    entityType: filters.entity,
  };
  const { data, error, loading, reload } = useApi(`/api/audit-logs${query({ ...apiFilters, page: pageNo })}`);

  const events = (data?.logs ?? []).map(toEvent);
  const pagination = data?.pagination;
  const selected = events.find((e) => e.id === selectedId) || null;

  function setFilter(name, value) {
    setFilters((f) => ({ ...f, [name]: value }));
    setPageNo(1);
    setSelectedId(null);
  }

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      await downloadCsv(`/api/audit-logs/export${query(apiFilters)}`, `audit-log-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e) {
      setExportError(e.message);
    } finally {
      setExporting(false);
    }
  }

  const total = pagination?.totalCount ?? 0;
  const from = events.length === 0 ? 0 : (pageNo - 1) * (pagination?.pageSize ?? 25) + 1;
  const to = from === 0 ? 0 : from + events.length - 1;

  return (
    <div className={shell.shell}>
      <Sidebar role={role} active="audit" user={user} onNavigate={onNavigate} />

      <div className={shell.main}>
        <TopBar section="Administration" page="Audit Log" user={user} />
        <main className={shell.content}>
          <div className={styles.page}>
            <div className={styles.titleRow}>
              <div>
                <h1 className={styles.title}>Audit Log</h1>
                <p className={styles.subtitle}>
                  Every sign-in, code change, sync, and report, kept for 2 years.
                </p>
              </div>
              <button
                type="button"
                className={styles.exportBtn}
                onClick={exportCsv}
                disabled={total === 0 || exporting}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5zM14 3v5h5M9 13h6M9 17h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {exporting ? "Exporting…" : "Export CSV"}
              </button>
            </div>

            <AuditFilters
              values={filters}
              options={{
                dateRanges: Object.keys(RANGES),
                users: (users.data?.users ?? []).map((u) => u.email),
                actions: ACTIONS,
                entities: ENTITIES,
              }}
              onChange={setFilter}
            />

            {exportError && <div className={admin.error} role="alert">{exportError}</div>}

            <Status loading={loading && !data} error={error} onRetry={reload}>
              <div className={styles.columns}>
                <div className={styles.left}>
                  <AuditTable events={events} selectedId={selectedId} onSelect={setSelectedId} />
                  <div className={styles.pager}>
                    <span>
                      Showing {from}–{to} of {total.toLocaleString()} events
                    </span>
                    <div className={styles.pagerBtns}>
                      <button type="button" disabled={pageNo <= 1} onClick={() => setPageNo(pageNo - 1)}>
                        Previous
                      </button>
                      <button type="button" disabled={pageNo >= (pagination?.totalPages ?? 1)} onClick={() => setPageNo(pageNo + 1)}>
                        Next
                      </button>
                    </div>
                  </div>
                </div>

                <EventDetails event={selected} onClose={() => setSelectedId(null)} />
              </div>
            </Status>
          </div>
        </main>
      </div>
    </div>
  );
}
