"use client";

import Sidebar from "../components/Sidebard";
import TopBar from "../components/TopBar";
import { ConnectionCard, SyncHistory } from "../components/DriveParts";
import shell from "@/Assets/css/Dashboard.module.css";
import styles from "@/Assets/css/DriveConnection.module.css";

export default function DriveConnection({ role = "admin", user = {}, data = {}, onNavigate = () => {} }) {
  return (
    <div className={shell.shell}>
      <Sidebar role={role} active="drive" user={user} onNavigate={onNavigate} />

      <div className={shell.main}>
        <TopBar section="Administration" page="Drive Connection" user={user} />
        <main className={shell.content}>
          <div className={styles.page}>
            <h1 className={styles.title}>Drive Connection</h1>
            <p className={styles.subtitle}>
              Connect the WIL Shared Drive and control how often the system checks it for changes.
            </p>

            <div className={styles.columns}>
              <ConnectionCard
                account={data.account}
                settings={data.settings}
                testResult={data.testResult}
                scan={data.scan}
                onConnect={data.onConnect}
                onTest={data.onTest}
                onSave={data.onSave}
              />
              <SyncHistory
                connected={!!data.account?.connected}
                sync={data.sync}
                onSyncNow={data.onSyncNow}
              />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
