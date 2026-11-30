import { test, mock } from "node:test";
import assert from "node:assert/strict";

let rpcResult: { data: unknown; error: { code?: string; message: string } | null } = { data: null, error: null };
const rpcCalls: [string, Record<string, unknown>][] = [];

mock.module("@/lib/supabase/server", {
  namedExports: {
    createClient: async () => ({
      rpc: async (name: string, args: Record<string, unknown>) => {
        rpcCalls.push([name, args]);
        return rpcResult;
      },
    }),
  },
});
mock.module("@/lib/services/authorization-service", { namedExports: { requireRole: async () => ({ id: "staff-1" }) } });
mock.module("@/lib/services/document.service", { namedExports: { writeCodeNow: async () => true } });

const { POST } = await import("@/app/api/documents/register/route");

function post(body: unknown) {
  return POST(new Request("https://app.test/api/documents/register", { method: "POST", body: JSON.stringify(body) }));
}

const valid = { driveFileId: "drive-1", categoryCode: "EVT", purposeCode: "A0" };

test("registration calls register_document with a confirmed code", async () => {
  rpcResult = { data: { id: "d1", document_code: "WIL-EVT-A0-2026-001" }, error: null };
  const res = await post({ ...valid, title: "Launch" });
  assert.equal(res.status, 201);
  assert.deepEqual(rpcCalls.at(-1), ["register_document", {
    p_drive_file_id: "drive-1", p_category: "EVT", p_purpose: "A0", p_code_status: "confirmed",
    p_title: "Launch", p_description: undefined, p_document_date: undefined,
  }]);
});

test("client-supplied file metadata and malformed codes are rejected", async () => {
  for (const bad of [
    { ...valid, mimeType: "application/pdf" },
    { ...valid, webViewLink: "javascript:alert(1)" },
    { ...valid, categoryCode: "evt" },
    { ...valid, purposeCode: "D1" },
    { ...valid, documentDate: "31/12/2026" },
  ]) {
    assert.equal((await post(bad)).status, 400, JSON.stringify(bad));
  }
});

test("database rule errors keep their message and map to HTTP status", async () => {
  rpcResult = { data: null, error: { code: "22023", message: "Excluded or removed files cannot be registered." } };
  let res = await post(valid);
  assert.equal(res.status, 400);
  assert.equal((await res.json()).message, "Excluded or removed files cannot be registered.");

  rpcResult = { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } };
  res = await post(valid);
  assert.equal(res.status, 409);
  assert.doesNotMatch((await res.json()).message, /violates/);

  const errorLog = mock.method(console, "error", () => {});
  rpcResult = { data: null, error: { code: "XX000", message: "internal" } };
  assert.equal((await post(valid)).status, 500);
  errorLog.mock.restore();
});
