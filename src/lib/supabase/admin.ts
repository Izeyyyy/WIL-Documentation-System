import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import { requireEnv } from "@/lib/utils/env";

/**
 * Service-role client: bypasses RLS. Server code only, and only for what users must not do
 * themselves (audit writes, sign-in bookkeeping, auth-user admin, Vault, the sync job).
 */
export function createAdminClient() {
  return createSupabaseClient<Database>(
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requireEnv("SUPABASE_SECRET_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}
