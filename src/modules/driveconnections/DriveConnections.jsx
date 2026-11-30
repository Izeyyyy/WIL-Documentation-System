"use client";

import { useEffect, useState } from "react";
import AppShell from "../components/AppShell";
import Status from "../components/Status";
import { api, formatDateTime, useApi } from "../lib/api";
import styles from "@/Assets/css/Admin.module.css";

const STATUS = {
  not_connected: ["Not connected", styles.pillBad],
  authorized: ["Google account connected; choose a Drive", styles.pillWarn],
  connected: ["Connected", styles.pillOk],
  needs_reconnect: ["Needs reconnection", styles.pillBad],
};
const MODE = { shared_drive: "Shared Drive", folder: "Folder (development mode)" };
const RUN_STATUS = { running: styles.pillWarn, succeeded: styles.pillOk, failed: styles.pillBad };

/** UC-1.5 Configure Shared Drive Connection (Administrator only), with scan progress and run history. */
export default function DriveConnections({ role, user, params = {}, onNavigate }) {
  const config = useApi("/api/drive-config");
  const runs = useApi("/api/sync");
  const [form, setForm] = useState(null);
  const [test, setTest] = useState(null);
  const [message, setMessage] = useState(
    params.drive === "connected" ? { ok: true, text: "Google account connected. Now choose the Shared Drive or folder." }
      : params.drive_error ? { ok: false, text: params.drive_error } : null
  );
  const [busy, setBusy] = useState(null);

  const cfg = config.data;
  const values = form ?? {
    root: cfg?.root_id ?? "",
    poll: cfg?.poll_interval_minutes ?? 15,
    excluded: cfg?.excluded_folder_ids ?? [],
    extra: "",
  };
  const setValues = (patch) => setForm({ ...values, ...patch });
  const running = (runs.data ?? []).some((r) => r.status === "running");

  // Poll run progress while a scan or sync is running.
  const reloadRuns = runs.reload;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(reloadRuns, 3000);
    return () => clearInterval(timer);
  }, [running, reloadRuns]);

  async function act(key, fn) {
    setBusy(key);
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage({ ok: false, text: e.message });
    } finally {
      setBusy(null);
    }
  }

  const testConnection = () =>
    act("test", async () => {
      setTest(await api("/api/drive-config/test", { method: "POST", body: { root: values.root } }));
    });

  const save = () =>
    act("save", async () => {
      const excluded = [...values.excluded, ...values.extra.split(/[\s,]+/).filter(Boolean)];
      const body = { root: values.root, poll_interval_minutes: Number(values.poll), excluded_folders: excluded };
      let result;
      try {
        result = await api("/api/drive-config", { method: "PUT", body });
      } catch (e) {
        if (!/Confirm to continue/.test(e.message) || !window.confirm(e.message)) throw e;
        result = await api("/api/drive-config", { method: "PUT", body: { ...body, confirm_change: true } });
      }
      setForm(null);
      config.reload();
      runs.reload();
      setMessage(result.scan?.error
        ? { ok: false, text: `Settings saved, but the initial scan did not start: ${result.scan.error}` }
        : { ok: true, text: "Settings saved. The initial scan is running; progress is shown below." });
    });

  const syncNow = (full) =>
    act(full ? "full" : "sync", async () => {
      await api("/api/sync", { method: "POST", body: { full } });
      runs.reload();
    });

  const [statusLabel, statusClass] = STATUS[cfg?.status] ?? STATUS.not_connected;
  const connected = cfg?.google_connected;
  const toggleExcluded = (id, on) =>
    setValues({ excluded: on ? [...values.excluded, id] : values.excluded.filter((x) => x !== id) });

  return (
    <AppShell role={role} user={user} active="drive" section="Administration" page="Drive Connection" onNavigate={onNavigate}>
      <div className={styles.page}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Drive Connection</h1>
            <p className={styles.subtitle}>
              Connect the office Shared Drive. The system reads file details and stores each document code in the file&apos;s private
              properties; it never moves, renames or deletes files.
            </p>
          </div>
        </div>

        {message && <div className={message.ok ? styles.success : styles.error} role="status">{message.text}</div>}

        <Status loading={config.loading && !cfg} error={config.error} onRetry={config.reload}>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>1. Google account</h2>
            <dl className={styles.dl}>
              <dt>Status</dt>
              <dd><span className={`${styles.pill} ${statusClass}`}>{statusLabel}</span></dd>
              <dt>Account</dt>
              <dd>{cfg?.google_account_email || "—"}</dd>
              {cfg?.status_message && (<><dt>Details</dt><dd>{cfg.status_message}</dd></>)}
            </dl>
            {cfg?.status === "needs_reconnect" && (
              <p className={styles.error}>Google access expired or was revoked, so syncing has stopped. Click Reconnect and allow access again.</p>
            )}
            <p>
              {/* A full-page navigation: the OAuth flow leaves the app and comes back. */}
              <a className={styles.btnPrimary} style={{ display: "inline-flex", alignItems: "center" }} href="/api/google/connect">
                {connected ? "Reconnect Google account" : "Connect Google Drive"}
              </a>
            </p>
          </section>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>2. Shared Drive or folder</h2>
            <div className={styles.formRow}>
              <label className={styles.field} style={{ gridColumn: "span 2" }}>
                Shared Drive or folder URL / ID
                <input value={values.root} disabled={!connected} placeholder="https://drive.google.com/drive/folders/…"
                  onChange={(e) => { setValues({ root: e.target.value }); setTest(null); }} />
              </label>
              <label className={styles.field}>
                Check for changes every (minutes)
                <input type="number" min={5} max={1440} value={values.poll} disabled={!connected}
                  onChange={(e) => setValues({ poll: e.target.value })} />
              </label>
              <button type="button" className={styles.btn} disabled={!connected || !values.root || busy} onClick={testConnection}>
                {busy === "test" ? "Testing…" : "Test connection"}
              </button>
            </div>

            {test && (
              <div className={styles.success} style={{ marginTop: 14 }}>
                <b>{test.name}</b> · {MODE[test.mode]} · {test.fileCount} files found
              </div>
            )}

            {(test?.folders?.length > 0 || values.excluded.length > 0) && (
              <fieldset className={styles.field} style={{ border: 0, padding: 0, margin: "14px 0 0" }}>
                <legend>Excluded folders (never registered or coded)</legend>
                {(test?.folders ?? []).map((f) => (
                  <label key={f.id} className={styles.checkbox}>
                    <input type="checkbox" checked={values.excluded.includes(f.id)} onChange={(e) => toggleExcluded(f.id, e.target.checked)} />
                    {f.name}
                  </label>
                ))}
                {values.excluded.filter((id) => !(test?.folders ?? []).some((f) => f.id === id)).map((id) => (
                  <label key={id} className={styles.checkbox}>
                    <input type="checkbox" checked onChange={() => toggleExcluded(id, false)} />
                    <span className={styles.mono}>{id}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <label className={styles.field} style={{ marginTop: 12 }}>
              Other folders to exclude (URLs or IDs, one per line)
              <textarea value={values.extra} disabled={!connected} onChange={(e) => setValues({ extra: e.target.value })} />
            </label>

            <p style={{ marginTop: 14 }}>
              <button type="button" className={styles.btnPrimary} disabled={!connected || !values.root || busy} onClick={save}>
                {busy === "save" ? "Saving…" : "Save and scan"}
              </button>
            </p>
          </section>
        </Status>

        <section className={styles.card}>
          <div className={styles.titleRow} style={{ marginBottom: 10 }}>
            <h2 className={styles.cardTitle}>3. Scans and syncs</h2>
            <span className={styles.toolbar} style={{ margin: 0 }}>
              <button type="button" className={styles.btn} disabled={running || busy || cfg?.status !== "connected"} onClick={() => syncNow(false)}>
                {busy === "sync" ? "Starting…" : "Sync now"}
              </button>
              <button type="button" className={styles.btn} disabled={running || busy || cfg?.status !== "connected"} onClick={() => syncNow(true)}>
                Full rescan
              </button>
            </span>
          </div>
          <p className={styles.muted}>Last synced: {formatDateTime(cfg?.last_synced_at)}</p>
          <Status loading={runs.loading && !runs.data} error={runs.error} onRetry={runs.reload}
            empty={(runs.data ?? []).length === 0} emptyText="No scans yet. Save the Drive settings to run the initial scan.">
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr><th>Started</th><th>Type</th><th>Status</th><th>Files seen</th><th>Added</th><th>Updated</th><th>Removed</th><th>Notes</th></tr>
                </thead>
                <tbody>
                  {(runs.data ?? []).map((r) => (
                    <tr key={r.id}>
                      <td>{formatDateTime(r.started_at)}</td>
                      <td>{r.trigger}{r.full_rescan ? " (full)" : ""}</td>
                      <td><span className={`${styles.pill} ${RUN_STATUS[r.status]}`}>{r.status === "running" ? "Running…" : r.status}</span></td>
                      <td>{r.files_seen}</td>
                      <td>{r.files_added}</td>
                      <td>{r.files_updated}</td>
                      <td>{r.files_removed}</td>
                      <td>{r.error_message || r.warning || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Status>
        </section>
      </div>
    </AppShell>
  );
}
