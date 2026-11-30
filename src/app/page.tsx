"use client";

import { useEffect, useState } from "react";
import LoginForm, { INACTIVITY_MINUTES } from "@/modules/login/LoginForm";
import Dashboard from "@/modules/dashboard/Dashboard";
import MasterList from "@/modules/masterlist/MasterList";
import ReviewNewDocuments from "@/modules/review/ReviewNewDocument";
import IncompleteRecords from "@/modules/incomplete/IncompleteRecords";
import GenerateReport from "@/modules/generate/GenerateReport";
import ReportTemplates from "@/modules/templates/ReportTemplates";
import UsersAndRoles from "@/modules/components/UsersAndRoles";
import ReferenceCode from "@/modules/components/ReferenceCode";
import DriveConnections from "@/modules/driveconnections/DriveConnections";
import AuditLog from "@/modules/auditlog/AuditLog";
import DocumentDetail from "@/modules/document/DocumentDetail";
import { ROLE_LABELS } from "@/modules/lib/api";

type Role = "admin" | "staff" | "viewer";
type Me = { id: string; email: string; full_name: string | null; role: Role };
type Params = Record<string, string>;

// Which roles may open each page. The API and RLS enforce the same rules; this only hides pages.
const PAGES: Record<string, Role[]> = {
  dashboard: ["admin", "staff", "viewer"],
  masterlist: ["admin", "staff", "viewer"],
  document: ["admin", "staff", "viewer"],
  review: ["admin", "staff"],
  incomplete: ["admin", "staff"],
  generate: ["admin", "staff"],
  templates: ["admin"],
  users: ["admin"],
  codes: ["admin"],
  drive: ["admin"],
  audit: ["admin"],
};

type ModuleProps = {
  role: Role;
  user: { name: string; roleLabel: string };
  me: Me;
  params: Params;
  onNavigate: (page?: string, params?: Params) => void;
};

const MODULES: Record<string, React.ComponentType<ModuleProps>> = {
  dashboard: Dashboard,
  masterlist: MasterList,
  document: DocumentDetail,
  review: ReviewNewDocuments,
  incomplete: IncompleteRecords,
  generate: GenerateReport,
  templates: ReportTemplates,
  users: UsersAndRoles,
  codes: ReferenceCode,
  drive: DriveConnections,
  audit: AuditLog,
};

export default function Home() {
  // undefined = still checking the session, null = signed out.
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [view, setView] = useState<{ page: string; params: Params }>({ page: "dashboard", params: {} });

  // Redirects (e.g. the Google OAuth callback) open a page with ?view=<page>&<params>.
  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    const page = search.get("view");
    if (!page) return;
    search.delete("view");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the URL on load
    setView({ page, params: Object.fromEntries(search) });
    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => setMe(body?.data ?? null))
      .catch(() => setMe(null));
  }, []);

  // Sign out after INACTIVITY_MINUTES with no input.
  useEffect(() => {
    if (!me) return;

    let timer: ReturnType<typeof setTimeout>;
    const signOut = async () => {
      await fetch("/api/auth/signout", { method: "POST" }).catch(() => {});
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears in-memory app state after sign-out
      window.location.assign("/?reason=timeout");
    };
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(signOut, INACTIVITY_MINUTES * 60_000);
    };
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];

    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [me]);

  if (me === undefined) return null;
  if (!me) return <LoginForm />;

  const role = me.role;
  // Pages the role may not open fall back to the dashboard.
  const navigate = (page?: string, params: Params = {}) => {
    if (page && PAGES[page]?.includes(role)) setView({ page, params });
  };
  const page = PAGES[view.page]?.includes(role) ? view.page : "dashboard";
  const Module = MODULES[page];
  const user = { name: me.full_name || me.email, roleLabel: ROLE_LABELS[role] };

  // Keyed on params too, so a new search or filter link re-initialises the page.
  return <Module key={`${page}:${JSON.stringify(view.params)}`} role={role} user={user} me={me} params={view.params} onNavigate={navigate} />;
}
