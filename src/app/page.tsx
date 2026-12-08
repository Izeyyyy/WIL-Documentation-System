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
  "document"  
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
  const [params, setParams] = useState<Record<string, unknown>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function navigate(p?: string, next: Record<string, unknown> = {}) {
    if (p === undefined) return;
    if ((PAGES as string[]).includes(p)) {
      setPage(p as Page);
      setParams(next);
    }
  }

  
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
    setPage("dashboard");
    setParams({});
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

  if (page === "masterlist")
    return <MasterList role={role} user={user} params={params} onNavigate={navigate} />;
  if (page === "review")
    return <ReviewNewDocuments role={role} user={user} onNavigate={navigate} />;
  if (page === "incomplete")
    return <IncompleteRecords role={role} user={user} params={params} onNavigate={navigate} />;
  if (page === "generate")
    return <GenerateReport role={role} user={user} me={me} onNavigate={navigate} />;
  if (page === "templates")
    return <ReportTemplates role={role} user={user} onNavigate={navigate} />;
  if (page === "users")
    return <UsersAndRoles role={role} user={user} onNavigate={navigate} />;
  if (page === "audit")
    return <AuditLog role={role} user={user} onNavigate={navigate} />;
  if (page === "codes")
    return <ReferenceCode role={role} user={user} onNavigate={navigate} />;
  if (page === "drive")
    return <DriveConnections role={role} user={user} onNavigate={navigate} />;
  if (page === "document")
    return <DocumentDetail role={role} user={user} onNavigate={navigate} />;    
  
  return <Dashboard role={role} user={user} onNavigate={navigate} />;
}