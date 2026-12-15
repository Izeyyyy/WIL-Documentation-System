"use client";

import { useState } from "react";
import styles from "@/Assets/css/DriveParts.module.css";

export const INTERVALS = [
  "Every 5 minutes",
  "Every 15 minutes",
  "Every 30 minutes",
  "Every hour",
  "Every 6 hours",
  "Once a day",
];

function Icon({ d, size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
const CHECK = "m5 12.5 4.5 4.5L19 7";
const REFRESH = "M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M3 21v-5h5";

/* ---------------- Connection card ---------------- */

export function ConnectionCard({ account = {}, settings = {}, testResult: initialResult, scan, onConnect, onTest, onSave }) {
  const [driveUrl, setDriveUrl] = useState(settings.driveUrl ?? "");
  const [interval, setIntervalValue] = useState(settings.interval ?? "Every 15 minutes");
  const [excluded, setExcluded] = useState(settings.excluded ?? []);
  const [folder, setFolder] = useState("");
  const [result, setResult] = useState(initialResult ?? null);
  const [testing, setTesting] = useState(false);

  const connected = !!account.connected;
  const values = { driveUrl: driveUrl.trim(), interval, excluded };

  function addFolder() {
    const name = folder.trim();
    if (name && !excluded.includes(name)) setExcluded([...excluded, name]);
    setFolder("");
  }

  async function test() {
    setTesting(true);
    try {
      const res = await onTest?.(values);
      if (res) setResult(res);
    } finally {
      setTesting(false);
    }
  }

  function submit(e) {
    e.preventDefault();
    if (!values.driveUrl) return;
    onSave?.(values);
  }

  const pct = scan && scan.total ? Math.min(100, Math.round((scan.done / scan.total) * 100)) : 0;

  return (
    <form className={styles.card} onSubmit={submit}>
      <h2 className={styles.cardTitle}>Connection</h2>

      <div className={styles.account}>
        <span className={styles.g} aria-hidden="true">G</span>
        <div className={styles.accountText}>
          <b>Google account</b>
          <span>{connected ? account.email : "No account connected"}</span>
        </div>
        {connected ? (
          <span className={`${styles.chip} ${styles.green}`}>
            <Icon d={CHECK} size={11} /> Connected
          </span>
        ) : (
          <span className={`${styles.chip} ${styles.grey}`}>Not connected</span>
        )}
        <button type="button" className={styles.smallBtn} onClick={() => onConnect?.()}>
          {connected ? "Reconnect" : "Connect"}
        </button>
      </div>

      <label className={styles.field}>
        <span className={styles.label}>Shared Drive ID or URL <b className={styles.req}>*</b></span>
        <input
          value={driveUrl}
          placeholder="https://drive.google.com/drive/folders/..."
          onChange={(e) => setDriveUrl(e.target.value)}
        />
      </label>

      <div className={styles.pair}>
        <label className={styles.field}>
          <span className={styles.label}>Check for changes <b className={styles.req}>*</b></span>
          <span className={styles.selectWrap}>
            <select value={interval} onChange={(e) => setIntervalValue(e.target.value)}>
              {INTERVALS.map((i) => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
            <svg className={styles.chev} width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </label>

        <div className={styles.field}>
          <span className={styles.label}>Excluded folders</span>
          <div className={styles.chips}>
            {excluded.map((f) => (
              <span key={f} className={styles.folder}>
                {f}
                <button
                  type="button"
                  aria-label={`Remove ${f}`}
                  onClick={() => setExcluded(excluded.filter((x) => x !== f))}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <input
            className={styles.addFolder}
            value={folder}
            placeholder="Add a folder URL or ID, press Enter"
            onChange={(e) => setFolder(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addFolder();
              }
            }}
            onBlur={addFolder}
          />
        </div>
      </div>

      <div className={styles.testRow}>
        <button
          type="button"
          className={styles.testBtn}
          disabled={!values.driveUrl || testing}
          onClick={test}
        >
          <Icon d={REFRESH} size={15} />
          {testing ? "Testing…" : "Test connection"}
        </button>
        <span className={styles.hint}>Checks access without changing anything.</span>
      </div>

      {result && (
        <p className={`${styles.result} ${result.ok ? styles.ok : styles.bad}`} role="status">
          {result.ok && <Icon d={CHECK} size={16} />}
          {result.message}
        </p>
      )}

      {scan && (
        <div className={styles.scan}>
          <p className={styles.scanTop}>
            <b>Initial scan</b>
            <span>
              {scan.done} of {scan.total} files{scan.done >= scan.total ? " · done" : ""}
            </span>
          </p>
          <div className={styles.bar} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className={styles.scanNote}>Each file got a provisional code or was sent to Needs Classification.</p>
        </div>
      )}

      <div className={styles.btns}>
        <button type="button" className={styles.cancelBtn} onClick={() => {
          setDriveUrl(settings.driveUrl ?? "");
          setIntervalValue(settings.interval ?? "Every 15 minutes");
          setExcluded(settings.excluded ?? []);
        }}>
          Cancel
        </button>
        <button type="submit" className={styles.saveBtn} disabled={!values.driveUrl}>
          <Icon d={CHECK} />
          Save and start initial scan
        </button>
      </div>
    </form>
  );
}

/* ---------------- Sync history ---------------- */

function statusClass(status = "") {
  if (status.startsWith("Failed")) return styles.red;
  if (status === "Initial scan") return styles.blue;
  return styles.green;
}

export function SyncHistory({ connected, sync = {}, onSyncNow }) {
  const { last, next, history = [] } = sync;

  return (
    <section className={`${styles.card} ${styles.historyCard}`} aria-label="Sync history">
      <div className={styles.historyHead}>
        <h2 className={styles.cardTitle}>Sync history</h2>
        <button type="button" className={styles.syncBtn} disabled={!connected} onClick={() => onSyncNow?.()}>
          <Icon d={REFRESH} size={15} />
          Sync now
        </button>
      </div>

      <div className={styles.stats}>
        <div className={styles.stat}>
          <span>Last sync</span>
          <p>
            <b>{last?.time ?? "—"}</b>
            {last?.status && <span className={`${styles.chip} ${statusClass(last.status)}`}>{last.status}</span>}
          </p>
        </div>
        <div className={styles.stat}>
          <span>Next sync</span>
          <p><b>{next ?? "—"}</b></p>
        </div>
      </div>

      <div className={styles.table}>
        <div className={`${styles.row} ${styles.head}`}>
          <span>Time</span>
          <span>Status</span>
          <span>Added</span>
          <span>Updated</span>
          <span>Removed</span>
        </div>
        {history.length === 0 ? (
          <p className={styles.empty}>No syncs yet. Connect the Shared Drive to start.</p>
        ) : (
          history.map((h) => (
            <div key={h.id} className={styles.row}>
              <span>{h.time}</span>
              <span><span className={`${styles.chip} ${statusClass(h.status)}`}>{h.status}</span></span>
              <span>{h.added}</span>
              <span>{h.updated}</span>
              <span>{h.removed}</span>
            </div>
          ))
        )}
      </div>

      <p className={styles.footnote}>
        The system only reads the Shared Drive. It never uploads, moves, or deletes files.
      </p>
    </section>
  );
}