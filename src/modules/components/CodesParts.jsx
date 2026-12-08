"use client";

import { useState } from "react";
import styles from "@/Assets/css/CodesParts.module.css";

/** Starter choices for the rule form. Pass data.options to replace them. */
export const DEFAULT_OPTIONS = {
  categories: [
    { code: "ADM", name: "Administrative" },
    { code: "EVT", name: "Event" },
    { code: "FIN", name: "Finance" },
    { code: "MED", name: "Media" },
    { code: "SUB", name: "Submission" },
  ],
  purposes: [
    { code: "A0", name: "" },
    { code: "A2", name: "" },
    { code: "A4", name: "Others" },
    { code: "B2", name: "" },
    { code: "B4", name: "" },
    { code: "C1", name: "" },
  ],
};

const label = (o) => (o.name ? `${o.code} – ${o.name}` : o.code);

function Chevron() {
  return (
    <svg className={styles.chev} width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Toggle({ on, onChange, label: aria }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={aria}
      className={`${styles.switch} ${on ? styles.switchOn : ""}`}
      onClick={onChange}
    >
      <span className={styles.knob} />
    </button>
  );
}

/* ---------------- Code format card ---------------- */

const EXAMPLE = [
  ["WIL", "grey"],
  ["EVT", "amber"],
  ["A2", "blue"],
  ["2026", "green"],
  ["001", "red"],
];

export function CodeFormat({ example = EXAMPLE }) {
  return (
    <section className={styles.format}>
      <div>
        <p className={styles.formatLabel}>CODE FORMAT</p>
        <p className={styles.formatValue}>WIL-[CATEGORY]-[PURPOSE]-[YEAR]-[SEQ]</p>
      </div>
      <div className={styles.example} aria-label="Example code">
        {example.map(([text, color], i) => (
          <span key={i} className={styles.exampleItem}>
            {i > 0 && <span className={styles.dash}>–</span>}
            <span className={`${styles.codeChip} ${styles[color]}`}>{text}</span>
          </span>
        ))}
      </div>
      <p className={styles.formatNote}>
        YEAR is the file’s creation year. SEQ counts per category + purpose + year and is never reused.
      </p>
    </section>
  );
}

/* ---------------- Tabs ---------------- */

export function Tabs({ tabs, active, onChange }) {
  return (
    <div className={styles.tabs} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={active === t.key}
          className={`${styles.tab} ${active === t.key ? styles.tabOn : ""}`}
          onClick={() => onChange(t.key)}
        >
          {t.label}
          <span className={styles.count}>{t.count}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------------- Rules table ---------------- */

export function RulesTable({ rules = [], selectedId, onSelect, onToggle }) {
  return (
    <section className={styles.table} aria-label="Classification rules">
      <div className={`${styles.row} ${styles.head}`}>
        <span>Priority</span>
        <span>Pattern</span>
        <span>Match on</span>
        <span>Category</span>
        <span>Purpose</span>
        <span className={styles.center}>Active</span>
      </div>

      {rules.length === 0 ? (
        <p className={styles.empty}>No rules yet. Use Add rule to create the first one.</p>
      ) : (
        [...rules]
          .sort((a, b) => a.priority - b.priority)
          .map((r) => (
            <div
              key={r.id}
              className={`${styles.row} ${styles.item} ${r.id === selectedId ? styles.selected : ""}`}
              onClick={() => onSelect?.(r.id)}
            >
              <span>{r.priority}</span>
              <span className={styles.mono}>{r.pattern}</span>
              <span>{r.matchOn}</span>
              <span className={styles.strong}>{r.category}</span>
              <span className={styles.strong}>{r.purpose}</span>
              <span className={styles.center} onClick={(e) => e.stopPropagation()}>
                <Toggle on={r.active} label={`Rule ${r.priority} active`} onChange={() => onToggle?.(r.id)} />
              </span>
            </div>
          ))
      )}
    </section>
  );
}

/* ---------------- Add / edit rule panel ---------------- */

export function RulePanel({ rule, nextPriority, categories, purposes, onClose, onSave }) {
  const [pattern, setPattern] = useState(rule?.pattern ?? "");
  const [matchOn, setMatchOn] = useState(rule?.matchOn ?? "File name");
  const [category, setCategory] = useState(rule?.category ?? "");
  const [purpose, setPurpose] = useState(rule?.purpose ?? "");
  const [priority, setPriority] = useState(String(rule?.priority ?? nextPriority));
  const [active, setActive] = useState(rule?.active ?? true);

  const canSave = pattern.trim() && category && purpose && priority;

  function submit(e) {
    e.preventDefault();
    if (!canSave) return;
    onSave?.({
      pattern: pattern.trim(),
      matchOn,
      category,
      purpose,
      priority: Number(priority),
      active,
    });
  }

  return (
    <aside className={styles.panel} aria-label={rule ? "Edit rule" : "Add rule"}>
      <form onSubmit={submit} className={styles.panelForm}>
        <div className={styles.panelHead}>
          <h2>{rule ? "Edit rule" : "Add rule"}</h2>
          <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>×</button>
        </div>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Pattern <b className={styles.req}>*</b></span>
          <input
            className={styles.mono}
            value={pattern}
            placeholder="e.g. *Minutes*"
            onChange={(e) => setPattern(e.target.value)}
          />
        </label>

        <div className={styles.field}>
          <span className={styles.fieldLabel}>Match on <b className={styles.req}>*</b></span>
          <div className={styles.segment} role="radiogroup" aria-label="Match on">
            {["File name", "Folder path"].map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={matchOn === m}
                className={matchOn === m ? styles.segOn : ""}
                onClick={() => setMatchOn(m)}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.pair}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Category <b className={styles.req}>*</b></span>
            <span className={styles.selectWrap}>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Select</option>
                {categories.map((c) => (
                  <option key={c.code} value={c.code}>{label(c)}</option>
                ))}
              </select>
              <Chevron />
            </span>
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Purpose <b className={styles.req}>*</b></span>
            <span className={styles.selectWrap}>
              <select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                <option value="">Select</option>
                {purposes.map((p) => (
                  <option key={p.code} value={p.code}>{label(p)}</option>
                ))}
              </select>
              <Chevron />
            </span>
          </label>
        </div>

        <div className={styles.priorityRow}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Priority <b className={styles.req}>*</b></span>
            <input
              inputMode="numeric"
              className={styles.priority}
              value={priority}
              onChange={(e) => setPriority(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Active</span>
            <div className={styles.activeBox}>
              <Toggle on={active} label="Active" onChange={() => setActive((a) => !a)} />
            </div>
          </div>
        </div>

        {rule?.matchCount != null && (
          <p className={styles.match}>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m5 12.5 4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>
              Matches <b>{rule.matchCount}</b> files already in the Shared Drive.
            </span>
          </p>
        )}

        <p className={styles.help}>
          Rules run in priority order. Files no rule matches go to <b>Needs Classification</b>.
        </p>

        <div className={styles.panelBtns}>
          <button type="button" className={styles.cancelBtn} onClick={onClose}>Cancel</button>
          <button type="submit" className={styles.saveBtn} disabled={!canSave}>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m5 12.5 4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Save rule
          </button>
        </div>
      </form>
    </aside>
  );
}

/* ---------------- Simple list for the other tabs ---------------- */

export function SimpleList({ columns, rows = [], empty }) {
  const cols = { gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` };
  return (
    <section className={`${styles.table} ${styles.simple}`}>
      <div className={`${styles.row} ${styles.head}`} style={cols}>
        {columns.map(([, name]) => <span key={name}>{name}</span>)}
      </div>
      {rows.length === 0 ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        rows.map((r, i) => (
          <div key={i} className={styles.row} style={cols}>
            {columns.map(([key]) => <span key={key}>{r[key]}</span>)}
          </div>
        ))
      )}
    </section>
  );
}
