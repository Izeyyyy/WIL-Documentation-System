import { createAdminClient } from "@/lib/supabase/admin";
import { createRepositoryClient } from "@/lib/repositories/base-repository";
import { ApiError } from "@/lib/utils/api-error";
import { fromDbError } from "@/lib/utils/db-error";
import { requireEnv } from "@/lib/utils/env";
import type { UserRole } from "@/types/database-enums";
import type { UserProfile } from "@/types/user";

export type CreateUserInput = { email: string; fullName?: string; role: UserRole };

const USER_COLUMNS = "id, email, full_name, role, is_active, last_login_at, created_at";

/**
 * UC-1.2 Add user. The auth user is created up front (email confirmed, no password) so the
 * profile id equals the id Google sign-in will use. The profile row is inserted with the
 * Administrator's own session, so RLS applies and the audit trigger records who added it.
 */
export async function createUser(input: CreateUserInput): Promise<UserProfile> {
  const email = input.email.trim().toLowerCase();
  const domain = requireEnv("ALLOWED_EMAIL_DOMAIN").toLowerCase();
  if (email.split("@").pop() !== domain) {
    throw new ApiError(`Use an email address ending in @${domain}.`, 400);
  }

  const supabase = await createRepositoryClient();
  const { data: existing, error: existingError } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();
  if (existingError) throw fromDbError(existingError, "Failed to check existing users.");
  if (existing) throw new ApiError("A user with this email already exists.", 409);

  const admin = createAdminClient();
  const { data: foundId, error: lookupError } = await admin.rpc("auth_user_id_by_email", { p_email: email });
  if (lookupError) throw fromDbError(lookupError, "Failed to look up the account.");

  let userId = foundId as string | null;
  let created = false;
  if (!userId) {
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    if (error || !data.user) {
      console.error("Auth user creation failed:", error);
      throw new ApiError("Failed to create the account. Try again.", 500);
    }
    userId = data.user.id;
    created = true;
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .insert({ id: userId, email, full_name: input.fullName?.trim() || null, role: input.role })
    .select(USER_COLUMNS)
    .single();

  if (error || !profile) {
    if (created) await admin.auth.admin.deleteUser(userId);
    if (error?.code === "23505") throw new ApiError("A user with this email already exists.", 409);
    throw fromDbError(error ?? { message: "no row" }, "Failed to add the user.");
  }
  return profile as UserProfile;
}
