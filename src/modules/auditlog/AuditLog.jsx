"use client";

import { useState } from "react";
import Sidebar from "../components/Sidebard";
import TopBar from "../components/TopBar";
import { AuditFilters, AuditTable, EventDetails } from "../components/AuditParts";
import shell from "@/Assets/css/Dashboard.module.css";
import styles from "@/Assets/css/AuditLog.module.css";

const PAGE_SIZE = 8;

export default function AuditLog({ role = "admin", user = {}, data = {}, onNavigate = () => {} }) {
  const { events = [], filterOptions = {}, onExport } = data;

  const [filters, setFilters] = useState({ range: "", user: "", action: "", entity: "" });
  const [pageNo, setPageNo] = useState(0);
  const [selectedId, setSelectedId] = useState(null);

  const filtered = events.filter(
    (e) =>
      (!filters.user || e.user === filters.user) &&
      (!filters.action || e.action === filters.action) &&
      (!filters.entity || e.entity === filters.entity)
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(pageNo, pages - 1);
  const visible = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);
  const selected = events.find((e) => e.id === selectedId) || null;

  function setFilter(name, value) {
    setFilters((f) => ({ ...f, [name]: value }));
    setPageNo(0);
  }

  function exportCsv() {
    if (onExport) return onExport(filtered);
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Date and time", "User", "Action", "Entity", "Details"]].concat(
      filtered.map((e) => [e.whenFull || e.when, e.user, e.action, e.entity, e.details])
    );
    const blob = new Blob([rows.map((r) => r.map(q).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "audit-log.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const from = filtered.length === 0 ? 0 : current * PAGE_SIZE + 1;
  const to = current * PAGE_SIZE + visible.length;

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
                disabled={filtered.length === 0}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5zM14 3v5h5M9 13h6M9 17h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Export CSV
              </button>
            </div>

            <AuditFilters values={filters} options={filterOptions} events={events} onChange={setFilter} />

            <div className={styles.columns}>
              <div className={styles.left}>
                <AuditTable events={visible} selectedId={selectedId} onSelect={setSelectedId} />
                <div className={styles.pager}>
                  <span>
                    Showing {from}–{to} of {filtered.length} events
                  </span>
                  <div className={styles.pagerBtns}>
                    <button type="button" disabled={current === 0} onClick={() => setPageNo(current - 1)}>
                      Previous
                    </button>
                    <button type="button" disabled={current >= pages - 1} onClick={() => setPageNo(current + 1)}>
                      Next
                    </button>
                  </div>
                </div>
              </div>

              <EventDetails event={selected} onClose={() => setSelectedId(null)} />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
