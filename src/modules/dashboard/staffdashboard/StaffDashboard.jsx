"use client";

import { StatCards, CategoryChart, PurposeChart, SyncStatus, RecentReports } from "../../components/DashboardWidgets";
import styles from "@/Assets/css/StaffDashboard.module.css";

/**
 * Records staff dashboard: the work queues (needs classification, provisional codes, incomplete records),
 * the charts, sync status with "Sync now", and recent reports.
 * Props come from Dashboard.jsx.
 */
export default function StaffDashboard({ data, syncCard, busy, onSyncNow, recentReports, onNavigate }) {
  const s = data.stats;
  const go = (page, params) => () => onNavigate(page, params);

  const stats = [
    { label: "Total documents", value: s.totalDocuments, onClick: go("masterlist") },
    { label: "Needs classification", value: s.needsClassification, onClick: go("review", { tab: "needs" }) },
    { label: "Provisional codes", value: s.provisionalCodes, onClick: go("masterlist", { codeStatus: "provisional" }) },
    { label: "Incomplete records", value: s.incompleteRecords, onClick: go("incomplete") },
    { label: "Reports this month", value: s.reportsThisMonth, onClick: go("generate") },
  ];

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
          onSyncNow={onSyncNow}
          onOpen={go("masterlist", { includeRemoved: "true" })}
        />
      </div>
      <RecentReports rows={recentReports} />
    </>
  );
}
