import { createClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/utils/api-error";
import { fromDbError } from "@/lib/utils/db-error";
import { requireEnv } from "@/lib/utils/env";

/**
 * Starts a sync run in the sync-drive Edge Function and returns its run id at once; the run
 * continues in the background. The caller's own access token is forwarded, so begin_sync_run
 * checks the role in the database and records who started it.
 */
export async function startSync(trigger: "initial" | "manual", fullRescan: boolean): Promise<{ runId: number }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new ApiError("Authentication required.", 401);

  const res = await fetch(`${requireEnv("NEXT_PUBLIC_SUPABASE_URL")}/functions/v1/sync-drive`, {
    method: "POST",
    headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ trigger, full: fullRescan }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 404) throw new ApiError("The sync service is not deployed yet (sync-drive Edge Function).", 503);
    throw new ApiError(body.error ?? `The sync could not start (${res.status}).`, res.status >= 500 ? 502 : res.status);
  }
  return { runId: body.runId };
}

export async function getSyncRuns(limit = 20) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sync_runs")
    .select("*")
    .order("started_at", { ascending: false })
    .limit(limit);
  if (error) throw fromDbError(error, "Failed to load sync runs.");
  return data;
}
