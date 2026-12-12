"use client";

import { useState } from "react";
import AppShell from "../components/AppShell";
import Status from "../components/Status";
import { PageHeader } from "../components/DashboardWidgets";
import { api, formatDate, formatDateTime, useApi } from "../lib/api";
import styles from "@/Assets/css/StaffDashboard.module.css";
import AdminDashboard from "./admindashboard/AdminDashboard";
import StaffDashboard from "./staffdashboard/StaffDashboard";
import ViewerDashboard from "./viewerdashboard/ViewerDashboard";

export default function Dashboard({ role, user, onNavigate }) {
  const { data, error, loading, reload } = useApi("/api/dashboard");
  const [busy, setBusy] = useState(false);
  const [syncError, setSyncError] = useState(null);
  const canReview = role !== "viewer";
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

  const sync = data?.sync;
  const last = sync?.lastRun;
  const next =
    sync?.lastSyncedAt && sync.pollIntervalMinutes
      ? new Date(new Date(sync.lastSyncedAt).getTime() + sync.pollIntervalMinutes * 60_000)
      : null;
  const syncCard = sync && {
    status: sync.running
      ? "Running"
      : sync.connection === "needs_reconnect"
        ? "Needs reconnection"
        : last?.status === "failed"
          ? "Last run failed"
          : last
            ? "Up to date"
            : "Not synced",
    lastSync: formatDateTime(sync.lastSyncedAt),
    changes: last ? `${last.files_added} added · ${last.files_updated} updated` : null,
    removed: last ? last.files_removed : null,
    nextSync: next ? formatDateTime(next < new Date() ? new Date() : next) : null,
    message: syncError || (last?.status === "failed" ? last.error_message : last?.warning),
  };

  const recentReports = (data?.recentReports ?? []).map((r) => ({
    id: r.id,
    code: r.documents?.document_code ?? "—",
    title: r.title,
    template: r.report_templates?.name,
    date: formatDate(r.generated_at),
    onOpen: r.document_id ? go("document", { id: r.document_id }) : undefined,
  }));

  const View = role === "admin" ? AdminDashboard : role === "viewer" ? ViewerDashboard : StaffDashboard;

  return (
    <AppShell role={role} user={user} active="dashboard" section="Find Documents" page="Dashboard" onNavigate={onNavigate}>
      <div className={styles.page}>
        <PageHeader onGenerate={canReview ? go("generate") : undefined} />
        <Status loading={loading && !data} error={error} onRetry={reload}>
          {data && (
            <View
              data={data}
              syncCard={syncCard}
              busy={busy || sync.running}
              onSyncNow={syncNow}
              recentReports={recentReports}
              onNavigate={onNavigate}
            />
          )}
        </Status>
      </div>
    </AppShell>
  );
}
