"use client";

import Icon from "./Icons";
import styles from "@/Assets/css/DashboardWidgets.module.css";

// Every number and bar is a button that opens a filtered list (UC-3.3).
// The button reset lives in the CSS module (.btnReset) instead of an inline style,
// so it no longer overrides the background, padding and border of .card, .statCard and .docBody.
const reset = styles.btnReset;

/* ---------------- Page header ---------------- */

export function PageHeader({ title = "Dashboard", subtitle = "Your workspace, at a glance.", onGenerate }) {
  return (
    <div className={styles.pageHeader}>
      <div>
        <h1 className={styles.pageTitle}>{title}</h1>
        <p className={styles.pageSubtitle}>{subtitle}</p>
      </div>
      {onGenerate && (
        <button type="button" className={styles.primaryBtn} onClick={onGenerate}>
          <Icon name="download" size={14} />
          Generate Report
        </button>
      )}
    </div>
  );
}

/* ---------------- Stat cards ---------------- */

/** stats: [{ label, value, note, onClick }] — cards with value null are not shown. */
export function StatCards({ stats = [] }) {
  return (
    <div className={styles.statGrid} style={{ "--cols": stats.length }}>
      {stats.map((stat) => (
        <button
          key={stat.label}
          type="button"
          className={`${reset} ${styles.card} ${styles.statCard}`}
          onClick={stat.onClick}
        >
          <p className={styles.statLabel}>{stat.label}</p>
          <p className={styles.statValue}>{stat.value ?? "—"}</p>
          {stat.note && <p className={styles.statFoot}><span>{stat.note}</span></p>}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Charts (simple CSS bars) ---------------- */

function EmptyState({ children = "No documents yet" }) {
  return <p className={styles.empty}>{children}</p>;
}

/** items: [{ label, title, value }] */
export function CategoryChart({ title = "Documents by category", items = [], onSelect }) {
  const max = Math.max(0, ...items.map((item) => item.value));
  return (
    <section className={styles.card + " " + styles.chartCard}>
      <h2 className={styles.cardTitle}>{title}</h2>
      {max === 0 ? (
        <EmptyState />
      ) : (
        <div className={styles.columns}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`${reset} ${styles.column}`}
              title={`${item.title}: ${item.value}`}
              aria-label={`${item.title}: ${item.value} documents`}
              onClick={() => onSelect?.(item.label)}
            >
              <span className={styles.columnValue}>{item.value}</span>
              <div className={styles.columnTrack}>
                <div className={styles.columnBar} style={{ height: `${(item.value / max) * 100}%` }} />
              </div>
              <span className={styles.columnLabel}>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** items: [{ label, title, value }] */
export function PurposeChart({ title = "Documents by purpose", items = [], onSelect }) {
  const max = Math.max(0, ...items.map((item) => item.value));
  return (
    <section className={styles.card + " " + styles.chartCard}>
      <h2 className={styles.cardTitle}>{title}</h2>
      {max === 0 ? (
        <EmptyState />
      ) : (
        <ul className={styles.bars}>
          {items.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                className={`${reset} ${styles.barRow}`}
                title={item.title}
                onClick={() => onSelect?.(item.label)}
              >
                <span className={styles.barLabel}>{item.label}</span>
                <div className={styles.barTrack}>
                  <div className={styles.barFill} style={{ width: `${(item.value / max) * 100}%` }} />
                </div>
                <span className={styles.barValue}>{item.value}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------------- Sync status ---------------- */

/** sync: { status, lastSync, changes, removed, nextSync }. onSyncNow omitted = no button (viewers). */
export function SyncStatus({ sync = {}, onSyncNow, busy, onOpen }) {
  const rows = [
    { label: "Last sync", value: sync.lastSync },
    { label: "Changes", value: sync.changes },
    { label: "Removed from Drive", value: sync.removed, big: true },
    { label: "Next sync", value: sync.nextSync },
  ];
  return (
    <section className={styles.card + " " + styles.syncCard}>
      <div className={styles.syncHead}>
        <h2 className={styles.syncTitle}>Sync status</h2>
        {sync.status ? <span className={styles.syncPill}>{sync.status}</span> : null}
      </div>
      <dl className={styles.syncList}>
        {rows.map((row) => (
          <div key={row.label} className={styles.syncRow}>
            <dt>{row.label}</dt>
            <dd className={row.big ? styles.syncBig : undefined}>
              {row.big && onOpen && row.value ? (
                <button type="button" className={`${reset} ${styles.syncLink}`} onClick={onOpen}>
                  {row.value}
                </button>
              ) : (
                row.value ?? "—"
              )}
            </dd>
          </div>
        ))}
      </dl>
      {sync.message && <p className={styles.empty}>{sync.message}</p>}
      {onSyncNow && (
        <button type="button" className={styles.syncBtn} onClick={onSyncNow} disabled={busy}>
          <Icon name="refresh" size={20} />
          {busy ? "Syncing…" : "Sync Now"}
        </button>
      )}
    </section>
  );
}

/* ---------------- Recent reports ---------------- */

/** rows: [{ id, code, title, template, date, onOpen }] */
export function RecentReports({ rows = [] }) {
  return (
    <section className={styles.card + " " + styles.tableCard}>
      <div className={styles.tableHead}>
        <h2 className={styles.cardTitle}>Recent reports</h2>
      </div>
      <div className={styles.scroll}>
        <div className={`${styles.docRow} ${styles.docHeader}`}>
          <span>Report</span>
          <span>Code</span>
          <span>Template</span>
          <span>Generated</span>
        </div>
        {rows.length === 0 ? (
          <p className={styles.emptyRow}>No reports generated yet</p>
        ) : (
          rows.map((row) => (
            <button
              key={row.id}
              type="button"
              className={`${reset} ${styles.docRow} ${styles.docBody}`}
              onClick={row.onOpen}
              disabled={!row.onOpen}
            >
              <span className={styles.docTitle}>{row.title}</span>
              <span className={styles.cellText}>{row.code}</span>
              <span className={styles.cellText}>{row.template}</span>
              <span className={styles.cellText}>{row.date}</span>
            </button>
          ))
        )}
      </div>
    </section>
  );
}