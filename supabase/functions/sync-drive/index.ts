// sync-drive: runs a Drive scan/sync (UC-1.5 initial scan, UC-2.1). Called by pg_cron (with the
// secret key) and by the app's Sync Now / Save (with the signed-in user's access token).
// The caller's own credentials start the run, so begin_sync_run enforces the role in the
// database; the work then runs in the background with the service role.
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { executeSync, supabaseSyncDb } from "../_shared/sync.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Authentication required." }, 401);

  const body = await req.json().catch(() => ({}));
  const trigger = ["initial", "scheduled", "manual"].includes(body.trigger) ? body.trigger : "manual";
  const full = Boolean(body.full) || trigger === "initial";

  // A secret key acts as the service role (cron); anything else is a user JWT checked by RLS/RPC.
  const caller = token.startsWith("sb_secret_")
    ? createClient(url, token, { auth: { persistSession: false } })
    : createClient(url, anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });

  if (trigger === "scheduled") {
    // Skip quietly when nothing is configured yet or the connection needs an Administrator.
    const { data } = await caller.from("drive_config").select("root_id,status").eq("id", 1).maybeSingle();
    if (!data?.root_id || data.status !== "connected") return json({ skipped: "Drive is not connected." });
  }

  const { data: runId, error } = await caller.rpc("begin_sync_run", { p_trigger: trigger, p_full_rescan: full });
  if (error) {
    const status = error.code === "42501" ? 403 : error.code === "55P03" ? 409 : 500;
    return json({ error: error.message }, status);
  }

  const db = supabaseSyncDb(createClient(url, serviceKey, { auth: { persistSession: false } }));
  EdgeRuntime.waitUntil(
    executeSync({
      db,
      runId,
      fullRescan: full,
      clientId: Deno.env.get("GOOGLE_OAUTH_CLIENT_ID")!,
      clientSecret: Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET")!,
    }).then((r) => console.log(JSON.stringify({ runId, ...r })))
  );
  return json({ runId }, 202);
});
