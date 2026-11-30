import AppShell from "./AppShell";
import styles from "@/Assets/css/Admin.module.css";

export default function ReferenceCode(props) {
  return (
    <AppShell {...props} section="Administration" page="ReferenceCode">
      <p className={styles.empty}>This screen is not available yet.</p>
    </AppShell>
  );
}
