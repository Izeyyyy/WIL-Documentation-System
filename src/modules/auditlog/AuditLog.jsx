import AppShell from "../components/AppShell";
import styles from "@/Assets/css/Admin.module.css";

export default function AuditLog(props) {
  return (
    <AppShell {...props} section="Administration" page="AuditLog">
      <p className={styles.empty}>This screen is not available yet.</p>
    </AppShell>
  );
}
