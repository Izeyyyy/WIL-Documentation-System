import { test, mock } from "node:test";
import assert from "node:assert/strict";

let callerRole = "admin";
const writes: [string, unknown][] = [];

mock.module("@/lib/services/authorization-service", {
  namedExports: {
    requireRole: async (roles: string[]) => {
      if (!roles.includes(callerRole)) {
        const { ApiError } = await import("@/lib/utils/api-error");
        throw new ApiError("You do not have permission to perform this action.", 403);
      }
      return { id: "u1" };
    },
  },
});
mock.module("@/lib/supabase/server", {
  namedExports: {
    createClient: async () => ({
      from: (table: string) => ({
        insert: (row: unknown) => {
          writes.push([table, row]);
          return { select: () => ({ single: async () => ({ data: row, error: null }) }) };
        },
        select: () => ({ order: () => ({ eq: async () => ({ data: [], error: null }), then: (r: (v: unknown) => void) => r({ data: [], error: null }) }) }),
      }),
    }),
  },
});

const svc = await import("@/lib/services/reference-codes.service");
const categories = await import("@/app/api/reference-codes/categories/route");

const ok = (schema: Parameters<typeof svc.parse>[0], body: unknown) => {
  try {
    svc.parse(schema, body);
    return true;
  } catch {
    return false;
  }
};

test("category code is exactly three letters, purpose code is [ABC] + digit", () => {
  assert.ok(ok(svc.categoryCreateSchema, { code: "evt", name: "Events" }), "lower case is upper-cased");
  for (const code of ["EV", "EVTS", "E1T", ""]) assert.ok(!ok(svc.categoryCreateSchema, { code, name: "x" }), code);
  assert.ok(ok(svc.purposeCreateSchema, { code: "B5", group_name: "University", name: "Others" }));
  for (const code of ["D1", "A10", "AA", "1A"]) assert.ok(!ok(svc.purposeCreateSchema, { code, group_name: "Internal", name: "x" }), code);
});

test("rule pattern must be a valid regular expression", () => {
  const rule = { match_on: "filename", category_code: "EVT", purpose_code: "A0" };
  assert.ok(ok(svc.ruleCreateSchema, { ...rule, pattern: "^Events/.*report" }));
  assert.ok(!ok(svc.ruleCreateSchema, { ...rule, pattern: "([" }));
  assert.ok(!ok(svc.ruleCreateSchema, { ...rule, pattern: "x", match_on: "body" }));
});

test("only Administrators add codes or list inactive ones", async () => {
  callerRole = "staff";
  const post = () => categories.POST(new Request("https://t/api", { method: "POST", body: JSON.stringify({ code: "NEW", name: "New" }) }));
  assert.equal((await post()).status, 403);
  assert.equal((await categories.GET(new Request("https://t/api?all=1"))).status, 403);
  assert.equal(writes.length, 0);

  callerRole = "admin";
  assert.equal((await post()).status, 201);
  assert.deepEqual(writes.at(-1), ["categories", { code: "NEW", name: "New" }]);
});
