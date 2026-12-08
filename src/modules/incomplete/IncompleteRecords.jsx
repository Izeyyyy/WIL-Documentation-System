"use client";

import { useState } from "react";
import AppShell from "../components/AppShell";
import Status from "../components/Status";
import { Filters, RecordsTable, AllCompleteBanner, WarningIcon } from "../components/IncompleteParts";
import { query, useApi } from "../lib/api";
import styles from "@/Assets/css/IncompleteParts.module.css";

const FIELDS = { title: "Title", description: "Description", document_date: "Document date" };
const STATUSES = { provisional: "Provisional", confirmed: "Confirmed" };
const byLabel = (map, label) => Object.keys(map).find((k) => map[k] === label) ?? "";

/** UC-2.4 Review Incomplete Records. */
export default function IncompleteRecords({ role, user, params = {}, onNavigate }) {
  const [filters, setFilters] = useState({ category: params.category ?? "", missing: "", status: "", search: "" });
  const [page, setPage] = useState(1);
  const categories = useApi("/api/reference-codes/categories");
  const { data, error, loading, reload } = useApi(
    `/api/documents/incomplete${query({
      category: filters.category.split(" ")[0],
      missing: byLabel(FIELDS, filters.missing),
      status: byLabel(STATUSES, filters.status),
      search: filters.search,
      page,
    })}`
  );

  const rows = (data?.rows ?? []).map((r) => ({
    id: r.id, code: r.document_code, title: r.title || "—", category: r.category_code,
    missing: r.missing_fields.map((f) => FIELDS[f] ?? f), status: STATUSES[r.code_status],
  }));
  const options = {
    categories: (categories.data ?? []).map((c) => `${c.code} – ${c.name}`),
    missingFields: Object.values(FIELDS),
    codeStatuses: Object.values(STATUSES),
  };
  const filtered = Object.values(filters).some(Boolean);
  // The filter may hold a bare code (from a dashboard link) or the select's "EVT – Name" label.
  const categoryLabel = options.categories.find((c) => c.split(" ")[0] === filters.category.split(" ")[0]) ?? "";

  return (
    <AppShell role={role} user={user} active="incomplete" section="Register Documents" page="Incomplete Records" onNavigate={onNavigate}>
      <div className={styles.page}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Incomplete Records</h1>
            <p className={styles.subtitle}>
              Registered documents with missing details. Fix them so they show up correctly in search and reports.
            </p>
          </div>
          <span className={styles.badge}>
            <WarningIcon /> {data?.total ?? 0} incomplete records
          </span>
        </div>

        <Filters
          values={{ ...filters, category: filters.category ? categoryLabel : "" }}
          options={options}
          onChange={(name, value) => { setFilters((f) => ({ ...f, [name]: value })); setPage(1); }}
        />

        <Status loading={loading && !data} error={error} onRetry={reload}>
          {rows.length === 0 ? (
            filtered ? <p className={styles.subtitle}>No incomplete records match these filters.</p> : <AllCompleteBanner />
          ) : (
            <RecordsTable
              rows={rows}
              total={data.total}
              page={page}
              pageSize={data.pageSize}
              onFix={(r) => onNavigate("document", { id: r.id, tab: "edit" })}
              onPrevious={() => setPage((p) => p - 1)}
              onNext={() => setPage((p) => p + 1)}
            />
          )}
        </Status>
      </div>
    </AppShell>
  );
}
