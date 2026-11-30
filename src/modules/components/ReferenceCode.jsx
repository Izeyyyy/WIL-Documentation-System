"use client";

import { useState } from "react";
import AppShell from "./AppShell";
import Status from "./Status";
import { api, useApi } from "../lib/api";
import styles from "@/Assets/css/Admin.module.css";

const TABS = [
  { key: "categories", label: "Categories" },
  { key: "purposes", label: "Purposes" },
  { key: "required", label: "Required fields" },
  { key: "rules", label: "Classification rules" },
];
const FIELDS = [
  { key: "title", label: "Title" },
  { key: "description", label: "Description" },
  { key: "document_date", label: "Document date" },
];
const TARGETS = { filename: "File name", folder_path: "Folder path", ocr_text: "Extracted text" };
const GROUPS = ["Internal", "University", "External"];

/** UC-1.4 Manage Reference Codes (Administrator only). Codes are deactivated, never deleted. */
export default function ReferenceCode({ role, user, onNavigate }) {
  const [tab, setTab] = useState("categories");
  const [message, setMessage] = useState(null);
  const categories = useApi("/api/reference-codes/categories?all=1");
  const purposes = useApi("/api/reference-codes/purposes?all=1");

  async function save(action, text, reload) {
    setMessage(null);
    try {
      await action();
      setMessage({ ok: true, text });
      reload();
      return true;
    } catch (e) {
      setMessage({ ok: false, text: e.message });
      return false;
    }
  }

  const shared = { save, categories, purposes };

  return (
    <AppShell role={role} user={user} active="codes" section="Administration" page="Reference Codes" onNavigate={onNavigate}>
      <div className={styles.page}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Reference Codes</h1>
            <p className={styles.subtitle}>
              Categories and purposes make up each document code. Codes in use are deactivated, never deleted.
            </p>
          </div>
        </div>

        <div className={styles.tabs} role="tablist">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
              className={`${styles.tab} ${tab === t.key ? styles.tabActive : ""}`}
              onClick={() => { setTab(t.key); setMessage(null); }}>
              {t.label}
            </button>
          ))}
        </div>

        {message && <div className={message.ok ? styles.success : styles.error} role="status">{message.text}</div>}

        {tab === "categories" && <CodeTab kind="categories" state={categories} {...shared} />}
        {tab === "purposes" && <CodeTab kind="purposes" state={purposes} {...shared} />}
        {tab === "required" && <RequiredTab {...shared} />}
        {tab === "rules" && <RulesTab {...shared} />}
      </div>
    </AppShell>
  );
}

