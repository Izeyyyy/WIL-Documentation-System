import { test, mock } from "node:test";
import assert from "node:assert/strict";

const logged: Record<string, unknown>[] = [];
let total = 2;

mock.module("@/lib/services/authorization-service", { namedExports: { requireRole: async () => ({ id: "admin-1" }) } });
mock.module("@/lib/services/audit.service", {
  namedExports: {
    AUDIT_EXPORT_LIMIT: 10_000,
    logAudit: async (entry: Record<string, unknown>) => void logged.push(entry),
    exportAuditLogs: async () => ({
      totalCount: total,
      logs: [{ id: 1, created_at: "2026-11-30T00:00:00Z", actor_email: "=cmd()", action: "UPDATE", old_values: { a: 1 }, new_values: { a: 2 } }],
    }),
  },
});

const { GET } = await import("@/app/api/audit-logs/export/route");

test("export returns safe CSV and is itself audited with its filters", async () => {
  const res = await GET(new Request("https://t/api/audit-logs/export?action=UPDATE&from=2026-11-01"));
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-disposition") ?? "", /attachment; filename="audit-log-/);
  const body = await res.text();
  assert.match(body, /'=cmd\(\)/);
  assert.equal(logged.at(-1)?.action, "AUDIT_LOG_EXPORTED");
  assert.deepEqual(JSON.parse(JSON.stringify((logged.at(-1)?.newValues as { filters: object }).filters)), { action: "UPDATE", from: "2026-11-01" });
});

test("over-cap exports are refused instead of silently truncated", async () => {
  total = 10_001;
  const before = logged.length;
  const res = await GET(new Request("https://t/api/audit-logs/export"));
  assert.equal(res.status, 400);
  assert.match((await res.json()).message, /Narrow the date range/);
  assert.equal(logged.length, before);
  total = 2;
});

test("an inverted date range is rejected", async () => {
  const res = await GET(new Request("https://t/api/audit-logs/export?from=2026-12-01&to=2026-11-01"));
  assert.equal(res.status, 400);
});
