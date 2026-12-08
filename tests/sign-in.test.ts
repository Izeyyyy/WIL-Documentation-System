import { test } from "node:test";
import assert from "node:assert/strict";
import { decideSignIn } from "@/lib/services/sign-in.service";

const base = { allowedDomain: "gmail.com", bootstrapEmail: "Boss@Gmail.com", hasActiveAdmin: true };

test("only the configured domain may sign in", () => {
  assert.deepEqual(decideSignIn({ ...base, email: "a@cit.edu", profile: { is_active: true } }), { ok: false, reason: "domain" });
  assert.deepEqual(decideSignIn({ ...base, email: "a@gmail.com.evil.com", profile: { is_active: true } }), { ok: false, reason: "domain" });
  assert.deepEqual(decideSignIn({ ...base, email: "A@GMAIL.COM", profile: { is_active: true } }), { ok: true, bootstrap: false });
});

test("missing or inactive profiles are refused", () => {
  assert.deepEqual(decideSignIn({ ...base, email: "a@gmail.com", profile: null }), { ok: false, reason: "not_registered" });
  assert.deepEqual(decideSignIn({ ...base, email: "a@gmail.com", profile: { is_active: false } }), { ok: false, reason: "not_registered" });
});

test("bootstrap admin only while no active admin exists and no profile is set", () => {
  assert.deepEqual(decideSignIn({ ...base, email: "boss@gmail.com", profile: null, hasActiveAdmin: false }), { ok: true, bootstrap: true });
  assert.deepEqual(decideSignIn({ ...base, email: "boss@gmail.com", profile: null, hasActiveAdmin: true }), { ok: false, reason: "not_registered" });
  assert.deepEqual(decideSignIn({ ...base, email: "boss@gmail.com", profile: { is_active: false }, hasActiveAdmin: false }), { ok: false, reason: "not_registered" });
  assert.deepEqual(decideSignIn({ ...base, email: "other@gmail.com", profile: null, hasActiveAdmin: false }), { ok: false, reason: "not_registered" });
  assert.deepEqual(decideSignIn({ ...base, bootstrapEmail: undefined, email: "boss@gmail.com", profile: null, hasActiveAdmin: false }), { ok: false, reason: "not_registered" });
});
