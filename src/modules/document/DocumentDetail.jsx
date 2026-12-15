"use client";

import { useEffect, useRef, useState } from "react";
import Sidebar from "../components/Sidebard";
import TopBar from "../components/TopBar";
import Status from "../components/Status";
import { ActionLink, FileCard, Preview, InfoPanel, EditPanel, Changes } from "../components/DocumentParts";
import { api, formatDate, formatDateTime, useApi } from "../lib/api";
import shell from "@/Assets/css/Dashboard.module.css";
import admin from "@/Assets/css/Admin.module.css";
import styles from "@/Assets/css/DocumentDetail.module.css";

// The edit panel shows "CODE - Name" labels; the API takes the codes.
const label = (code, name) => (code ? `${code} - ${name ?? ""}`.trim() : "");
const codeOf = (text) => text.split(" - ")[0];
const FILE_TYPES = { "application/pdf": "PDF", "application/vnd.google-apps.document": "DOC", "application/vnd.google-apps.spreadsheet": "SHEET" };

function toDoc(d) {
  const file = d.drive_files ?? {};
  return {
    id: d.id,
    name: d.title || file.name,
    description: d.description,
    code: d.document_code,
    category: label(d.category_code, d.categories?.name),
    purpose: label(d.purpose_code, d.purposes?.name),
    documentDate: d.document_date ?? "",
    uploadDate: file.created_time ? formatDate(file.created_time) : null,
    driveFolder: file.folder_path || "Top folder",
    folder: file.folder_path,
    updated: formatDateTime(d.updated_at),
    type: FILE_TYPES[file.mime_type] ?? "FILE",
    status: file.registration_status === "removed" || file.is_trashed ? "Removed from Drive"
      : d.code_status === "confirmed" ? "Confirmed" : "Provisional",
    record: d.record_status === "complete" ? "Complete" : "Incomplete",
  };
}

function toChange(h) {
  const keys = Object.keys(h.new_values ?? {}).filter((k) => JSON.stringify(h.new_values[k]) !== JSON.stringify(h.old_values?.[k]));
  const title = h.action === "INSERT" ? "Registered" : h.action === "UPDATE" ? `Updated ${keys.join(", ") || "record"}` : h.action;
  return { id: h.id, title, by: h.actor, date: formatDateTime(h.created_at), color: h.action === "INSERT" ? "teal" : undefined };
}

