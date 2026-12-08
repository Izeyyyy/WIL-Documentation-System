import { createClient } from "@/lib/supabase/server";
import { fromDbError } from "@/lib/utils/db-error";
import type { UserRole } from "@/types/database-enums";

/** UC-3.3: every number is computed live by the database (view + RPC), nothing is stored. */
export async function getDashboard(role: UserRole) {
  const supabase = await createClient();
  const reviewer = role !== "viewer";
  const [summary, breakdown, runs, config, reports] = await Promise.all([
    supabase.from("dashboard_summary").select("*").single(),
    supabase.rpc("dashboard_breakdown"),
    supabase.from("sync_runs").select("status,started_at,finished_at,files_added,files_updated,files_removed,warning,error_message").order("started_at", { ascending: false }).limit(5),
    supabase.from("drive_config").select("status,last_synced_at,poll_interval_minutes").eq("id", 1).maybeSingle(),
    reviewer
      ? supabase.from("generated_reports").select("id,title,generated_at,document_id,documents(document_code),report_templates(name)").eq("status", "generated").order("generated_at", { ascending: false }).limit(5)
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const r of [summary, breakdown, runs, reports]) if (r.error) throw fromDbError(r.error, "Failed to load the dashboard.");

  const s = summary.data!;
  const lastFinished = runs.data?.find((r) => r.status !== "running") ?? null;
  return {
    stats: {
      totalDocuments: s.total_documents,
      reportsThisMonth: reviewer ? s.reports_this_month : null,
      // Viewers do not see the review counts (UC-3.3).
      needsClassification: reviewer ? s.needs_classification : null,
      provisionalCodes: reviewer ? s.provisional_codes : null,
      incompleteRecords: reviewer ? s.incomplete_records : null,
    },
    categories: (breakdown.data ?? []).filter((b) => b.kind === "category").map(({ code, name, total }) => ({ code, name, total })),
    purposes: (breakdown.data ?? []).filter((b) => b.kind === "purpose").map(({ code, name, total }) => ({ code, name, total })),
    sync: {
      running: runs.data?.[0]?.status === "running",
      lastRun: lastFinished,
      // drive_config is readable by staff and admins only; viewers see the last run.
      connection: config.data?.status ?? null,
      lastSyncedAt: config.data?.last_synced_at ?? lastFinished?.finished_at ?? null,
      pollIntervalMinutes: config.data?.poll_interval_minutes ?? null,
    },
    recentReports: reports.data ?? [],
  };
}
