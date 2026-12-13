"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import LoginForm, { INACTIVITY_MINUTES } from "@/modules/login/LoginForm";
import Dashboard from "@/modules/dashboard/Dashboard";
import MasterList from "@/modules/masterlist/MasterList";
import ReviewNewDocuments from "@/modules/review/ReviewNewDocument";
import IncompleteRecords from "@/modules/incomplete/IncompleteRecords";
import GenerateReport from "@/modules/generate/GenerateReport";
import ReportTemplates from "@/modules/templates/ReportTemplates";
import UsersAndRoles from "@/modules/usersandroles/UsersAndRoles";
import AuditLog from "@/modules/auditlog/AuditLog";
import ReferenceCode from "@/modules/components/ReferenceCode";
import DriveConnections from "@/modules/driveconnections/DriveConnections";
import DocumentDetail from "@/modules/document/DocumentDetail";


type Page =
  | "dashboard"
  | "masterlist"
  | "review"
  | "incomplete"
  | "generate"
  | "templates"
  | "users"
  | "audit"
  | "codes"
  | "drive"
  | "document";

// Which roles may open each page. The API and RLS enforce the same rules; this only hides pages.
const ACCESS: Record<Page, string[]> = {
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
const PAGES = Object.keys(ACCESS) as Page[];

type View = { page: Page; params: Record<string, unknown> };

// Redirects (e.g. the Google OAuth callback) open a page with ?view=<page>&<params>.
// Read once on the first client render; the server render has no URL and shows nothing until sign-in is checked.
function initialView(): View {
  if (typeof window === "undefined") return { page: "dashboard", params: {} };
  const search = new URLSearchParams(window.location.search);
  const page = search.get("view");
  if (!page || !(PAGES as string[]).includes(page)) return { page: "dashboard", params: {} };
  search.delete("view");
  return { page: page as Page, params: Object.fromEntries(search) };
}

type Me = { role: string; name?: string; email?: string; [key: string]: unknown };

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrator",
  staff: "Records Staff",
  viewer: "Viewer",
};

const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "scroll", "touchstart"];

export default function Home() {
  const [{ page, params }, setView] = useState<View>(initialView);
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function navigate(p?: string, next: Record<string, unknown> = {}) {
    if (p === undefined) return;
    if (!(PAGES as string[]).includes(p) || (p === page && JSON.stringify(next) === JSON.stringify(params))) return;
    window.history.pushState({ page: p, params: next }, "");
    setView({ page: p as Page, params: next });
  }

  function goBack() {
    if (page !== "dashboard") window.history.back();
  }

  // Browser Back/Forward buttons move between pages
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const p = e.state?.page;
      const known = p && (PAGES as string[]).includes(p);
      setView(known ? { page: p, params: e.state?.params ?? {} } : { page: "dashboard", params: {} });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Strip ?view=... from the address bar once it has been read, so a reload starts clean.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("view")) {
      window.history.replaceState(initialView(), "", window.location.pathname);
    }
  }, []);

  // 1. Check the session once on mount.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        // /api/auth/me returns { success, message, data: profile }
        if (!cancelled) setMe(body?.data?.role ? body.data : null);
      })
      .catch(() => {
        if (!cancelled) setMe(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Inactivity timeout: only runs while signed in, and never navigates.
  const expire = useCallback(async () => {
    try {
      await fetch("/api/auth/signout", { method: "POST", credentials: "same-origin" });
    } catch {}
    setMe(null);
    setView({ page: "dashboard", params: {} });
    // Update the URL without a navigation/re-mount so LoginForm can show the message.
    window.history.replaceState(null, "", "/?reason=timeout");
  }, []);

  useEffect(() => {
    if (!me) return;
    const reset = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(expire, INACTIVITY_MINUTES * 60 * 1000);
    };

    reset();
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      if (timer.current) clearTimeout(timer.current);
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [me, expire]);

  if (loading) return null; // or a spinner
  if (!me) return <LoginForm />;

  const role = me.role;
  const user = {
    ...me,
    name: me.name || me.email || "",
    roleLabel: ROLE_LABELS[me.role] ?? me.role,
  };

  // Pages the role may not open fall back to the dashboard.
  const shown = ACCESS[page].includes(role) ? page : "dashboard";
  let view = <Dashboard role={role} user={user} onNavigate={navigate} />;

  if (shown === "masterlist")
    view = <MasterList role={role} user={user} params={params} onNavigate={navigate} />;
  else if (shown === "review")
    view = <ReviewNewDocuments role={role} user={user} onNavigate={navigate} />;
  else if (shown === "incomplete")
    view = <IncompleteRecords role={role} user={user} params={params} onNavigate={navigate} />;
  else if (shown === "generate")
    view = <GenerateReport role={role} user={user} me={me} onNavigate={navigate} />;
  else if (shown === "templates")
    view = <ReportTemplates role={role} user={user} onNavigate={navigate} />;
  else if (shown === "users")
    view = <UsersAndRoles role={role} user={user} onNavigate={navigate} />;
  else if (shown === "audit")
    view = <AuditLog role={role} user={user} onNavigate={navigate} />;
  else if (shown === "codes")
    view = <ReferenceCode role={role} user={user} onNavigate={navigate} />;
  else if (shown === "drive")
    view = <DriveConnections role={role} user={user} params={params} onNavigate={navigate} />;
  else if (shown === "document")
    view = <DocumentDetail role={role} user={user} params={params} onNavigate={navigate} />;

  return (
    <>
      {/* Keyed on params too, so a new filter or document re-initialises the page. */}
      <Fragment key={`${shown}:${JSON.stringify(params)}`}>{view}</Fragment>
      {shown !== "dashboard" && (
        <button
          type="button"
          onClick={goBack}
          aria-label="Go back to the previous page"
          style={{
            position: "fixed",
            left: 16,
            bottom: 16,
            zIndex: 50,
            padding: "8px 14px",
            border: "1px solid #dcdcd8",
            borderRadius: 8,
            background: "#fff",
            font: "500 14px Inter, sans-serif",
            cursor: "pointer",
            boxShadow: "0 1px 3px rgba(0,0,0,.12)",
          }}
        >
          ← Back
        </button>
      )}
    </>
  );
}