/** UC-3.2 Preview and Open Document, UC-2.3 Update Document Record. */
export default function DocumentDetail({ role = "staff", user = {}, params = {}, onNavigate = () => {} }) {
  const canEdit = role === "admin" || role === "staff";
  const canRemove = canEdit; // Administrators and Records Staff may remove a document
  const id = params.id;
  const detail = useApi(id ? `/api/documents/${id}` : null);
  // Google-hosted preview and open links (each view is audited by the API).
  const preview = useApi(id ? `/api/documents/${id}/preview` : null);
  // History is limited to Administrators and Records Staff by the API.
  const history = useApi(id && canEdit ? `/api/documents/${id}/history` : null);
  const categories = useApi(canEdit ? "/api/reference-codes/categories" : null);
  const purposes = useApi(canEdit ? "/api/reference-codes/purposes" : null);
  const [editing, setEditing] = useState(canEdit && params.tab === "edit");
  const [message, setMessage] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const menuRef = useRef(null);

  const d = detail.data;
  const links = preview.data;
  const doc = d
    ? { ...toDoc(d), previewUrl: links?.previewUrl, driveUrl: links?.webViewLink }
    : null;
  const provisional = d?.code_status === "provisional";

  // Close the three-dots menu when clicking outside it or pressing Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  // Close the remove pop-up with Escape (not while the request is running).
  useEffect(() => {
    if (!confirmRemove) return;
    const onKey = (e) => {
      if (e.key === "Escape" && !removing) setConfirmRemove(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirmRemove, removing]);

  function reloadAll() {
    detail.reload();
    history.reload();
  }

  async function save(values) {
    setMessage(null);
    const category = codeOf(values.category);
    const purpose = codeOf(values.purpose);
    if (provisional && (category !== d.category_code || purpose !== d.purpose_code)) {
      setMessage({ ok: false, text: "This document has a provisional code. Change its category or purpose on Review New Documents, where the code is corrected." });
      return;
    }
    try {
      await api(`/api/documents/${d.id}`, {
        method: "PATCH",
        body: {
          updated_at: d.updated_at,
          title: values.title || null,
          description: values.description || null,
          document_date: values.documentDate || null,
          ...(provisional ? {} : { category_code: category, purpose_code: purpose }),
        },
      });
      setMessage({ ok: true, text: "Saved. Completeness was re-checked." });
      setEditing(false);
      reloadAll();
    } catch (e) {
      setMessage({ ok: false, text: e.message });
    }
  }

  // Menu: Confirm code (provisional codes only).
  async function confirmCode() {
    setMenuOpen(false);
    if (!canEdit || !provisional) return;
    if (!window.confirm(`Confirm the provisional code ${d.document_code}?`)) return;
    setMessage(null);
    try {
      const result = await api(`/api/documents/${d.id}/confirm`, { method: "POST", body: { updated_at: d.updated_at } });
      setMessage({ ok: true, text: `Code ${result.document.document_code} confirmed.` });
      reloadAll();
    } catch (e) {
      setMessage({ ok: false, text: e.message });
    }
  }

  // Menu: Remove opens the confirmation pop-up (nothing is deleted yet).
  function askRemove() {
    setMenuOpen(false);
    if (canRemove && d) setConfirmRemove(true);
  }

  // Pop-up: the user confirmed. Assumes the API accepts DELETE /api/documents/[id]; a refusal is shown as a message.
  async function doRemove() {
    if (!canRemove || !d || removing) return;
    setRemoving(true);
    setMessage(null);
    try {
      await api(`/api/documents/${d.id}`, { method: "DELETE" });
      onNavigate("masterlist");
    } catch (e) {
      setConfirmRemove(false);
      setMessage({ ok: false, text: e.message });
    } finally {
      setRemoving(false);
    }
  }

  // What the three-dots menu offers this user.
  const menuItems = [
    canEdit && !editing && { key: "edit", text: "Edit", onClick: () => { setMenuOpen(false); setEditing(true); } },
    canEdit && provisional && { key: "confirm", text: "Confirm code", onClick: confirmCode },
    canRemove && { key: "remove", text: "Remove", onClick: askRemove, danger: true },
  ].filter(Boolean);

  return (
    <div className={shell.shell}>
      <Sidebar role={role} active="masterlist" user={user} onNavigate={onNavigate} />

      <div className={shell.main}>
        <TopBar section="Find Documents / Master List" page="Document Detail" user={user} />
        <main className={shell.content}>
          <div className={styles.page}>
            <div className={styles.titleRow}>
              <div>
                <h1 className={styles.title}>Document detail</h1>
                <p className={styles.subtitle}>Review, collaborate, and keep everyone aligned.</p>
              </div>
              <div className={styles.actions}>
                <ActionLink href={doc?.driveUrl} primary>
                  Open in Google Docs
                </ActionLink>
              </div>
            </div>

            {message && <div className={message.ok ? admin.success : admin.error} role="status">{message.text}</div>}

            <Status
              loading={detail.loading && !d}
              error={detail.error || (!id && "No document selected. Open one from the Masterlist.")}
              onRetry={id ? detail.reload : undefined}
            >
              <div className={styles.cardWrap} ref={menuRef}>
                <FileCard doc={doc} onMore={() => menuItems.length && setMenuOpen((o) => !o)} />
                {menuOpen && (
                  <div className={styles.menu} role="menu">
                    {menuItems.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        role="menuitem"
                        className={`${styles.menuItem} ${item.danger ? styles.menuItemDanger : ""}`}
                        onClick={item.onClick}
                      >
                        {item.text}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {preview.error && <div className={admin.error} role="alert">{preview.error}</div>}

              <div className={styles.columns}>
                <Preview doc={doc} />

                <div className={styles.side}>
                  {editing && doc ? (
                    <EditPanel
                      doc={doc}
                      categories={(categories.data ?? []).map((c) => label(c.code, c.name))}
                      purposes={(purposes.data ?? []).map((p) => label(p.code, p.name))}
                      onCancel={() => setEditing(false)}
                      onSave={save}
                    />
                  ) : (
                    <>
                      <InfoPanel doc={doc} />
                      {canEdit && (
                        <Status loading={history.loading && !history.data} error={history.error} onRetry={history.reload}>
                          {/* Views are audited too, but they are not changes. */}
                          <Changes changes={(history.data ?? []).filter((h) => h.action !== "DOCUMENT_VIEWED").map(toChange)} />
                        </Status>
                      )}
                    </>
                  )}
                </div>
              </div>
            </Status>
          </div>
        </main>
      </div>

      {confirmRemove && doc && (
        <div
          className={styles.overlay}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !removing) setConfirmRemove(false);
          }}
        >
          <div
            className={styles.dialog}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="remove-title"
            aria-describedby="remove-text"
          >
            <h2 id="remove-title" className={styles.dialogTitle}>Remove this document?</h2>
            <p id="remove-text" className={styles.dialogText}>
              <strong>{doc.name}</strong> ({doc.code}) will be removed from the system. This cannot be undone.
            </p>
            <div className={styles.dialogActions}>
              <button
                type="button"
                className={styles.btn}
                onClick={() => setConfirmRemove(false)}
                disabled={removing}
                autoFocus
              >
                Cancel
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnDanger}`}
                onClick={doRemove}
                disabled={removing}
              >
                {removing ? "Removing…" : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}