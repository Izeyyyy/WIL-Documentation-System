"use client";

import { useState } from "react";
import Sidebar from "../components/Sidebard";
import TopBar from "../components/TopBar";
import {DEFAULT_OPTIONS,CodeFormat, Tabs, RulesTable, RulePanel, SimpleList } from "../components/CodesParts";
import shell from "@/Assets/css/Dashboard.module.css";
import styles from "@/Assets/css/ReferenceCodes.module.css";

export default function ReferenceCodes({ role = "admin", user = {}, data = {}, onNavigate = () => {} }) {
  const {
    categories = [],
    purposes = [],
    requiredFields = [],
    rules: initialRules = [],
    options = {},
    onSaveRule,
    onToggleRule,
  } = data;

  const [tab, setTab] = useState("rules");
  const [rules, setRules] = useState(initialRules);
  // null = closed, "new" = adding, otherwise id of the rule being edited
  const [panel, setPanel] = useState("new");

  const editing = panel && panel !== "new" ? rules.find((r) => r.id === panel) : null;

  const categoryOptions = options.categories || DEFAULT_OPTIONS.categories;
  const purposeOptions = options.purposes || DEFAULT_OPTIONS.purposes;

  function toggle(id) {
    const rule = rules.find((r) => r.id === id);
    setRules((list) => list.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
    onToggleRule?.(id, !rule.active);
  }

  function save(values) {
    const payload = editing ? { ...editing, ...values } : values;
    onSaveRule?.(payload);
    setRules((list) =>
      editing
        ? list.map((r) => (r.id === editing.id ? { ...r, ...values } : r))
        : [...list, { id: `new-${Date.now()}`, ...values }]
    );
    setPanel(null);
  }

  const tabs = [
    { key: "categories", label: "Categories", count: categories.length },
    { key: "purposes", label: "Purposes", count: purposes.length },
    { key: "fields", label: "Required Fields", count: requiredFields.length },
    { key: "rules", label: "Classification Rules", count: rules.length },
  ];

  return (
    <div className={shell.shell}>
      <Sidebar role={role} active="codes" user={user} onNavigate={onNavigate} />

      <div className={shell.main}>
        <TopBar section="Administration" page="Reference Codes" user={user} />
        <main className={shell.content}>
          <div className={styles.page}>
            <div className={styles.titleRow}>
              <div>
                <h1 className={styles.title}>Reference Codes</h1>
                <p className={styles.subtitle}>
                  Categories, purposes, required fields, and the rules that assign codes automatically.
                </p>
              </div>
              <button
                type="button"
                className={styles.addBtn}
                onClick={() => {
                  setTab("rules");
                  setPanel("new");
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                Add rule
              </button>
            </div>

            <CodeFormat example={data.example} />
            <Tabs tabs={tabs} active={tab} onChange={setTab} />

            {tab === "rules" && (
              <div className={`${styles.columns} ${panel ? "" : styles.single}`}>
                <RulesTable rules={rules} selectedId={panel} onSelect={setPanel} onToggle={toggle} />
                {panel && (
                  <RulePanel
                    key={panel}
                    rule={editing}
                    nextPriority={rules.length + 1}
                    categories={categoryOptions}
                    purposes={purposeOptions}
                    onClose={() => setPanel(null)}
                    onSave={save}
                  />
                )}
              </div>
            )}

            {tab === "categories" && (
              <SimpleList
                columns={[["code", "Code"], ["name", "Category"]]}
                rows={categories}
                empty="No categories yet."
              />
            )}
            {tab === "purposes" && (
              <SimpleList
                columns={[["code", "Code"], ["name", "Purpose"]]}
                rows={purposes}
                empty="No purposes yet."
              />
            )}
            {tab === "fields" && (
              <SimpleList
                columns={[["field", "Field"], ["requiredFor", "Required for"]]}
                rows={requiredFields}
                empty="No required fields yet."
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
