"use client";

import { useState } from "react";
import AppShell from "./AppShell";
import Status from "./Status";
import { api, useApi, ROLE_LABELS, formatDateTime } from "../lib/api";
import styles from "@/Assets/css/Admin.module.css";

const ROLES = ["admin", "staff", "viewer"];

/** UC-1.2 Manage Users and Roles (Administrator only). */
export default function UsersAndRoles({ role, user, me, onNavigate }) {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(`/api/users?page=${page}`);
  const [form, setForm] = useState({ email: "", fullName: "", role: "viewer" });
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState(null);

  async function run(key, action, success) {
    setBusy(key);
    setMessage(null);
    try {
      await action();
      setMessage({ ok: true, text: success });
      reload();
    } catch (e) {
      setMessage({ ok: false, text: e.message });
    } finally {
      setBusy(null);
    }
  }

  function addUser(event) {
    event.preventDefault();
    run("add", () => api("/api/users", { method: "POST", body: form }), `${form.email} was added.`).then(() =>
      setForm((f) => ({ ...f, email: "", fullName: "" }))
    );
  }

  const update = (target, changes, text) =>
    run(target.id, () => api(`/api/users/${target.id}`, { method: "PATCH", body: changes }), text);

  const users = data?.users ?? [];
  const pagination = data?.pagination;

  return (
    <AppShell role={role} user={user} active="users" section="Administration" page="Users and Roles" onNavigate={onNavigate}>
      <div className={styles.page}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Users and Roles</h1>
            <p className={styles.subtitle}>Add people, set their role, and deactivate accounts that should no longer have access.</p>
          </div>
        </div>

        <form className={styles.card} onSubmit={addUser}>
          <h2 className={styles.cardTitle}>Add user</h2>
          <div className={styles.formRow}>
            <label className={styles.field}>
              Google account email
              <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label className={styles.field}>
              Full name
              <input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </label>
            <label className={styles.field}>
              Role
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </label>
            <button type="submit" className={styles.btnPrimary} disabled={busy === "add"}>
              {busy === "add" ? "Adding…" : "Add user"}
            </button>
          </div>
        </form>

        {message && <div className={message.ok ? styles.success : styles.error} role="status">{message.text}</div>}

        <Status loading={loading && !data} error={error} onRetry={reload} empty={users.length === 0} emptyText="No users yet.">
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last sign-in</th><th /></tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const self = u.id === me?.id;
                  return (
                    <tr key={u.id}>
                      <td>{u.full_name || "—"}{self && <span className={styles.muted}> (you)</span>}</td>
                      <td>{u.email}</td>
                      <td>
                        <select
                          className={styles.input}
                          aria-label={`Role for ${u.email}`}
                          value={u.role}
                          disabled={self || busy === u.id}
                          onChange={(e) => update(u, { role: e.target.value }, `${u.email} is now ${ROLE_LABELS[e.target.value]}.`)}
                        >
                          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </select>
                      </td>
                      <td>
                        <span className={`${styles.pill} ${u.is_active ? styles.pillOk : styles.pillBad}`}>
                          {u.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>{formatDateTime(u.last_login_at)}</td>
                      <td>
                        <button
                          type="button"
                          className={`${u.is_active ? styles.btnDanger : styles.btn} ${styles.btnSmall}`}
                          disabled={self || busy === u.id}
                          onClick={() =>
                            update(u, { is_active: !u.is_active }, `${u.email} was ${u.is_active ? "deactivated" : "activated"}.`)
                          }
                        >
                          {u.is_active ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pagination && (
            <div className={styles.pager}>
              <span>{pagination.totalCount} users</span>
              <span className={styles.pagerBtns}>
                <button type="button" className={styles.btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                <button type="button" className={styles.btn} disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Next</button>
              </span>
            </div>
          )}
        </Status>
      </div>
    </AppShell>
  );
}
