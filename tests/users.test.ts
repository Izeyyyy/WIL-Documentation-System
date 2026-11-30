import { test, mock, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.ALLOWED_EMAIL_DOMAIN = "gmail.com";

let existingProfile: object | null = null;
let authUserId: string | null = null;
let insertError: { code?: string; message: string } | null = null;
const createdAuthUsers: string[] = [];
const deletedAuthUsers: string[] = [];
const inserted: Record<string, unknown>[] = [];

const userClient = {
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existingProfile, error: null }) }) }),
    insert: (row: Record<string, unknown>) => {
      inserted.push(row);
      return { select: () => ({ single: async () => (insertError ? { data: null, error: insertError } : { data: row, error: null }) }) };
    },
  }),
};
const adminClient = {
  rpc: async () => ({ data: authUserId, error: null }),
  auth: {
    admin: {
      createUser: async ({ email }: { email: string }) => {
        createdAuthUsers.push(email);
        return { data: { user: { id: "new-auth-id" } }, error: null };
      },
      deleteUser: async (id: string) => void deletedAuthUsers.push(id),
    },
  },
};

mock.module("@/lib/repositories/base-repository", { namedExports: { createRepositoryClient: async () => userClient } });
mock.module("@/lib/supabase/admin", { namedExports: { createAdminClient: () => adminClient } });

const { createUser } = await import("@/lib/services/user.service");

beforeEach(() => {
  existingProfile = null;
  authUserId = null;
  insertError = null;
  createdAuthUsers.length = deletedAuthUsers.length = inserted.length = 0;
});

async function statusOf(promise: Promise<unknown>) {
  try {
    await promise;
    return 201;
  } catch (error) {
    return (error as { statusCode: number }).statusCode;
  }
}

test("email outside the configured domain is rejected", async () => {
  assert.equal(await statusOf(createUser({ email: "a@cit.edu", role: "staff" })), 400);
  assert.equal(createdAuthUsers.length, 0);
});

test("duplicate email is rejected before any account is created", async () => {
  existingProfile = { id: "x" };
  assert.equal(await statusOf(createUser({ email: "A@Gmail.com", role: "staff" })), 409);
  assert.equal(createdAuthUsers.length, 0);
});

test("new user gets an auth account and a lower-cased profile", async () => {
  await createUser({ email: "New.Person@Gmail.com", fullName: " New Person ", role: "viewer" });
  assert.deepEqual(createdAuthUsers, ["new.person@gmail.com"]);
  assert.deepEqual(inserted[0], { id: "new-auth-id", email: "new.person@gmail.com", full_name: "New Person", role: "viewer" });
});

test("an existing auth user (earlier refused sign-in) is reused", async () => {
  authUserId = "old-auth-id";
  await createUser({ email: "b@gmail.com", role: "staff" });
  assert.equal(createdAuthUsers.length, 0);
  assert.equal(inserted[0].id, "old-auth-id");
});

test("a failed profile insert removes the auth account it just created", async () => {
  insertError = { code: "23505", message: "duplicate key value violates unique constraint" };
  assert.equal(await statusOf(createUser({ email: "c@gmail.com", role: "staff" })), 409);
  assert.deepEqual(deletedAuthUsers, ["new-auth-id"]);
});
