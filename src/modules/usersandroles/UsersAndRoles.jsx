"use client";

import { useState } from "react";
import Sidebar from "../components/Sidebard";
import TopBar from "../components/TopBar";
import { RoleCards, UsersTable, UserPanel, ROLES } from "../components/UsersParts";
import shell from "@/Assets/css/Dashboard.module.css";
import styles from "@/Assets/css/UsersAndRoles.module.css";

/**
 * Users and Roles page (administrators only).
 *
 * role: "admin" | "staff"
 * user: { name, roleLabel }
 * onNavigate(page): called by the sidebar to switch pages
 * data:
 *   users: [{ id, name, email, role: "Administrator" | "Records Staff" | "Viewer", active, lastLogin }]
 *   onSave({ id?, email, name, role, active })   called when "Save user" is pressed
 *   onRoleChange(id, role)                       called when a role is changed in the table
 *
 * The lists below update on screen straight away, so the page works before it is
 * connected to the database. Replace them with the saved result when you connect it.
 */
export default function UsersAndRoles({ role = "admin", user = {}, data = {}, onNavigate = () => {} }) {
  const { users: initialUsers = [], onSave, onRoleChange } = data;

  const [users, setUsers] = useState(initialUsers);
  // null = panel closed, "new" = adding a user, otherwise the id of the user being edited
  const [panel, setPanel] = useState("new");

  const editing = panel && panel !== "new" ? users.find((u) => u.id === panel) : null;

  function changeRole(id, newRole) {
    setUsers((list) => list.map((u) => (u.id === id ? { ...u, role: newRole } : u)));
    onRoleChange?.(id, newRole);
  }

  function save(values) {
    const payload = editing ? { id: editing.id, ...values } : values;
    onSave?.(payload);
    setUsers((list) =>
      editing
        ? list.map((u) => (u.id === editing.id ? { ...u, ...values } : u))
        : [...list, { id: `new-${Date.now()}`, lastLogin: "Never", ...values }]
    );
    setPanel(null);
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

            <div className={`${styles.columns} ${panel ? "" : styles.single}`}>
              <div className={styles.left}>
                <RoleCards users={users} />
                <UsersTable users={users} onRoleChange={changeRole} onEdit={(id) => setPanel(id)} />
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
          </div>
        </main>
      </div>
    </div>
  );
}
