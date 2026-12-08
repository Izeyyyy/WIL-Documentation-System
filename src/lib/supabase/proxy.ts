
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isIdleExpired, LAST_SEEN_COOKIE, lastSeenCookieOptions } from "@/lib/session-activity";

// API routes that work without a session. Every other /api route needs one (and then checks
// the caller's role itself with requireRole).
const PUBLIC_API = ["/api/auth/google", "/api/auth/signout"];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );

          supabaseResponse = NextResponse.next({
            request,
          });

          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );

          // No-cache headers from @supabase/ssr: stop CDNs caching a response that sets a session cookie.
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          );
        },
      },
    }
  );

  const { data } = (await supabase.auth.getClaims()) ?? {};
  const path = request.nextUrl.pathname;
  const isApi = path.startsWith("/api/");

  if (data?.claims) {
    // The callback starts a fresh session and sets the cookie itself.
    if (path !== "/auth/callback" && isIdleExpired(request.cookies.get(LAST_SEEN_COOKIE)?.value, Date.now())) {
      await supabase.auth.signOut({ scope: "local" });
      const response = isApi
        ? NextResponse.json({ success: false, message: "Your session expired after 20 minutes of inactivity. Sign in again." }, { status: 401 })
        : NextResponse.redirect(new URL("/?reason=timeout", request.url));
      supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
      response.cookies.delete(LAST_SEEN_COOKIE);
      return response;
    }
    supabaseResponse.cookies.set(LAST_SEEN_COOKIE, String(Date.now()), lastSeenCookieOptions);
  } else if (isApi && !PUBLIC_API.includes(path)) {
    return NextResponse.json({ success: false, message: "Authentication required." }, { status: 401 });
  }

  return supabaseResponse;
}
