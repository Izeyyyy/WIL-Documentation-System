"use client";

import { useState } from "react";
import AppShell from "../components/AppShell";
import Status from "../components/Status";
import { downloadCsv, formatDate, query, useApi } from "../lib/api";
import styles from "@/Assets/css/Admin.module.css";

const FILTER_KEYS = ["q", "category", "purpose", "codeStatus", "recordStatus", "includeRemoved", "docFrom", "docTo", "regFrom", "regTo"];
const COLUMNS = [
  ["document_code", "Code"], ["title", "Title"], ["category_code", "Category"], ["purpose_code", "Purpose"],
  ["document_date", "Document date"], ["registered_at", "Registered"],
];

/** UC-3.1 Search and Filter (Masterlist). `params` carries filters from dashboard links. */
export default function MasterList({ role, user, params = {}, onNavigate }) {
  const initial = Object.fromEntries(FILTER_KEYS.map((k) => [k, params[k] ?? ""]));
  const [filters, setFilters] = useState(initial);
  const [search, setSearch] = useState(initial.q);
  const [sort, setSort] = useState({ sort: "registered_at", dir: "desc" });
  const [page, setPage] = useState(1);
  const [exportError, setExportError] = useState(null);
  const categories = useApi("/api/reference-codes/categories");
  const purposes = useApi("/api/reference-codes/purposes");
  const qs = query({ ...filters, ...sort, page });
  const { data, error, loading, reload } = useApi(`/api/documents${qs}`);
  const canExport = role === "admin" || role === "staff";

  const set = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const sortBy = (column) => {
    setSort((s) => ({ sort: column, dir: s.sort === column && s.dir === "asc" ? "desc" : "asc" }));
    setPage(1);
  };

  async function exportCsv() {
    setExportError(null);
    try {
      await downloadCsv(`/api/documents/export${query({ ...filters, ...sort })}`, `masterlist-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e) {
      setExportError(e.message);
    }
  }

  const rows = data?.rows ?? [];
  const p = data?.pagination;
  const filtered = Object.values(filters).some(Boolean);

  return (
    <AppShell role={role} user={user} active="masterlist" section="Find Documents" page="Masterlist" onNavigate={onNavigate}>
      <div className={styles.page}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Masterlist</h1>
            <p className={styles.subtitle}>Every registered WIL document. Search by code, title or keyword, then open it in Google Drive.</p>
          </div>
          {canExport && <button type="button" className={styles.btnPrimary} onClick={exportCsv}>Export CSV</button>}
        </div>

        <form className={styles.card} onSubmit={(e) => { e.preventDefault(); set("q", search.trim()); }}>
          <div className={styles.formRow}>
            <label className={styles.field} style={{ gridColumn: "span 2" }}>
              Search
              <input type="search" placeholder="Code (e.g. WIL-EVT-A2), title or keyword" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <button type="submit" className={styles.btnPrimary}>Search</button>
          </div>
          <div className={styles.formRow} style={{ marginTop: 12 }}>
            <label className={styles.field}>
              Category
              <select value={filters.category} onChange={(e) => set("category", e.target.value)}>
                <option value="">All</option>
                {(categories.data ?? []).map((c) => <option key={c.code} value={c.code}>{c.code} – {c.name}</option>)}
              </select>
            </label>
            <label className={styles.field}>
              Purpose
              <select value={filters.purpose} onChange={(e) => set("purpose", e.target.value)}>
                <option value="">All</option>
                {(purposes.data ?? []).map((x) => <option key={x.code} value={x.code}>{x.code} – {x.name}</option>)}
              </select>
            </label>
            <label className={styles.field}>
              Code status
              <select value={filters.codeStatus} onChange={(e) => set("codeStatus", e.target.value)}>
                <option value="">All</option><option value="confirmed">Confirmed</option><option value="provisional">Provisional</option>
              </select>
            </label>
            <label className={styles.field}>
              Record
              <select value={filters.recordStatus} onChange={(e) => set("recordStatus", e.target.value)}>
                <option value="">All</option><option value="complete">Complete</option><option value="incomplete">Incomplete</option>
              </select>
            </label>
            <label className={styles.checkbox}>
              <input type="checkbox" checked={filters.includeRemoved === "true"} onChange={(e) => set("includeRemoved", e.target.checked ? "true" : "")} />
              Include files removed from Drive
            </label>
          </div>
          <div className={styles.formRow} style={{ marginTop: 12 }}>
            <label className={styles.field}>Document date from<input type="date" value={filters.docFrom} onChange={(e) => set("docFrom", e.target.value)} /></label>
            <label className={styles.field}>Document date to<input type="date" value={filters.docTo} onChange={(e) => set("docTo", e.target.value)} /></label>
            <label className={styles.field}>Registered from<input type="date" value={filters.regFrom} onChange={(e) => set("regFrom", e.target.value)} /></label>
            <label className={styles.field}>Registered to<input type="date" value={filters.regTo} onChange={(e) => set("regTo", e.target.value)} /></label>
            <button type="button" className={styles.btn} onClick={() => { setFilters(Object.fromEntries(FILTER_KEYS.map((k) => [k, ""]))); setSearch(""); setPage(1); }}>
              Clear
            </button>
          </div>
        </form>

        {exportError && <div className={styles.error} role="alert">{exportError}</div>}

        <Status loading={loading && !data} error={error} onRetry={reload} empty={rows.length === 0}
          emptyText={filtered ? "No documents match your search. Try fewer filters or another keyword." : "No registered documents yet."}>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  {COLUMNS.map(([key, label]) => (
                    <th key={key} aria-sort={sort.sort === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                      <button type="button" className={styles.linkBtn} style={{ color: "inherit", textDecoration: "none" }} onClick={() => sortBy(key)}>
                        {label}{sort.sort === key ? (sort.dir === "asc" ? " ▲" : " ▼") : ""}
                      </button>
                    </th>
                  ))}
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={styles.clickable} tabIndex={0}
                    onClick={() => onNavigate("document", { id: r.id })}
                    onKeyDown={(e) => e.key === "Enter" && onNavigate("document", { id: r.id })}>
                    <td className={styles.mono}>{r.document_code}</td>
                    <td>{r.title || r.file_name}</td>
                    <td>{r.category_code}</td>
                    <td>{r.purpose_code}</td>
                    <td>{formatDate(r.document_date)}</td>
                    <td>{formatDate(r.registered_at)}</td>
                    <td>
                      <span className={`${styles.pill} ${r.code_status === "confirmed" ? styles.pillOk : styles.pillWarn}`}>
                        {r.code_status === "confirmed" ? "Confirmed" : "Provisional"}
                      </span>{" "}
                      {r.record_status === "incomplete" && <span className={`${styles.pill} ${styles.pillWarn}`}>Incomplete</span>}{" "}
                      {r.registration_status === "removed" && <span className={`${styles.pill} ${styles.pillBad}`}>Removed</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {p && (
            <div className={styles.pager}>
              <span>Showing {(p.page - 1) * 25 + 1}–{(p.page - 1) * 25 + rows.length} of {p.totalCount}</span>
              <span className={styles.pagerBtns}>
                <button type="button" className={styles.btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                <button type="button" className={styles.btn} disabled={page >= p.totalPages} onClick={() => setPage(page + 1)}>Next</button>
              </span>
            </div>
          )}
        </Status>
      </div>
    </AppShell>
  );
}
