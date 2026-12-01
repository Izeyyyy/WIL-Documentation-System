import { test, mock } from "node:test";
import assert from "node:assert/strict";

let updatedRow: object | null = null;
let exists = true;
const rpcs: [string, Record<string, unknown>][] = [];
const audits: Record<string, unknown>[] = [];
const marked: string[] = [];
let googleFails = false;
const current = { id: "d1", category_code: "EVT", purpose_code: "A0", updated_at: "t0", drive_files: { app_properties_synced: true } };

const chain = (result: () => unknown) => {
  const q: Record<string, unknown> = {};
  for (const m of ["update", "select", "eq", "order", "limit"]) q[m] = () => q;
  q.maybeSingle = async () => result();
  return q;
};

mock.module("@/lib/supabase/server", {
  namedExports: {
    createClient: async () => ({
      from: () => {
        let updating = false;
        const q = chain(() => (updating ? { data: updatedRow, error: null } : { data: exists ? current : null, error: null }));
        const update = q.update as () => unknown;
        q.update = () => ((updating = true), update());
        return q;
      },
      rpc: async (name: string, args: Record<string, unknown>) => {
        rpcs.push([name, args]);
        return { data: { id: "d1", drive_file_id: "f1", document_code: name === "correct_document_code" ? "WIL-ADM-B2-2026-001" : "WIL-EVT-A0-2026-001" }, error: null };
      },
    }),
  },
});
mock.module("@/lib/supabase/admin", {
  namedExports: { createAdminClient: () => ({ rpc: async (_n: string, a: { p_drive_file_id: string }) => void marked.push(a.p_drive_file_id) }) },
});
mock.module("@/lib/google/server", {
  namedExports: {
    withGoogle: async (fn: (g: unknown) => unknown) => {
      if (googleFails) throw new Error("Google Drive error: quota");
      return fn({ setDocumentCode: async () => ({}) });
    },
  },
});
mock.module("@/lib/services/audit.service", { namedExports: { logAudit: async (e: Record<string, unknown>) => void audits.push(e) } });

const svc = await import("@/lib/services/document.service");
const status = (p: Promise<unknown>) => p.then(() => 200, (e) => (e as { statusCode: number }).statusCode);

test("an edit based on a stale updated_at is refused with 409; a missing document is 404", async () => {
  updatedRow = null;
  exists = true;
  assert.equal(await status(svc.updateDocument("d1", { updated_at: "stale", title: "x" })), 409);
  exists = false;
  assert.equal(await status(svc.updateDocument("d1", { updated_at: "stale", title: "x" })), 404);
  exists = true;
  updatedRow = { id: "d1", updated_at: "t1" };
  assert.deepEqual(await svc.updateDocument("d1", { updated_at: "t0", title: "x" }), updatedRow);
});

test("confirm with unchanged category/purpose confirms; a change becomes a correction", async () => {
  rpcs.length = 0;
  await svc.confirmDocument("d1", { updated_at: "t0", category_code: "EVT", purpose_code: "A0" }, "staff-1");
  assert.deepEqual(rpcs.map(([n]) => n), ["confirm_document"]);

  rpcs.length = 0;
  const result = await svc.confirmDocument("d1", { updated_at: "t0", category_code: "ADM", purpose_code: "B2" }, "staff-1");
  assert.deepEqual(rpcs[0], ["correct_document_code", { p_document_id: "d1", p_category: "ADM", p_purpose: "B2", p_expected_updated_at: "t0" }]);
  assert.equal(result.codeWritten, true, "new code written to Drive at once");
  assert.deepEqual(marked.at(-1), "f1");
});

test("a failed appProperties write is audited and left for the next sync", async () => {
  googleFails = true;
  const ok = await svc.writeCodeNow({ drive_file_id: "f9", document_code: "WIL-EVT-A0-2026-009" }, "staff-1");
  googleFails = false;
  assert.equal(ok, false);
  assert.equal(audits.at(-1)?.action, "APP_PROPERTIES_WRITE_FAILED");
  assert.ok(!marked.includes("f9"));
});
