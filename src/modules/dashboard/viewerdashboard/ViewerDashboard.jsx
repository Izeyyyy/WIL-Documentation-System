"use client";

import { StatCards, CategoryChart, PurposeChart, SyncStatus } from "../../components/DashboardWidgets";
import styles from "@/Assets/css/StaffDashboard.module.css";

/**
 * Viewer dashboard: read-only. Only the total document count, the charts, and the sync status
 * (no "Sync now", no work queues, no reports). Every item opens a filtered Master List.
 * Props come from Dashboard.jsx.
 */
export default function ViewerDashboard({ data, syncCard, busy, onNavigate }) {
  const go = (page, params) => () => onNavigate(page, params);

  const stats = [{ label: "Total documents", value: data.stats.totalDocuments, onClick: go("masterlist") }];

  return (
    <>
      <StatCards stats={stats} />
      <div className={styles.chartRow}>
        <CategoryChart
          items={data.categories.map((c) => ({ label: c.code, title: c.name, value: c.total }))}
          onSelect={(code) => onNavigate("masterlist", { category: code })}
        />
        <PurposeChart
          items={data.purposes.map((p) => ({ label: p.code, title: p.name, value: p.total }))}
          onSelect={(code) => onNavigate("masterlist", { purpose: code })}
        />
        <SyncStatus
          sync={syncCard}
          busy={busy}
          onOpen={go("masterlist", { includeRemoved: "true" })}
        />
      </div>
    </>
  );
}
