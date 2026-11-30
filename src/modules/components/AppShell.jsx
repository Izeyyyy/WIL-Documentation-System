import Sidebar from "./Sidebard";
import TopBar from "./TopBar";
import shell from "@/Assets/css/Dashboard.module.css";

/** Sidebar + top bar + content, as used by every page. */
export default function AppShell({ role, user, active, section, page, onNavigate, children }) {
  return (
    <div className={shell.shell}>
      <Sidebar role={role} active={active} user={user} onNavigate={onNavigate} />
      <div className={shell.main}>
        <TopBar section={section} page={page} user={user} onSearch={(q) => onNavigate?.("masterlist", { q })} />
        <main className={shell.content}>{children}</main>
      </div>
    </div>
  );
}
