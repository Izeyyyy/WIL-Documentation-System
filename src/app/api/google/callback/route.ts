import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/services/authorization-service";
import { logAudit } from "@/lib/services/audit.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { STATE_COOKIE, VERIFIER_COOKIE, googleRedirectUri } from "@/lib/google/server";
import { requireEnv } from "@/lib/utils/env";

function sameString(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// Google returns here after consent. Stores the refresh token in Vault (server-side only).
export async function GET(request: NextRequest) {
  const done = (query: string) => {
    const response = NextResponse.redirect(new URL(`/?view=drive&${query}`, request.url));
    response.cookies.delete({ name: STATE_COOKIE, path: "/api/google" });
    response.cookies.delete({ name: VERIFIER_COOKIE, path: "/api/google" });
    return response;
  };
  const fail = async (actorId: string | null, reason: string) => {
    await logAudit({ actorId, action: "DRIVE_CONNECTION_FAILED", entityType: "drive_config", entityId: "1", newValues: { reason } });
    return done(`drive_error=${encodeURIComponent(reason)}`);
  };

  let actorId: string | null = null;
  try {
    actorId = (await requireRole(["admin"])).id;
  } catch {
    return done("drive_error=Only+an+Administrator+can+connect+Google+Drive.");
  }

  const params = request.nextUrl.searchParams;
  const state = params.get("state") ?? "";
  const expected = request.cookies.get(STATE_COOKIE)?.value ?? "";
  const verifier = request.cookies.get(VERIFIER_COOKIE)?.value;
  if (!expected || !verifier || !sameString(state, expected)) {
    return fail(actorId, "The connection request expired or did not come from this app. Click Connect Google Drive again.");
  }
  if (params.get("error")) return fail(actorId, `Google did not grant access (${params.get("error")}). Click Connect Google Drive and allow access.`);

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.get("code") ?? "",
      client_id: requireEnv("GOOGLE_OAUTH_CLIENT_ID"),
      client_secret: requireEnv("GOOGLE_OAUTH_CLIENT_SECRET"),
      redirect_uri: googleRedirectUri(),
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  const tokens = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok) return fail(actorId, `Google refused the sign-in code (${tokens.error ?? tokenRes.status}). Try connecting again.`);
  if (!String(tokens.scope ?? "").includes("https://www.googleapis.com/auth/drive")) {
    return fail(actorId, "Google Drive access was not granted. Connect again and tick the Google Drive permission.");
  }
  if (!tokens.refresh_token) {
    return fail(actorId, "Google did not return a refresh token. Remove this app at myaccount.google.com/permissions, then connect again.");
  }

  // The id_token comes straight from Google's token endpoint over TLS; only the email is read.
  const email = JSON.parse(Buffer.from(String(tokens.id_token).split(".")[1] ?? "", "base64url").toString() || "{}").email ?? null;
  const { error } = await createAdminClient().rpc("set_drive_refresh_token", { p_token: tokens.refresh_token, p_email: email });
  if (error) {
    console.error("Storing the Drive refresh token failed:", error);
    return fail(actorId, "The Google connection could not be saved. Try again.");
  }

  await logAudit({ actorId, action: "DRIVE_CONNECTED", entityType: "drive_config", entityId: "1", newValues: { google_account_email: email } });
  return done("drive=connected");
}
