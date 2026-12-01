"use client";

import { useState } from "react";
import AppShell from "../components/AppShell";
import Status from "../components/Status";
import { PageHeader, StatCards, CategoryChart, PurposeChart, SyncStatus, RecentReports } from "../components/DashboardWidgets";
import { api, formatDate, formatDateTime, useApi } from "../lib/api";
import styles from "@/Assets/css/StaffDashboard.module.css";

/** UC-3.3 View Dashboard. Counts are live; every element opens a filtered list. */
export default function Dashboard({ role, user, onNavigate }) {
  const { data, error, loading, reload } = useApi("/api/dashboard");
  const [busy, setBusy] = useState(false);
  const [syncError, setSyncError] = useState(null);
  const reviewer = role !== "viewer";
  const go = (page, params) => () => onNavigate(page, params);

  async function syncNow() {
    setBusy(true);
    setSyncError(null);
    try {
      await api("/api/sync", { method: "POST", body: {} });
      setTimeout(reload, 4000);
    } catch (e) {
      setSyncError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const s = data?.stats;
  const stats = s && [
    { label: "Total documents", value: s.totalDocuments, onClick: go("masterlist") },
    ...(reviewer
      ? [
          { label: "Needs classification", value: s.needsClassification, onClick: go("review", { tab: "needs" }) },
          { label: "Provisional codes", value: s.provisionalCodes, onClick: go("masterlist", { codeStatus: "provisional" }) },
          { label: "Incomplete records", value: s.incompleteRecords, onClick: go("incomplete") },
          { label: "Reports this month", value: s.reportsThisMonth, onClick: go("generate") },
        ]
      : []),
  ];

  const sync = data?.sync;
  const last = sync?.lastRun;
  const next = sync?.lastSyncedAt && sync.pollIntervalMinutes
    ? new Date(new Date(sync.lastSyncedAt).getTime() + sync.pollIntervalMinutes * 60_000)
    : null;
  const syncCard = sync && {
    status: sync.running ? "Running" : sync.connection === "needs_reconnect" ? "Needs reconnection" : last?.status === "failed" ? "Last run failed" : last ? "Up to date" : "Not synced",
    lastSync: formatDateTime(sync.lastSyncedAt),
    changes: last ? `${last.files_added} added · ${last.files_updated} updated` : null,
    removed: last ? last.files_removed : null,
    nextSync: next ? formatDateTime(next < new Date() ? new Date() : next) : null,
    message: syncError || (last?.status === "failed" ? last.error_message : last?.warning),
  };

  return (
    <AppShell role={role} user={user} active="dashboard" section="Find Documents" page="Dashboard" onNavigate={onNavigate}>
      <div className={styles.page}>
        <PageHeader onGenerate={reviewer ? go("generate") : undefined} />
        <Status loading={loading && !data} error={error} onRetry={reload}>
          {data && (
            <>
              <StatCards stats={stats} />
              <div className={styles.chartRow}>
                <CategoryChart
                  items={data.categories.map((c) => ({ label: c.code, title: c.name, value: c.total }))}
                  onSelect={(code) => onNavigate("masterlist", { category: code })}
                />
                <PurposeChart
                  items={data.purposes.map((p) => ({ label: p.code, title: p.name, value: p.total }))}
                  onSelect={(code) => onNavigate("masterlist", { purpose: code })}
                />
                <SyncStatus
                  sync={syncCard}
                  busy={busy || sync.running}
                  onSyncNow={reviewer ? syncNow : undefined}
                  onOpen={go("masterlist", { includeRemoved: "true" })}
                />
              </div>
              {reviewer && (
                <RecentReports
                  rows={data.recentReports.map((r) => ({
                    id: r.id,
                    code: r.documents?.document_code ?? "—",
                    title: r.title,
                    template: r.report_templates?.name,
                    date: formatDate(r.generated_at),
                    onOpen: r.document_id ? go("document", { id: r.document_id }) : undefined,
                  }))}
                />
              )}
            </>
          )}
        </Status>
      </div>
    </AppShell>
  );
}