function CodeTab({ kind, state, save }) {
  const isPurpose = kind === "purposes";
  const blank = { code: "", name: "", description: "", group_name: "Internal" };
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const base = `/api/reference-codes/${kind}`;
  const rows = state.data ?? [];

  async function submit(event) {
    event.preventDefault();
    const body = { name: form.name, description: form.description || null, ...(isPurpose ? { group_name: form.group_name } : {}) };
    const ok = editing
      ? await save(() => api(`${base}/${editing}`, { method: "PATCH", body }), `${editing} updated.`, state.reload)
      : await save(() => api(base, { method: "POST", body: { ...body, code: form.code } }), `${form.code.toUpperCase()} added.`, state.reload);
    if (ok) { setForm(blank); setEditing(null); }
  }

  return (
    <>
      <form className={styles.card} onSubmit={submit}>
        <h2 className={styles.cardTitle}>{editing ? `Edit ${editing}` : `Add ${isPurpose ? "purpose" : "category"}`}</h2>
        <div className={styles.formRow}>
          <label className={styles.field}>
            Code {isPurpose ? "(A, B or C + digit)" : "(3 letters)"}
            <input required disabled={Boolean(editing)} maxLength={isPurpose ? 2 : 3} value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
          </label>
          {isPurpose && (
            <label className={styles.field}>
              Group
              <select value={form.group_name} onChange={(e) => setForm({ ...form, group_name: e.target.value })}>
                {GROUPS.map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
          )}
          <label className={styles.field}>
            Name
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className={styles.field}>
            Description
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <span className={styles.toolbar}>
            <button type="submit" className={styles.btnPrimary}>{editing ? "Save" : "Add"}</button>
            {editing && <button type="button" className={styles.btn} onClick={() => { setEditing(null); setForm(blank); }}>Cancel</button>}
          </span>
        </div>
      </form>

      <Status loading={state.loading && !state.data} error={state.error} onRetry={state.reload} empty={rows.length === 0} emptyText="No codes yet.">
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr><th>Code</th>{isPurpose && <th>Group</th>}<th>Name</th><th>Description</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code}>
                  <td className={styles.mono}>{r.code}</td>
                  {isPurpose && <td>{r.group_name}</td>}
                  <td>{r.name}</td>
                  <td>{r.description || "—"}</td>
                  <td><span className={`${styles.pill} ${r.is_active ? styles.pillOk : styles.pillBad}`}>{r.is_active ? "Active" : "Inactive"}</span></td>
                  <td className={styles.toolbar}>
                    <button type="button" className={`${styles.btn} ${styles.btnSmall}`}
                      onClick={() => { setEditing(r.code); setForm({ ...blank, ...r, description: r.description ?? "" }); }}>
                      Edit
                    </button>
                    <button type="button" className={`${r.is_active ? styles.btnDanger : styles.btn} ${styles.btnSmall}`}
                      onClick={() => save(() => api(`${base}/${r.code}`, { method: "PATCH", body: { is_active: !r.is_active } }),
                        `${r.code} ${r.is_active ? "deactivated. Rules using it were deactivated too." : "activated."}`, state.reload)}>
                      {r.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Status>
    </>
  );
}

function RequiredTab({ save, categories }) {
  const required = useApi("/api/reference-codes/required-fields");
  const on = (cat, field) => (required.data ?? []).some((r) => r.category_code === cat && r.field_name === field && r.is_required);
  const rows = (categories.data ?? []).filter((c) => c.is_active);

  return (
    <Status loading={required.loading && !required.data} error={required.error || categories.error} onRetry={required.reload}
      empty={rows.length === 0} emptyText="Add a category first.">
      <p className={styles.notice}>
        A registered document missing a required field is listed in Incomplete Records. Changes re-check existing documents right away.
      </p>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr><th>Category</th>{FIELDS.map((f) => <th key={f.key}>{f.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.code}>
                <td><span className={styles.mono}>{c.code}</span> {c.name}</td>
                {FIELDS.map((f) => (
                  <td key={f.key}>
                    <input type="checkbox" aria-label={`${f.label} required for ${c.code}`} checked={on(c.code, f.key)}
                      onChange={(e) => save(() => api("/api/reference-codes/required-fields", {
                        method: "PUT", body: { category_code: c.code, field_name: f.key, is_required: e.target.checked },
                      }), `${f.label} is ${e.target.checked ? "now required" : "no longer required"} for ${c.code}.`, required.reload)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Status>
  );
}

function RulesTab({ save, categories, purposes }) {
  const rules = useApi("/api/reference-codes/rules?all=1");
  const blank = { pattern: "", match_on: "filename", category_code: "", purpose_code: "", priority: 100 };
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const activeCats = (categories.data ?? []).filter((c) => c.is_active);
  const activePurposes = (purposes.data ?? []).filter((p) => p.is_active);
  const rows = rules.data ?? [];

  async function submit(event) {
    event.preventDefault();
    const body = { ...form, priority: Number(form.priority) };
    const ok = editing
      ? await save(() => api(`/api/reference-codes/rules/${editing}`, { method: "PATCH", body }), "Rule updated.", rules.reload)
      : await save(() => api("/api/reference-codes/rules", { method: "POST", body }), "Rule added.", rules.reload);
    if (ok) { setForm(blank); setEditing(null); }
  }

  return (
    <>
      <form className={styles.card} onSubmit={submit}>
        <h2 className={styles.cardTitle}>{editing ? "Edit rule" : "Add rule"}</h2>
        <p className={styles.muted}>
          Patterns are case-insensitive regular expressions, e.g. <code>accomplishment</code> or <code>^Events/SpotLab</code>.
          Active rules are tried from the lowest priority number; the first match sets the category and purpose.
        </p>
        <div className={styles.formRow}>
          <label className={styles.field}>
            Pattern
            <input required value={form.pattern} onChange={(e) => setForm({ ...form, pattern: e.target.value })} />
          </label>
          <label className={styles.field}>
            Matches
            <select value={form.match_on} onChange={(e) => setForm({ ...form, match_on: e.target.value })}>
              {Object.entries(TARGETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            Category
            <select required value={form.category_code} onChange={(e) => setForm({ ...form, category_code: e.target.value })}>
              <option value="">—</option>
              {activeCats.map((c) => <option key={c.code} value={c.code}>{c.code} – {c.name}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            Purpose
            <select required value={form.purpose_code} onChange={(e) => setForm({ ...form, purpose_code: e.target.value })}>
              <option value="">—</option>
              {activePurposes.map((p) => <option key={p.code} value={p.code}>{p.code} – {p.name}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            Priority
            <input type="number" min={0} max={10000} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} />
          </label>
          <span className={styles.toolbar}>
            <button type="submit" className={styles.btnPrimary}>{editing ? "Save" : "Add"}</button>
            {editing && <button type="button" className={styles.btn} onClick={() => { setEditing(null); setForm(blank); }}>Cancel</button>}
          </span>
        </div>
      </form>

      <Status loading={rules.loading && !rules.data} error={rules.error} onRetry={rules.reload} empty={rows.length === 0}
        emptyText="No rules yet. Until the office confirms its rules, every new file waits in Needs Classification.">
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr><th>Priority</th><th>Pattern</th><th>Matches</th><th>Category</th><th>Purpose</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.priority}</td>
                  <td className={styles.mono}>{r.pattern}</td>
                  <td>{TARGETS[r.match_on]}</td>
                  <td className={styles.mono}>{r.category_code}</td>
                  <td className={styles.mono}>{r.purpose_code}</td>
                  <td><span className={`${styles.pill} ${r.is_active ? styles.pillOk : styles.pillBad}`}>{r.is_active ? "Active" : "Inactive"}</span></td>
                  <td className={styles.toolbar}>
                    <button type="button" className={`${styles.btn} ${styles.btnSmall}`}
                      onClick={() => { setEditing(r.id); setForm({ pattern: r.pattern, match_on: r.match_on, category_code: r.category_code, purpose_code: r.purpose_code, priority: r.priority }); }}>
                      Edit
                    </button>
                    <button type="button" className={`${r.is_active ? styles.btnDanger : styles.btn} ${styles.btnSmall}`}
                      onClick={() => save(() => api(`/api/reference-codes/rules/${r.id}`, { method: "PATCH", body: { is_active: !r.is_active } }),
                        `Rule ${r.is_active ? "deactivated" : "activated"}.`, rules.reload)}>
                      {r.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Status>
    </>
  );
}
