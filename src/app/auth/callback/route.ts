import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { completeSignIn } from "@/lib/services/sign-in.service";
import { LAST_SEEN_COOKIE, lastSeenCookieOptions } from "@/lib/session-activity";

// Google sends the user back here. Only active profiles in the configured domain stay signed in.
export async function GET(request: NextRequest) {
  const fail = (code: string) =>
    NextResponse.redirect(new URL(`/?error=${code}`, request.url));

  const code = request.nextUrl.searchParams.get("code");
  if (!code) return fail("oauth_failed");

  const supabase = await createClient();

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.error("Google sign-in callback failed:", error);
    return fail("oauth_failed");
  }

  try {
    const decision = await completeSignIn(data.user);
    if (!decision.ok) {
      await supabase.auth.signOut({ scope: "local" });
      return fail(decision.reason);
    }
  } catch (signInError) {
    console.error("Sign-in checks failed:", signInError);
    await supabase.auth.signOut({ scope: "local" });
    return fail("oauth_failed");
  }

  (await cookies()).set(LAST_SEEN_COOKIE, String(Date.now()), lastSeenCookieOptions);
  return NextResponse.redirect(new URL("/", request.url));
}
