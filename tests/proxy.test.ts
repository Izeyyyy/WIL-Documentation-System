import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

const noCache = { "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0", Expires: "0", Pragma: "no-cache" };
let claims: object | null = null;
let signOuts = 0;

type SetAll = (cookies: { name: string; value: string; options: object }[], headers: Record<string, string>) => void;

mock.module("@supabase/ssr", {
  namedExports: {
    createServerClient: (_url: string, _key: string, { cookies }: { cookies: { setAll: SetAll } }) => ({
      auth: {
        getClaims: async () => {
          cookies.setAll([{ name: "sb-token", value: "abc", options: {} }], noCache);
          return { data: claims ? { claims } : null };
        },
        signOut: async () => {
          signOuts++;
          cookies.setAll([{ name: "sb-token", value: "", options: { maxAge: 0 } }], noCache);
        },
      },
    }),
  },
});

const { updateSession } = await import("@/lib/supabase/proxy");

function request(path: string, lastSeen?: number) {
  const req = new NextRequest(`https://example.test${path}`);
  if (lastSeen !== undefined) req.cookies.set("wil_last_seen", String(lastSeen));
  return req;
}

test("updateSession copies Supabase no-cache headers onto the response", async () => {
  claims = null;
  const response = await updateSession(request("/"));
  for (const [key, value] of Object.entries(noCache)) assert.equal(response.headers.get(key), value);
  assert.equal(response.cookies.get("sb-token")?.value, "abc");
});

test("API routes need a session, except sign-in and sign-out", async () => {
  claims = null;
  assert.equal((await updateSession(request("/api/documents"))).status, 401);
  assert.equal((await updateSession(request("/api/auth/google"))).status, 200);
  assert.equal((await updateSession(request("/api/auth/signout"))).status, 200);
});

test("an active session refreshes the last-seen cookie", async () => {
  claims = { sub: "u1" };
  const response = await updateSession(request("/api/documents", Date.now() - 60_000));
  assert.equal(response.status, 200);
  assert.ok(Number(response.cookies.get("wil_last_seen")?.value) > Date.now() - 5_000);
});

test("after 20 idle minutes the session is ended on the server", async () => {
  claims = { sub: "u1" };
  signOuts = 0;
  const stale = Date.now() - 21 * 60_000;

  const api = await updateSession(request("/api/documents", stale));
  assert.equal(api.status, 401);
  assert.equal(api.cookies.get("sb-token")?.value, "");

  const page = await updateSession(request("/", stale));
  assert.equal(page.status, 307);
  assert.equal(page.headers.get("location"), "https://example.test/?reason=timeout");

  assert.equal((await updateSession(request("/"))).status, 307, "missing cookie counts as expired");
  assert.equal(signOuts, 3);
  assert.equal((await updateSession(request("/auth/callback", stale))).status, 200, "callback is exempt");
});
