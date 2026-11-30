import styles from "@/Assets/css/Admin.module.css";

/**
 * Loading / error / empty states. Renders children only when there is something to show.
 * error: message from the API (already says what went wrong and how to fix it).
 */
export default function Status({ loading, error, empty, emptyText, onRetry, children }) {
  if (error) {
    return (
      <div className={styles.error} role="alert">
        <span>{error}</span>
        {onRetry && (
          <button type="button" className={styles.linkBtn} onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  }
  if (loading) return <p className={styles.muted} role="status">Loading…</p>;
  if (empty) return <p className={styles.empty}>{emptyText}</p>;
  return children;
}
