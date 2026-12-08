import { test, mock } from "node:test";
import assert from "node:assert/strict";

const rpcCalls: Record<string, unknown>[] = [];
const result = (data: unknown) => {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "order", "limit", "eq"]) q[m] = () => q;
  q.single = async () => ({ data, error: null });
  q.maybeSingle = async () => ({ data, error: null });
  q.then = (resolve: (v: unknown) => void) => resolve({ data: [], error: null });
  return q;
};
mock.module("@/lib/supabase/server", {
  namedExports: {
    createClient: async () => ({
      rpc: async (name: string, args: Record<string, unknown>) => {
        rpcCalls.push({ name, ...args });
        return name === "dashboard_breakdown"
          ? { data: [{ kind: "category", code: "EVT", name: "Events", total: 2 }], error: null }
          : { data: [{ id: "d1", document_code: "WIL-EVT-A0-2026-001", total_count: 51 }], error: null };
      },
      from: (table: string) =>
        result(table === "dashboard_summary"
          ? { total_documents: 51, needs_classification: 3, provisional_codes: 2, incomplete_records: 1, reports_this_month: 4 }
          : null),
    }),
  },
});

const { parseSearch, searchDocuments } = await import("@/lib/services/search.service");
const { getDashboard } = await import("@/lib/services/dashboard.service");

test("search parameters are validated and mapped to the RPC (Manila registration days)", async () => {
  const input = parseSearch("https://t/api/documents?q=WIL-EVT&category=EVT&regFrom=2026-11-01&regTo=2026-11-30&sort=document_code&dir=asc&page=3");
  const res = await searchDocuments(input);
  const call = rpcCalls.at(-1)!;
  assert.equal(call.name, "search_documents");
  assert.equal(call.p_reg_from, "2026-11-01T00:00:00+08:00");
  assert.equal(call.p_reg_to, "2026-11-30T23:59:59.999+08:00");
  assert.deepEqual([call.p_limit, call.p_offset, call.p_desc], [25, 50, false]);
  assert.deepEqual(res.pagination, { page: 3, pageSize: 25, totalCount: 51, totalPages: 3 });
  assert.ok(!("total_count" in res.rows[0]));

  for (const bad of ["sort=drop table", "category=evt", "docFrom=2026-12-01&docTo=2026-01-01", "page=0"]) {
    assert.throws(() => parseSearch(`https://t/api/documents?${bad}`), { statusCode: 400 }, bad);
  }
});

test("viewers get no review counts on the dashboard; staff do", async () => {
  const viewer = await getDashboard("viewer");
  assert.deepEqual(viewer.stats, { totalDocuments: 51, reportsThisMonth: null, needsClassification: null, provisionalCodes: null, incompleteRecords: null });
  const staff = await getDashboard("staff");
  assert.deepEqual(staff.stats, { totalDocuments: 51, reportsThisMonth: 4, needsClassification: 3, provisionalCodes: 2, incompleteRecords: 1 });
  assert.deepEqual(staff.categories, [{ code: "EVT", name: "Events", total: 2 }]);
});
