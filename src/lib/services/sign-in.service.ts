import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/services/audit.service";
import { requireEnv } from "@/lib/utils/env";

export type SignInFailure = "domain" | "not_registered";
export type SignInDecision = { ok: true; bootstrap: boolean } | { ok: false; reason: SignInFailure };

/** Pure rules for UC-1.1: configured domain, active profile, or first-Administrator bootstrap. */
export function decideSignIn(input: {
  email: string;
  profile: { is_active: boolean } | null;
  allowedDomain: string;
  bootstrapEmail?: string;
  hasActiveAdmin: boolean;
}): SignInDecision {
  const email = input.email.trim().toLowerCase();
  if (email.split("@").pop() !== input.allowedDomain.trim().toLowerCase()) {
    return { ok: false, reason: "domain" };
  }
  if (input.profile?.is_active) return { ok: true, bootstrap: false };
  if (
    !input.profile &&
    !input.hasActiveAdmin &&
    input.bootstrapEmail &&
    email === input.bootstrapEmail.trim().toLowerCase()
  ) {
    return { ok: true, bootstrap: true };
  }
  return { ok: false, reason: "not_registered" };
}

/**
 * Applies the sign-in rules after Google returns. Writes the audit entry, last_login_at and,
 * for the very first Administrator, the profile. Auth users with no profile are deleted so
 * the system keeps no personal data about people who are not registered (RA 10173).
 */
export async function completeSignIn(user: User): Promise<SignInDecision> {
  const admin = createAdminClient();
  const email = (user.email ?? "").toLowerCase();

  const { data: profile, error } = await admin
    .from("profiles")
    .select("id, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;

  let hasActiveAdmin = true;
  if (!profile) {
    const { count, error: countError } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin")
      .eq("is_active", true);
    if (countError) throw countError;
    hasActiveAdmin = (count ?? 0) > 0;
  }

  const decision = decideSignIn({
    email,
    profile,
    allowedDomain: requireEnv("ALLOWED_EMAIL_DOMAIN"),
    bootstrapEmail: process.env.BOOTSTRAP_ADMIN_EMAIL,
    hasActiveAdmin,
  });

  if (!decision.ok) {
    await logAudit({
      actorId: profile?.id ?? null,
      action: "SIGN_IN_FAILED",
      entityType: "auth",
      entityId: null,
      newValues: { email, reason: decision.reason },
    });
    if (!profile) {
      const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
      if (deleteError) console.error("Could not delete unregistered auth user:", deleteError);
    }
    return decision;
  }

  if (decision.bootstrap) {
    const { error: insertError } = await admin.from("profiles").insert({
      id: user.id,
      email,
      full_name: (user.user_metadata?.full_name as string | undefined) ?? null,
      role: "admin",
    });
    // 23505: a parallel first sign-in already created it.
    if (insertError && insertError.code !== "23505") throw insertError;
  }

  const { error: loginError } = await admin
    .from("profiles")
    .update({ last_login_at: new Date().toISOString() })
    .eq("id", user.id);
  if (loginError) console.error("last_login_at update failed:", loginError);

  await logAudit({
    actorId: user.id,
    action: "SIGN_IN",
    entityType: "auth",
    entityId: null,
    newValues: decision.bootstrap ? { email, bootstrap_admin: true } : { email },
  });
  return decision;
}
