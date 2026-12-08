"use client";

import { useState } from "react";
import styles from "@/Assets/css/UsersParts.module.css";

export const ROLES = [
  {
    name: "Administrator",
    text: "Everything, including users, reference codes, Drive settings, and the audit log.",
  },
  {
    name: "Records Staff",
    text: "Confirm codes, update records, run OCR, and generate reports.",
  },
  {
    name: "Viewer",
    text: "Search, preview, and open documents. Cannot change anything.",
  },
];

function Chevron() {
  return (
    <svg className={styles.chev} width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ---------------- Role cards ---------------- */

export function RoleCards({ users = [] }) {
  return (
    <div className={styles.roleCards}>
      {ROLES.map((r) => {
        const count = users.filter((u) => u.role === r.name).length;
        return (
          <div key={r.name} className={styles.roleCard}>
            <p className={styles.roleTop}>
              <b>{r.name}</b>
              <span className={styles.countChip}>
                {count} {count === 1 ? "user" : "users"}
              </span>
            </p>
            <p className={styles.roleText}>{r.text}</p>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Users table ---------------- */

/** users: [{ id, name, email, role, active, lastLogin }] */
export function UsersTable({ users = [], onRoleChange, onEdit }) {
  return (
    <section className={styles.table} aria-label="Users">
      <div className={`${styles.row} ${styles.head}`} role="row">
        <span>Name and email</span>
        <span>Role</span>
        <span>Status</span>
        <span>Last login</span>
        <span />
      </div>

      {users.length === 0 ? (
        <p className={styles.empty}>No users yet. Use Add User to add the first one.</p>
      ) : (
        users.map((u) => (
          <div key={u.id} className={styles.row} role="row">
            <span>
              <span className={styles.name}>{u.name}</span>
              <span className={styles.email}>{u.email}</span>
            </span>
            <span className={styles.selectWrap}>
              <select
                value={u.role}
                onChange={(e) => onRoleChange?.(u.id, e.target.value)}
                aria-label={`Role for ${u.name}`}
              >
                {ROLES.map((r) => (
                  <option key={r.name} value={r.name}>{r.name}</option>
                ))}
              </select>
              <Chevron />
            </span>
            <span>
              <span className={`${styles.status} ${u.active ? styles.statusOn : styles.statusOff}`}>
                {u.active ? "Active" : "Inactive"}
              </span>
            </span>
            <span>{u.lastLogin}</span>
            <span className={styles.editCell}>
              <button type="button" className={styles.editBtn} onClick={() => onEdit?.(u.id)}>
                <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                </svg>
                Edit
              </button>
            </span>
          </div>
        ))
      )}
    </section>
  );
}

/* ---------------- Add / edit panel ---------------- */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** user: the person being edited, or null/undefined when adding a new one */
export function UserPanel({ user, roles = [], onClose, onSave }) {
  const [email, setEmail] = useState(user?.email ?? "");
  const [name, setName] = useState(user?.name ?? "");
  const [role, setRole] = useState(user?.role ?? "Records Staff");
  const [active, setActive] = useState(user?.active ?? true);
  const [touched, setTouched] = useState({});

  const emailOk = EMAIL.test(email.trim());
  const nameOk = name.trim().length > 0;
  const canSave = emailOk && nameOk;

  function submit(e) {
    e.preventDefault();
    setTouched({ email: true, name: true });
    if (!canSave) return;
    onSave?.({ email: email.trim(), name: name.trim(), role, active });
  }

  return (
    <aside className={styles.panel} aria-label={user ? "Edit user" : "Add user"}>
      <form onSubmit={submit} className={styles.panelForm} noValidate>
        <div className={styles.panelHead}>
          <h2>{user ? "Edit User" : "Add User"}</h2>
          <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        <label className={styles.field}>
          <span className={styles.label}>University email <b className={styles.req}>*</b></span>
          <input
            type="email"
            value={email}
            placeholder="juanpaasa@gmail.com"
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, email: true }))}
            className={touched.email && !emailOk ? styles.invalid : undefined}
          />
          {touched.email && !emailOk && <span className={styles.error}>Enter a valid email address</span>}
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Full name <b className={styles.req}>*</b></span>
          <input
            type="text"
            value={name}
            placeholder="Full name"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, name: true }))}
            className={touched.name && !nameOk ? styles.invalid : undefined}
          />
          {touched.name && !nameOk && <span className={styles.error}>Required</span>}
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Role <b className={styles.req}>*</b></span>
          <span className={styles.selectWrap}>
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              {roles.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <Chevron />
          </span>
        </label>

        <div className={styles.toggleRow}>
          <div>
            <p className={styles.toggleTitle}>Active</p>
            <p className={styles.toggleText}>Inactive users cannot sign in.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={active}
            aria-label="Active"
            className={`${styles.switch} ${active ? styles.switchOn : ""}`}
            onClick={() => setActive((a) => !a)}
          >
            <span className={styles.knob} />
          </button>
        </div>

        <p className={styles.info}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M12 8v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="12" cy="16.5" r="1" fill="currentColor" />
          </svg>
          The person signs in with this Google account. No password is created.
        </p>

        <div className={styles.panelBtns}>
          <button type="button" className={styles.cancelBtn} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={styles.saveBtn} disabled={!canSave}>
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m5 12.5 4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Save user
          </button>
        </div>
      </form>
    </aside>
  );
}
