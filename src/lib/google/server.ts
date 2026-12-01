import { GoogleApiError, GoogleAuthError, GoogleClient, GoogleRateLimitError } from "@shared/google.ts";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/utils/api-error";
import { requireEnv } from "@/lib/utils/env";

export const GOOGLE_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/drive"];
export const googleRedirectUri = () => `${requireEnv("NEXT_PUBLIC_SITE_URL").replace(/\/$/, "")}/api/google/callback`;

/** Google client for the connected Drive account. The refresh token never leaves the server. */
export async function getGoogleClient(): Promise<GoogleClient> {
  const { data: refreshToken, error } = await createAdminClient().rpc("get_drive_refresh_token");
  if (error) throw new ApiError("Failed to read the Google connection.", 500);
  if (!refreshToken) throw new ApiError("Google Drive is not connected. An Administrator must connect it on the Drive Connection screen.", 409);
  return new GoogleClient({
    clientId: requireEnv("GOOGLE_OAUTH_CLIENT_ID"),
    clientSecret: requireEnv("GOOGLE_OAUTH_CLIENT_SECRET"),
    refreshToken: refreshToken as string,
  });
}

/**
 * Runs a Google call and turns Google failures into messages that say how to fix them.
 * invalid_grant (expired Testing-mode token) also flags the connection for reconnection.
 */
export async function withGoogle<T>(fn: (google: GoogleClient) => Promise<T>, notFound?: string): Promise<T> {
  try {
    return await fn(await getGoogleClient());
  } catch (error) {
    if (error instanceof GoogleAuthError) {
      await createAdminClient().rpc("mark_drive_needs_reconnect", { p_message: error.message });
      throw new ApiError(error.message, 409);
    }
    if (error instanceof GoogleRateLimitError) throw new ApiError(error.message, 503);
    if (error instanceof GoogleApiError && (error.status === 403 || error.status === 404)) {
      throw new ApiError(
        notFound ?? "Google could not find that item or refused access. The connected Google account must be a member of the Shared Drive (or have access to the folder).",
        400
      );
    }
    if (error instanceof GoogleApiError) throw new ApiError(`Google Drive error: ${error.message}`, 502);
    throw error;
  }
}

export const STATE_COOKIE = "wil_google_state";
export const VERIFIER_COOKIE = "wil_google_verifier";
