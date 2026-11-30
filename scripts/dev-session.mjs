// Development helper: creates (if needed) a test profile and prints a Cookie header for a real
// Supabase session, so API routes can be exercised per role without a browser.
// Uses an admin-generated magic link; no email is sent and no Auth setting is changed.
//
//   node --env-file=.env.local scripts/dev-session.mjs <email> <admin|staff|viewer> > cookie.txt
//   curl -H "Cookie: $(cat cookie.txt)" http://localhost:3000/api/auth/me
//
// Never use against production. Test profiles are named "E2E ..." so they are easy to spot.
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const [email, role] = process.argv.slice(2);
if (!email || !["admin", "staff", "viewer"].includes(role)) {
  console.error("usage: dev-session.mjs <email> <admin|staff|viewer>");
  process.exit(2);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

let { data: userId } = await admin.rpc("auth_user_id_by_email", { p_email: email });
if (!userId) {
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  userId = data.user.id;
}
const { error: profileError } = await admin.from("profiles").upsert(
  { id: userId, email: email.toLowerCase(), full_name: `E2E ${role}`, role, is_active: true },
  { onConflict: "id" }
);
if (profileError) throw profileError;

const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
if (linkError) throw linkError;

const jar = new Map();
const client = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (cookies) => cookies.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
  },
});
const { error: otpError } = await client.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
if (otpError) throw otpError;

jar.set("wil_last_seen", String(Date.now()));
process.stdout.write([...jar].map(([name, value]) => `${name}=${value}`).join("; "));
