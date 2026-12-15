"use client";

import { useMemo, useState } from "react";
import styles from "@/Assets/css/TemplateParts.module.css";

export const REPORT_TYPES = {
  event_accomplishment: "Event accomplishment report",
  terminal_report: "Terminal report",
  program_summary: "Program summary",
};
const SOURCES = { user_input: "User input", document: "Related document", system: "System" };
const SOURCE_KEYS = {
  document: { document_code: "Document code", title: "Title", description: "Description", document_date: "Document date", category_code: "Category", purpose_code: "Purpose" },
  system: { today: "Today's date", prepared_by: "Prepared by (current user)", report_code: "This report's code" },
};
const DATA_TYPES = { text: "Text", date: "Date", number: "Number" };

function Chevron() {
  return (
    <svg className={styles.chev} width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/* ---------------- Left card: list of templates ---------------- */

/**
 * templates: [{ id, name, type, typeKey, date, placeholders, status }]
 *   typeKey = key of REPORT_TYPES (used by the filter), date = any Date-parsable value (used by the sort)
 * selectedId null = a new, unsaved template
 */
export function TemplateList({ templates = [], selectedId, onSelect }) {
  const isNew = selectedId == null;
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest"); // "newest" | "oldest"
  const [typeFilter, setTypeFilter] = useState("all");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const time = (t) => {
      const v = Date.parse(t.date);
      return Number.isNaN(v) ? 0 : v;
    };

    return templates
      .filter((t) => typeFilter === "all" || t.typeKey === typeFilter)
      .filter((t) => !q || t.name?.toLowerCase().includes(q))
      .sort((a, b) => (sort === "oldest" ? time(a) - time(b) : time(b) - time(a)));
  }, [templates, query, sort, typeFilter]);

  const filtering = query.trim() !== "" || typeFilter !== "all";

  return (
    <section className={styles.listCard} aria-label="Templates">
      <h2 className={styles.listTitle}>Templates ({templates.length})</h2>

      <div className={styles.toolbar}>
        <label className={styles.search}>
          <SearchIcon />
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search templates..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search templates"
          />
        </label>

        <div className={styles.filters}>
          <select className={styles.filterSelect} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by date">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>

          <select className={styles.filterSelect} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by report type">
            <option value="all">All types</option>
            {Object.entries(REPORT_TYPES).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </div>

        {filtering && (
          <p className={styles.resultCount}>
            Showing {visible.length} of {templates.length}
          </p>
        )}
      </div>

      <ul className={styles.list}>
        {isNew && (
          <li>
            <div className={`${styles.item} ${styles.itemOn} ${styles.itemDraft}`}>
              <span className={styles.itemTop}>
                <span className={styles.itemName}>New template</span>
                <span className={`${styles.chip} ${styles.chipDraft}`}>Draft</span>
              </span>
              <span className={styles.itemMeta}>Not saved yet</span>
            </div>
          </li>
        )}

        {visible.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className={`${styles.item} ${t.id === selectedId ? styles.itemOn : ""}`}
              onClick={() => onSelect?.(t.id)}
              aria-current={t.id === selectedId ? "true" : undefined}
            >
              <span className={styles.itemTop}>
                <span className={styles.itemName}>{t.name}</span>
                <span className={`${styles.chip} ${t.status === "Active" ? styles.chipActive : styles.chipDraft}`}>
                  {t.status}
                </span>
              </span>
              <span className={styles.itemMeta}>
                {t.type} · {t.placeholders} placeholders
              </span>
            </button>
          </li>
        ))}

        {templates.length > 0 && visible.length === 0 && (
          <li><p className={styles.empty}>No templates match your search</p></li>
        )}
      </ul>
    </section>
  );
}

/* ---------------- Right card: add / edit a template ---------------- */

function SelectField({ label, required, options, emptyLabel = "—", value, onChange, className }) {
  return (
    <label className={`${styles.field} ${className || ""}`}>
      <span className={styles.label}>
        {label} {required && <b className={styles.req}>*</b>}
      </span>
      <span className={styles.selectWrap}>
        <select value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
          <option value="">{emptyLabel}</option>
          {Object.entries(options).map(([v, text]) => (
            <option key={v} value={v}>{text}</option>
          ))}
        </select>
        <Chevron />
      </span>
    </label>
  );
}

/**
 * initial: { google_doc, name, report_type, output_folder, category_code, purpose_code, fields }
 * categories / purposes: { CODE: "CODE – Name" }
 * onScan(doc) -> Promise<{ title, fields }>; onSave({ ...values, fields }) -> Promise
 */
