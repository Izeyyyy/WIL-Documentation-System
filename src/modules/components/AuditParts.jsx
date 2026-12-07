"use client";

import styles from "@/Assets/css/AuditParts.module.css";

export const DEFAULT_OPTIONS = {
  dateRanges: ["Last 7 days", "Last 30 days", "This month", "Last 3 months", "Last year"],
  actions: [
    "Sign-in",
    "Code assigned",
    "Code confirmed",
    "Classification corrected",
    "Role changed",
    "Sync run",
    "Report generated",
  ],
  entities: ["Document", "User", "Report", "Session", "Shared Drive"],
};

/** Chip colour per action. Anything not listed falls back to grey. */
const CHIP = {
  "Report generated": "blue",
  "Code confirmed": "green",
  "Classification corrected": "amber",
  "Code assigned": "amber",
  "Role changed": "purple",
};

function Chip({ action }) {
  return <span className={`${styles.chip} ${styles[CHIP[action] || "grey"]}`}>{action}</span>;
}

function Chevron() {
  return (
    <svg className={styles.chev} width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ---------------- Filters ---------------- */

export function AuditFilters({ values, options = {}, events = [], onChange }) {
  const dateRanges = options.dateRanges || DEFAULT_OPTIONS.dateRanges;
  const users = options.users || [...new Set(events.map((e) => e.user))];
  const actions = options.actions || DEFAULT_OPTIONS.actions;
  const entities = options.entities || DEFAULT_OPTIONS.entities;

  const fields = [
    { name: "range", label: "Date range", list: dateRanges, all: null },
    { name: "user", label: "User", list: users, all: "All users" },
    { name: "action", label: "Action", list: actions, all: "All actions" },
    { name: "entity", label: "Entity", list: entities, all: "All entities" },
  ];

  return (
    <div className={styles.filters}>
      {fields.map((f) => (
        <label key={f.name} className={styles.field}>
          <span className={styles.fieldLabel}>{f.label}</span>
          <span className={styles.selectWrap}>
            <select
              value={values[f.name] || (f.all ? "" : f.list[1] || "")}
              onChange={(e) => onChange(f.name, e.target.value)}
            >
              {f.all && <option value="">{f.all}</option>}
              {f.list.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
            <Chevron />
          </span>
        </label>
      ))}
    </div>
  );
}

/* ---------------- Table ---------------- */

export function AuditTable({ events = [], selectedId, onSelect }) {
  return (
    <section className={styles.table} aria-label="Audit events">
      <div className={`${styles.row} ${styles.head}`}>
        <span>Date and time</span>
        <span>User</span>
        <span>Action</span>
        <span>Entity</span>
        <span>Details</span>
      </div>

      {events.length === 0 ? (
        <p className={styles.empty}>No events yet. Activity will appear here as people use the system.</p>
      ) : (
        events.map((e) => (
          <button
            type="button"
            key={e.id}
            className={`${styles.row} ${styles.item} ${e.id === selectedId ? styles.selected : ""}`}
            onClick={() => onSelect?.(e.id)}
          >
            <span>{e.when}</span>
            <span>{e.user}</span>
            <span><Chip action={e.action} /></span>
            <span>{e.entity}</span>
            <span className={styles.details} title={e.details}>{e.details}</span>
          </button>
        ))
      )}
    </section>
  );
}

/* ---------------- Event details panel ---------------- */

export function EventDetails({ event, onClose }) {
  return (
    <aside className={styles.panel} aria-label="Event details">
      <div className={styles.panelHead}>
        <h2>Event details</h2>
        {event && (
          <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
            ×
          </button>
        )}
      </div>

      {!event ? (
        <p className={styles.placeholder}>Select an event to see who did what, and what changed.</p>
      ) : (
        <>
          <Chip action={event.action} />

          <dl className={styles.facts}>
            <div><dt>When</dt><dd>{event.whenFull || event.when}</dd></div>
            <div>
              <dt>User</dt>
              <dd>{event.userRole ? `${event.user} (${event.userRole})` : event.user}</dd>
            </div>
            <div><dt>Entity</dt><dd>{event.entity}</dd></div>
          </dl>

          {(event.changes?.length > 0 || event.note) && (
            <>
              <p className={styles.sectionLabel}>OLD VALUE → NEW VALUE</p>
              <div className={styles.changes}>
                {event.changes?.map((c) => (
                  <div key={c.label} className={styles.change}>
                    <span className={styles.changeLabel}>{c.label}</span>
                    <span className={styles.changeValue}>
                      {c.old != null && <s>{c.old}</s>}
                      {c.old != null && c.new != null && <span className={styles.arrow}>→</span>}
                      {c.new != null && <b>{c.new}</b>}
                    </span>
                  </div>
                ))}
                {event.note && (
                  <div className={styles.change}>
                    <span className={styles.changeLabel}>Old code</span>
                    <span className={`${styles.chip} ${styles.grey}`}>{event.note}</span>
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}

      <p className={styles.footnote}>Audit entries cannot be edited or deleted. They are kept for 2 years.</p>
    </aside>
  );
}
