import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/services/authorization-service";
import { GOOGLE_SCOPES, STATE_COOKIE, VERIFIER_COOKIE, googleRedirectUri } from "@/lib/google/server";
import { handleApiError } from "@/lib/utils/handle-api-error";
import { requireEnv } from "@/lib/utils/env";


// Starts the Google OAuth app flow for Drive access (UC-1.5 step 1). Administrator only.
// A random state (CSRF) and a PKCE verifier are kept in short-lived httpOnly cookies.
export async function GET() {
  try {
    await requireRole(["admin"]);
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(48).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");

    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: requireEnv("GOOGLE_OAUTH_CLIENT_ID"),
      redirect_uri: googleRedirectUri(),
      response_type: "code",
      scope: GOOGLE_SCOPES.join(" "),
      access_type: "offline",
      prompt: "consent", // always return a refresh token
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    }).toString();

    const response = NextResponse.redirect(url);
    const cookie = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/api/google", maxAge: 600 };
    response.cookies.set(STATE_COOKIE, state, cookie);
    response.cookies.set(VERIFIER_COOKIE, verifier, cookie);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
