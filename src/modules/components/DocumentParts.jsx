"use client";

import { useState } from "react";
import styles from "@/Assets/css/DocumentParts.module.css";

export const DEFAULT_OPTIONS = {
  categories: [
    "ADM - Administrative",
    "EVT - Event",
    "FIN - Finance",
    "MED - Media",
    "SUB - Submission",
  ],
  purposes: [],
};

const DASH = "—";

function formatDate(value) {
  if (!value) return DASH;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return value; // already a display string
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/* ---------------- Header buttons ---------------- */

/** A link styled as a button. Without an href it shows as a disabled button. */
export function ActionLink({ href, primary, icon, download, children }) {
  const cls = `${styles.btn} ${primary ? styles.btnPrimary : ""}`;
  const arrow =
    icon === "download" ? (
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4v11M7 11l5 5 5-5M5 20h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ) : null;

  if (!href) {
    return (
      <button type="button" className={cls} disabled>
        {arrow}
        {children}
      </button>
    );
  }
  return (
    <a
      className={cls}
      href={href}
      {...(download ? { download: true } : { target: "_blank", rel: "noopener noreferrer" })}
    >
      {arrow}
      {children}
    </a>
  );
}

/* ---------------- File card ---------------- */

export function FileCard({ doc, onMore }) {
  const meta = doc
    ? [doc.folder, [doc.updated && `Updated ${doc.updated}`, doc.updatedBy && `by ${doc.updatedBy}`].filter(Boolean).join(" ")]
        .filter(Boolean)
        .join(" · ")
    : "Open a document from the Master List to see its details here.";

  return (
    <section className={styles.fileCard} aria-label="File">
      <span className={styles.fileIcon} aria-hidden="true">{doc?.type || "FILE"}</span>
      <div className={styles.fileText}>
        <p className={styles.fileName}>{doc ? doc.name : "No document selected"}</p>
        <p className={styles.fileMeta}>{meta}</p>
      </div>
      {doc?.status && <span className={styles.status}>{doc.status}</span>}
      <button type="button" className={styles.more} aria-label="More actions" disabled={!doc} onClick={onMore}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" fill="currentColor" />
          <circle cx="12" cy="12" r="1.8" fill="currentColor" />
          <circle cx="19" cy="12" r="1.8" fill="currentColor" />
        </svg>
      </button>
    </section>
  );
}

/* ---------------- Preview ---------------- */

export function Preview({ doc }) {
  const [zoom, setZoom] = useState(100);
  const step = (d) => setZoom((z) => Math.min(200, Math.max(50, z + d)));

  return (
    <section className={styles.preview} aria-label="Preview">
      <div className={styles.previewBar}>
        <span>Page 1 of {doc?.pages ?? DASH}</span>
        <div className={styles.zoom}>
          <button type="button" aria-label="Zoom out" onClick={() => step(-25)} disabled={!doc}>–</button>
          <span>{zoom}%</span>
          <button type="button" aria-label="Zoom in" onClick={() => step(25)} disabled={!doc}>+</button>
        </div>
      </div>

      <div className={styles.stage}>
        <div className={styles.sheet} style={{ width: `${Math.min(zoom, 100)}%`, minHeight: `${zoom * 4.4}px` }}>
          {doc?.previewUrl ? (
            <iframe title="Document preview" src={doc.previewUrl} className={styles.frame} />
          ) : (
            <p className={styles.noPreview}>{doc ? "No preview available." : "Nothing to preview yet."}</p>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Information (view mode) ---------------- */

export function InfoPanel({ doc }) {
  const rows = [
    ["Code", doc?.code],
    ["Category", doc?.category],
    ["Purpose", doc?.purpose],
    ["Document Date", doc && formatDate(doc.documentDate)],
    ["Upload Date", doc?.uploadDate],
    ["File size", doc?.fileSize],
    ["Current version", doc?.version],
  ];

  return (
    <section className={styles.card} aria-label="Document information">
      <h2 className={styles.cardTitle}>Document information</h2>

      <dl className={styles.rows}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || DASH}</dd>
          </div>
        ))}
        <div>
          <dt>Record</dt>
          <dd>
            {doc?.record ? (
              <span className={`${styles.record} ${doc.record === "Complete" ? styles.complete : styles.incomplete}`}>
                {doc.record}
              </span>
            ) : (
              DASH
            )}
          </dd>
        </div>
        <div>
          <dt>Drive Folder</dt>
          <dd>{doc?.driveFolder || DASH}</dd>
        </div>
      </dl>

      <h3 className={styles.descTitle}>Description</h3>
      <p className={styles.desc}>{doc?.description || "No description yet."}</p>
    </section>
  );
}

/* ---------------- Information (edit mode) ---------------- */

function withCurrent(list, current) {
  return current && !list.includes(current) ? [current, ...list] : list;
}

export function EditPanel({ doc, categories, purposes, onCancel, onSave }) {
  const [title, setTitle] = useState(doc?.name ?? "");
  const [description, setDescription] = useState(doc?.description ?? "");
  const [category, setCategory] = useState(doc?.category ?? "");
  const [purpose, setPurpose] = useState(doc?.purpose ?? "");
  const [documentDate, setDocumentDate] = useState(doc?.documentDate ?? "");

  const canSave = title.trim().length > 0;

  function submit(e) {
    e.preventDefault();
    if (!canSave) return;
    onSave?.({ title: title.trim(), description, category, purpose, documentDate });
  }

  return (
    <form className={`${styles.card} ${styles.editCard}`} onSubmit={submit} aria-label="Edit document information">
      <div className={styles.editHead}>
        <h2 className={styles.cardTitle}>Document information</h2>
        <span className={styles.editing}>Editing</span>
      </div>

      <label className={styles.field}>
        <span>Code</span>
        <input className={styles.fill} value={doc?.code ?? ""} readOnly aria-readonly="true" />
      </label>

      <label className={styles.field}>
        <span>Title</span>
        <input
          className={`${styles.fill} ${styles.strong}`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>

      <label className={styles.field}>
        <span>Description</span>
        <textarea
          className={styles.fill}
          rows={5}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>

      <div className={styles.pair}>
        <label className={styles.field}>
          <span>Category</span>
          <select className={styles.fill} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Select</option>
            {withCurrent(categories, doc?.category).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Purpose</span>
          <select className={styles.fill} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
            <option value="">Select</option>
            {withCurrent(purposes, doc?.purpose).map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>

      <label className={styles.field}>
        <span>Document Date</span>
        <input
          type="date"
          className={styles.dateInput}
          value={documentDate}
          onChange={(e) => setDocumentDate(e.target.value)}
        />
      </label>

      <div className={styles.editBtns}>
        <button type="button" className={styles.btn} onClick={onCancel}>Cancel</button>
        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={!canSave}>
          Save Changes
        </button>
      </div>
    </form>
  );
}

/* ---------------- Latest changes ---------------- */

export function Changes({ changes = [] }) {
  return (
    <section className={styles.card} aria-label="Latest changes">
      <h2 className={`${styles.cardTitle} ${styles.changesTitle}`}>Latest Changes</h2>
      {changes.length === 0 ? (
        <p className={styles.noChanges}>No changes yet.</p>
      ) : (
        <ul className={styles.timeline}>
          {changes.map((c) => (
            <li key={c.id}>
              <span className={`${styles.dot} ${styles[c.color] || styles.teal}`} aria-hidden="true" />
              <div>
                <p className={styles.changeTitle}>{c.title}</p>
                <p className={styles.changeMeta}>
                  {c.by} · {c.date}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
