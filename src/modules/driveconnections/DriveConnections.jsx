"use client";

import { useEffect, useState } from "react";
import Sidebar from "../components/Sidebard";
import TopBar from "../components/TopBar";
import Status from "../components/Status";
import { ConnectionCard, SyncHistory, INTERVALS } from "../components/DriveParts";
import { api, formatDateTime, useApi } from "../lib/api";
import shell from "@/Assets/css/Dashboard.module.css";
import admin from "@/Assets/css/Admin.module.css";
import styles from "@/Assets/css/DriveConnection.module.css";

// The UI's interval labels (same order as INTERVALS) and the minutes the API stores.
const MINUTES = [5, 15, 30, 60, 360, 1440];
const toLabel = (minutes) => INTERVALS[MINUTES.indexOf(minutes)] ?? `Every ${minutes} minutes`;
const toMinutes = (label) => MINUTES[INTERVALS.indexOf(label)] ?? 15;
const MODE = { shared_drive: "Shared Drive", folder: "Folder (development mode)" };
const RUN_STATUS = { running: "Running", succeeded: "Succeeded", failed: "Failed" };

/** UC-1.5 Configure Shared Drive Connection (Administrator only), with scan progress and run history. */
export default function DriveConnection({ role = "admin", user = {}, params = {}, onNavigate = () => {} }) {
  const config = useApi("/api/drive-config");
  const runs = useApi("/api/sync");
  // The Google OAuth callback returns to /?view=drive&drive=connected or &drive_error=...
  const [message, setMessage] = useState(
    params.drive === "connected" ? { ok: true, text: "Google account connected. Now enter the Shared Drive or folder and save." }
      : params.drive_error ? { ok: false, text: String(params.drive_error) } : null
  );

  const cfg = config.data;
  const running = (runs.data ?? []).some((r) => r.status === "running");

  // Poll run progress while a scan or sync is running.
  const reloadRuns = runs.reload;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(reloadRuns, 3000);
    return () => clearInterval(timer);
  }, [running, reloadRuns]);

  async function act(fn) {
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage({ ok: false, text: e.message });
    }
  }

  // A full-page navigation to an API route that redirects to Google; the flow comes back to ?view=drive.
  const connect = () => window.location.assign(new URL("/api/google/connect", window.location.origin).href);

  async function test(values) {
    try {
      const t = await api("/api/drive-config/test", { method: "POST", body: { root: values.driveUrl } });
      return { ok: true, message: `${t.name} · ${MODE[t.mode] ?? t.mode} · ${t.fileCount} files found` };
    } catch (e) {
      return { ok: false, message: e.message };
    }
  }

  const save = (values) =>
    act(async () => {
      const body = { root: values.driveUrl, poll_interval_minutes: toMinutes(values.interval), excluded_folders: values.excluded };
      let result;
      try {
        result = await api("/api/drive-config", { method: "PUT", body });
      } catch (e) {
        if (!/Confirm to continue/.test(e.message) || !window.confirm(e.message)) throw e;
        result = await api("/api/drive-config", { method: "PUT", body: { ...body, confirm_change: true } });
      }
      config.reload();
      runs.reload();
      setMessage(result.scan?.error
        ? { ok: false, text: `Settings saved, but the initial scan did not start: ${result.scan.error}` }
        : { ok: true, text: "Settings saved. The initial scan is running; progress is shown in Sync history." });
    });

  const syncNow = () =>
    act(async () => {
      await api("/api/sync", { method: "POST", body: { full: false } });
      runs.reload();
    });

  const history = (runs.data ?? []).map((r) => ({
    id: r.id,
    time: formatDateTime(r.started_at),
    status: r.trigger === "initial" && r.status !== "failed" ? "Initial scan" : RUN_STATUS[r.status] ?? r.status,
    added: r.files_added,
    updated: r.files_updated,
    removed: r.files_removed,
  }));
  const last = history[0];
  const next = cfg?.last_synced_at && cfg?.poll_interval_minutes
    ? formatDateTime(new Date(new Date(cfg.last_synced_at).getTime() + cfg.poll_interval_minutes * 60_000).toISOString())
    : null;

  return (
    <div className={shell.shell}>
      <Sidebar role={role} active="drive" user={user} onNavigate={onNavigate} />

      <div className={shell.main}>
        <TopBar section="Administration" page="Drive Connection" user={user} />
        <main className={shell.content}>
          <div className={styles.page}>
            <h1 className={styles.title}>Drive Connection</h1>
            <p className={styles.subtitle}>
              Connect the WIL Shared Drive and control how often the system checks it for changes.
            </p>

            {message && <div className={message.ok ? admin.success : admin.error} role="status">{message.text}</div>}
            {cfg?.status === "needs_reconnect" && (
              <div className={admin.error} role="alert">
                Google access expired or was revoked, so syncing has stopped. Click Reconnect and allow access again.
              </div>
            )}

            <Status loading={config.loading && !config.data} error={config.error} onRetry={config.reload}>
              <div className={styles.columns}>
                <ConnectionCard
                  key={cfg?.updated_at ?? "new"}
                  account={{ connected: Boolean(cfg?.google_connected), email: cfg?.google_account_email }}
                  settings={{
                    driveUrl: cfg?.root_id ?? "",
                    interval: toLabel(cfg?.poll_interval_minutes ?? 15),
                    excluded: cfg?.excluded_folder_ids ?? [],
                  }}
                  onConnect={connect}
                  onTest={test}
                  onSave={save}
                />
                <SyncHistory
                  connected={cfg?.status === "connected" && !running}
                  sync={{ last: last && { time: last.time, status: last.status }, next, history }}
                  onSyncNow={syncNow}
                />
              </div>
            </Status>
            {runs.error && <div className={admin.error} role="alert">{runs.error}</div>}
          </div>
        </main>
      </div>
    </div>
  );
}
