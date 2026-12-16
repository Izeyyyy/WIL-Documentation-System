"use client";

import { useState } from "react";
import Sidebar from "../components/Sidebard";
import TopBar from "../components/TopBar";
import Status from "../components/Status";
import { RoleCards, UsersTable, UserPanel, ROLES } from "../components/UsersParts";
import { api, formatDateTime, ROLE_LABELS, useApi } from "../lib/api";
import shell from "@/Assets/css/Dashboard.module.css";
import admin from "@/Assets/css/Admin.module.css";
import styles from "@/Assets/css/UsersAndRoles.module.css";

// The UI shows role labels; the API takes admin | staff | viewer.
const ROLE_KEYS = Object.fromEntries(Object.entries(ROLE_LABELS).map(([key, label]) => [label, key]));

const toRow = (u) => ({
  id: u.id,
  name: u.full_name || u.email,
  email: u.email,
  role: ROLE_LABELS[u.role] ?? u.role,
  active: u.is_active,
  lastLogin: u.last_login_at ? formatDateTime(u.last_login_at) : "Never",
});

/** UC-1.2 Manage Users and Roles (Administrator only). */
export default function UsersAndRoles({ role = "admin", user = {}, onNavigate = () => {} }) {
  const [pageNo, setPageNo] = useState(1);
  const { data, error, loading, reload } = useApi(`/api/users?page=${pageNo}`);
  // null = panel closed, "new" = adding a user, otherwise the id of the user being edited
  const [panel, setPanel] = useState(null);
  const [message, setMessage] = useState(null);
  const [search, setSearch] = useState("");

  const users = (data?.users ?? []).map(toRow);
  const pagination = data?.pagination;
  const editing = panel && panel !== "new" ? users.find((u) => u.id === panel) : null;

  // Search matches name, email, role, or status. Role cards and the edit panel use the full list.
  const term = search.trim().toLowerCase();
  const visibleUsers = term
    ? users.filter((u) =>
        [u.name, u.email, u.role, u.active ? "active" : "inactive"].some((v) =>
          String(v).toLowerCase().includes(term)
        )
      )
    : users;

  async function run(action, success) {
    setMessage(null);
    try {
      await action();
      setMessage({ ok: true, text: success });
      reload();
      return true;
    } catch (e) {
      setMessage({ ok: false, text: e.message });
      return false;
    }
  }

  function changeRole(id, label) {
    const target = users.find((u) => u.id === id);
    run(() => api(`/api/users/${id}`, { method: "PATCH", body: { role: ROLE_KEYS[label] } }), `${target?.email} is now ${label}.`);
  }

  async function save(values) {
    if (editing && values.email !== editing.email) {
      setMessage({ ok: false, text: "An email cannot be changed. Add the new email as a new user instead." });
      return;
    }
    const roleKey = ROLE_KEYS[values.role];
    const ok = editing
      ? await run(
          () => api(`/api/users/${editing.id}`, { method: "PATCH", body: { full_name: values.name, role: roleKey, is_active: values.active } }),
          `${values.email} was updated.`
        )
      : await run(async () => {
          const created = await api("/api/users", { method: "POST", body: { email: values.email, fullName: values.name, role: roleKey } });
          // New users start active; the API sets inactive only through an update.
          if (!values.active) await api(`/api/users/${created.id}`, { method: "PATCH", body: { is_active: false } });
        }, `${values.email} was added.`);
    if (ok) setPanel(null);
  }

  return (
    <div className={shell.shell}>
      <Sidebar role={role} active="users" user={user} onNavigate={onNavigate} />

      <div className={shell.main}>
        <TopBar section="Administration" page="Users and Roles" user={user} />
        <main className={shell.content}>
          <div className={styles.page}>
            <div className={styles.titleRow}>
              <div>
                <h1 className={styles.title}>Users and Roles</h1>
                <p className={styles.subtitle}>Add WIL staff and choose what each person can do.</p>
              </div>
              <button type="button" className={styles.addBtn} onClick={() => setPanel("new")}>
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                Add User
              </button>
            </div>

            {message && <div className={message.ok ? admin.success : admin.error} role="status">{message.text}</div>}

            <Status loading={loading && !data} error={error} onRetry={reload}>
              <div className={`${styles.columns} ${panel ? "" : styles.single}`}>
                <div className={styles.left}>
                  <RoleCards users={users} />

                  <label className={styles.search}>
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className={styles.searchIcon}>
                      <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <input
                      type="search"
                      value={search}
                      placeholder="Search by name, email, role, or status"
                      aria-label="Search users"
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={(e) => e.key === "Escape" && setSearch("")}
                    />
                    {search && (
                      <button type="button" className={styles.clearBtn} aria-label="Clear search" onClick={() => setSearch("")}>
                        ×
                      </button>
                    )}
                  </label>

                  {term && visibleUsers.length === 0 ? (
                    <p className={styles.noMatch}>No users match “{search.trim()}”.</p>
                  ) : (
                    <UsersTable users={visibleUsers} onRoleChange={changeRole} onEdit={(id) => setPanel(id)} />
                  )}

                  {pagination?.totalPages > 1 && (
                    <div className={admin.pager}>
                      <span>{pagination.totalCount} users · page {pagination.page} of {pagination.totalPages}</span>
                      <span className={admin.pagerBtns}>
                        <button type="button" className={admin.btn} disabled={pageNo <= 1} onClick={() => setPageNo(pageNo - 1)}>Previous</button>
                        <button type="button" className={admin.btn} disabled={pageNo >= pagination.totalPages} onClick={() => setPageNo(pageNo + 1)}>Next</button>
                      </span>
                    </div>
                  )}
                </div>

                {panel && (
                  <UserPanel
                    key={panel}
                    user={editing}
                    roles={ROLES.map((r) => r.name)}
                    onClose={() => setPanel(null)}
                    onSave={save}
                  />
                )}
              </div>
            </Status>
          </div>
        </main>
      </div>
    </div>
  );
}