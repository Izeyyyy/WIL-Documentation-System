"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import LoginForm, { INACTIVITY_MINUTES } from "@/modules/login/LoginForm";
import Dashboard from "@/modules/dashboard/Dashboard";
import MasterList from "@/modules/masterlist/MasterList";
import ReviewNewDocuments from "@/modules/review/ReviewNewDocument";
import IncompleteRecords from "@/modules/incomplete/IncompleteRecords";
import GenerateReport from "@/modules/generate/GenerateReport";
import ReportTemplates from "@/modules/templates/ReportTemplates";
import UsersAndRoles from "@/modules/usersandroles/UsersAndRoles";
import AuditLog from "@/modules/auditlog/AuditLog";
import ReferenceCodes from "@/modules/codes/ReferenceCodes";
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

const PAGES: Page[] = [
  "dashboard",
  "masterlist",
  "review",
  "incomplete",
  "generate",
  "templates",
  "users",
  "audit",
  "codes",
  "drive",
  "document",
];

type Me = { role: string; name?: string; email?: string; [key: string]: unknown };

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrator",
  staff: "Records Staff",
  viewer: "Viewer",
};

const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "scroll", "touchstart"];

export default function Home() {
  const [page, setPage] = useState<Page>("dashboard");
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function navigate(p?: string) {
    if (p === undefined) return;
    if (!(PAGES as string[]).includes(p) || p === page) return;
    window.history.pushState({ page: p }, "");
    setPage(p as Page);
  }

  function goBack() {
    if (page !== "dashboard") window.history.back();
  }

  // Browser Back/Forward buttons move between pages
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const p = e.state?.page;
      setPage(p && (PAGES as string[]).includes(p) ? p : "dashboard");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // 1. Check the session once on mount.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setMe(data && data.role ? data : null);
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
    setPage("dashboard");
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

  let view = <Dashboard role={role} user={user} onNavigate={navigate} />;

  if (page === "masterlist")
    view = <MasterList role={role} user={user} onNavigate={navigate} />;
  else if (page === "review")
    view = <ReviewNewDocuments role={role} user={user} onNavigate={navigate} />;
  else if (page === "incomplete")
    view = <IncompleteRecords role={role} user={user} onNavigate={navigate} />;
  else if (page === "generate")
    view = <GenerateReport role={role} user={user} me={me} onNavigate={navigate} />;
  else if (page === "templates")
    view = <ReportTemplates role={role} user={user} onNavigate={navigate} />;
  else if (page === "users")
    view = <UsersAndRoles role={role} user={user} onNavigate={navigate} />;
  else if (page === "audit")
    view = <AuditLog role={role} user={user} onNavigate={navigate} />;
  else if (page === "codes")
    view = <ReferenceCodes role={role} user={user} onNavigate={navigate} />;
  else if (page === "drive")
    view = <DriveConnections role={role} user={user} onNavigate={navigate} />;
  else if (page === "document")
    view = <DocumentDetail role={role} user={user} onNavigate={navigate} />;

  return (
    <>
      {view}
      {page !== "dashboard" && (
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