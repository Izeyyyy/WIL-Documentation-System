"use client";

import { useState } from "react";
import Sidebar from "../components/Sidebard";
import TopBar from "../components/TopBar";
import { ActionLink, FileCard, Preview, InfoPanel, EditPanel, Changes, DEFAULT_OPTIONS} from "../components/DocumentParts";
import shell from "@/Assets/css/Dashboard.module.css";
import styles from "@/Assets/css/DocumentDetail.module.css";

export default function DocumentDetail({ role = "staff", user = {}, data = {}, onNavigate = () => {} }) {
  const { doc: initialDoc = null, changes = [], options = {}, onSave, onMore } = data;

  const [doc, setDoc] = useState(initialDoc);
  const [editing, setEditing] = useState(false);

  const categories = options.categories || DEFAULT_OPTIONS.categories;
  const purposes = options.purposes || DEFAULT_OPTIONS.purposes;

  function save(values) {
    onSave?.({ id: doc?.id, ...values });
    setDoc((d) => ({
      ...d,
      name: values.title,
      description: values.description,
      category: values.category,
      purpose: values.purpose,
      documentDate: values.documentDate,
    }));
    setEditing(false);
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
                )}
                <ActionLink href={doc?.driveUrl} primary>
                  Open in Google Docs
                </ActionLink>
              </div>
            </div>

            <FileCard doc={doc} onMore={() => onMore?.(doc)} />

            <div className={styles.columns}>
              <Preview doc={doc} />

              <div className={styles.side}>
                {editing ? (
                  <EditPanel
                    doc={doc}
                    categories={categories}
                    purposes={purposes}
                    onCancel={() => setEditing(false)}
                    onSave={save}
                  />
                ) : (
                  <>
                    <InfoPanel doc={doc} />
                    <Changes changes={changes} />
                  </>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
