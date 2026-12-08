import Image from "next/image";
import Link from "next/link";
import Icon from "./Icons";
import styles from "@/Assets/css/Sidebar.module.css";
import logo from "@/Assets/wildcat-logo.png";

// Navigation, grouped like the Figma sidebar. `roles` limits who sees a group or item
// (page.tsx, the API and RLS enforce the same rules).
const GROUPS = [
  {
    label: "Find documents",
    items: [
      { key: "dashboard", label: "Dashboard", href: "/dashboard", icon: "dashboard" },
      { key: "masterlist", label: "Masterlist", href: "/dashboard/masterlist", icon: "list" },
    ],
  },
  {
    label: "Register documents",
    roles: ["admin", "staff"],
    items: [
      { key: "review", label: "Review New Documents", href: "/dashboard/review-new-documents", icon: "inbox" },
      { key: "incomplete", label: "Incomplete Records", href: "/dashboard/incomplete-records", icon: "alert" },
    ],
  },
  {
    label: "Reports",
    roles: ["admin", "staff"],
    items: [
      { key: "generate", label: "Generate Report", href: "/dashboard/generate-report", icon: "filePlus" },
      { key: "templates", label: "Report Templates", href: "/dashboard/report-templates", icon: "template", roles: ["admin"] },
    ],
  },
  {
    label: "Administration",
    roles: ["admin"],
    items: [
      { key: "users", label: "Users and Roles", href: "/dashboard/users-and-roles", icon: "users" },
      { key: "codes", label: "Reference Codes", href: "/dashboard/reference-codes", icon: "tag" },
      { key: "drive", label: "Drive Connection", href: "/dashboard/drive-connection", icon: "hardDrive" },
      { key: "audit", label: "Audit Log", href: "/dashboard/audit-log", icon: "clipboard" },
    ],
  },
];


/**
 * @param {{
 *   role?: "admin" | "staff" | "viewer",
 *   active?: string,
 *   user?: { name?: string, roleLabel?: string },
 *   onNavigate?: (page: string) => void
 * }} props
 */
export default function Sidebar({
  role = "admin",
  active = "dashboard",
  user = {},
  onNavigate = () => {},
}) {
  const allowed = (entry) => !entry.roles || entry.roles.includes(role);
  const groups = GROUPS.filter(allowed).map((group) => ({ ...group, items: group.items.filter(allowed) }));

  function handleClick(event, key) {
    event.preventDefault(); // stop the real navigation so the state isn't reset
    onNavigate(key);
  }

  // Ends the session on the server, then reloads. With no session, the app shows the login screen.
  async function handleLogout() {
    try {
      await fetch("/api/auth/signout", { method: "POST", credentials: "same-origin" });
    } catch {}
    window.location.href = "/";
  }

  return (
    <aside className={styles.sidebar}>
      <div className={styles.logo}>
        <Image src={logo} alt="Wildcat Innovation Labs" className={styles.logoImg} priority />
      </div>

      <nav className={styles.nav} aria-label="Main">
        {groups.map((group) => (
          <div key={group.label} className={styles.group}>
            <p className={styles.groupLabel}>{group.label}</p>
            <ul className={styles.items}>
              {group.items.map((item) => (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    prefetch={false}
                    onClick={(event) => handleClick(event, item.key)}
                    className={`${styles.item} ${item.key === active ? styles.itemActive : ""}`}
                    aria-current={item.key === active ? "page" : undefined}
                  >
                    <Icon name={item.icon} className={styles.itemIcon} />
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className={styles.user}>
        <div className={styles.userText}>
          <p className={styles.userName}>{user.name || "—"}</p>
          <p className={styles.userRole}>{user.roleLabel}</p>
        </div>
        <button
          type="button"
          className={styles.logout}
          onClick={handleLogout}
          aria-label="Log out"
          title="Log out"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </aside>
  );
}