export function TemplateForm({ initial = {}, categories = {}, purposes = {}, isNew = true, busy, onScan, onCancel, onSave }) {
  const [values, setValues] = useState({
    google_doc: "", name: "", report_type: "", output_folder: "", category_code: "", purpose_code: "", ...initial,
  });
  const [rows, setRows] = useState(initial.fields ?? []);
  const set = (key) => (value) => setValues((v) => ({ ...v, [key]: value }));
  const setRow = (index, patch) => setRows((r) => r.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const canSave = rows.length > 0 && ["google_doc", "name", "report_type", "output_folder", "category_code"].every((k) => String(values[k] ?? "").trim());

  async function scan() {
    const result = await onScan?.(values.google_doc);
    if (!result) return;
    // Keep the settings of placeholders that were already mapped.
    setRows(result.fields.map((f) => rows.find((r) => r.placeholder === f.placeholder) ?? f));
    if (!values.name) setValues((v) => ({ ...v, name: result.title }));
  }

  return (
    <section className={styles.formCard} aria-label={isNew ? "Add template" : "Edit template"}>
      <h2 className={styles.formTitle}>{isNew ? "Add template" : "Edit template"}</h2>

      <div className={styles.form}>
        <div className={styles.docRow}>
          <label className={styles.field}>
            <span className={styles.label}>Google Doc template (URL or ID) <b className={styles.req}>*</b></span>
            <input type="text" value={values.google_doc} onChange={(e) => set("google_doc")(e.target.value)} placeholder="https://docs.google.com/document/d/…" />
          </label>
          <button type="button" className={styles.driveBtn} disabled={busy || !values.google_doc.trim()} onClick={scan}>
            {rows.length ? "Rescan template" : "Scan placeholders"}
          </button>
        </div>

        <div className={styles.twoCols}>
          <label className={styles.field}>
            <span className={styles.label}>Template name <b className={styles.req}>*</b></span>
            <input type="text" value={values.name} onChange={(e) => set("name")(e.target.value)} />
          </label>
          <SelectField label="Report type" required options={REPORT_TYPES} value={values.report_type} onChange={set("report_type")} />
        </div>

        <div className={styles.threeCols}>
          <label className={styles.field}>
            <span className={styles.label}>Output folder (URL or ID) <b className={styles.req}>*</b></span>
            <input type="text" value={values.output_folder} onChange={(e) => set("output_folder")(e.target.value)} placeholder="A folder inside the Shared Drive" />
          </label>
          <SelectField label="Default category" required options={categories} value={values.category_code} onChange={set("category_code")} />
          <SelectField label="Default purpose" options={purposes} emptyLabel="Chosen when generating" value={values.purpose_code} onChange={set("purpose_code")} />
        </div>
      </div>

      <div className={styles.phHead}>
        <h3>
          Placeholders found in the template <span className={styles.found}>{rows.length} found</span>
        </h3>
      </div>

      <div className={styles.table}>
        <div className={`${styles.tRow} ${styles.tHead}`}>
          <span>Placeholder in the Doc</span>
          <span>Label shown to users</span>
          <span>Value comes from</span>
          <span>Data type</span>
          <span>Required</span>
        </div>

        {rows.length === 0 ? (
          <p className={styles.empty}>No placeholders yet. Enter the Google Doc and scan it.</p>
        ) : (
          rows.map((r, i) => (
            <div key={r.placeholder} className={styles.tRow}>
              <span className={styles.token}>{`{{${r.placeholder}}}`}</span>
              <input aria-label={`Label for ${r.placeholder}`} value={r.label} onChange={(e) => setRow(i, { label: e.target.value })} />
              <span className={styles.selectWrap} style={{ display: "flex", gap: 6 }}>
                <select aria-label={`Source for ${r.placeholder}`} value={r.source}
                  onChange={(e) => setRow(i, { source: e.target.value, source_key: e.target.value === "user_input" ? null : Object.keys(SOURCE_KEYS[e.target.value])[0] })}>
                  {Object.entries(SOURCES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
                {r.source !== "user_input" && (
                  <select aria-label={`Value for ${r.placeholder}`} value={r.source_key ?? ""} onChange={(e) => setRow(i, { source_key: e.target.value })}>
                    {Object.entries(SOURCE_KEYS[r.source]).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                )}
              </span>
              <select aria-label={`Data type for ${r.placeholder}`} value={r.data_type} onChange={(e) => setRow(i, { data_type: e.target.value })}>
                {Object.entries(DATA_TYPES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
              <label className={styles.label}>
                <input type="checkbox" checked={r.is_required} disabled={r.source === "system"} onChange={(e) => setRow(i, { is_required: e.target.checked })} />{" "}
                {r.source === "system" ? "Automatic" : r.is_required ? "Required" : "Optional"}
              </label>
            </div>
          ))
        )}
      </div>

      <div className={styles.footer}>
        <p>Placeholders are written as {"{{name}}"} inside the Google Doc. Repeating table rows are not supported.</p>
        <div className={styles.footerBtns}>
          <button type="button" className={styles.cancelBtn} onClick={() => onCancel?.()}>Cancel</button>
          <button type="button" className={styles.saveBtn} disabled={!canSave || busy} onClick={() => onSave?.({ ...values, purpose_code: values.purpose_code || null, fields: rows })}>
            {busy ? "Saving…" : "Save template"}
          </button>
        </div>
      </div>
    </section>
  );
}