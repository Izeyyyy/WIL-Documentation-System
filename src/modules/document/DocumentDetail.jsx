"use client";

import { useState } from "react";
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
  const id = params.id;
  const detail = useApi(id ? `/api/documents/${id}` : null);
  // Google-hosted preview, open and download links (each view is audited by the API).
  const preview = useApi(id ? `/api/documents/${id}/preview` : null);
  // History is limited to Administrators and Records Staff by the API.
  const history = useApi(id && canEdit ? `/api/documents/${id}/history` : null);
  const categories = useApi(canEdit ? "/api/reference-codes/categories" : null);
  const purposes = useApi(canEdit ? "/api/reference-codes/purposes" : null);
  const [editing, setEditing] = useState(canEdit && params.tab === "edit");
  const [message, setMessage] = useState(null);

  const d = detail.data;
  const links = preview.data;
  const doc = d
    ? { ...toDoc(d), previewUrl: links?.previewUrl, driveUrl: links?.webViewLink, downloadUrl: links?.downloadUrl }
    : null;
  const provisional = d?.code_status === "provisional";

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

  // The "more" button confirms a provisional code.
  async function more() {
    if (!canEdit) return;
    if (!provisional) {
      setMessage({ ok: true, text: `Code ${d.document_code} is already confirmed.` });
      return;
    }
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
                {editing ? (
                  <ActionLink href={doc?.downloadUrl} download icon="download">
                    Download
                  </ActionLink>
                ) : (
                  canEdit && (
                    <button
                      type="button"
                      className={styles.btn}
                      disabled={!doc}
                      onClick={() => setEditing(true)}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                      </svg>
                      Edit
                    </button>
                  )
                )}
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
              <FileCard doc={doc} onMore={more} />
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
    </div>
  );
}
