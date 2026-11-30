import { test, mock } from "node:test";
import assert from "node:assert/strict";

const existing = { id: 1, root_id: "old", start_page_token: "tok", last_synced_at: "2026-01-01" };
const updateCalls: Record<string, unknown>[] = [];

mock.module("@/lib/repositories/drive-config-repository", {
  namedExports: {
    getDriveConfig: async () => existing,
    createDriveConfig: async () => existing,
    updateDriveConfig: async (updates: Record<string, unknown>) => {
      updateCalls.push(updates);
      return { ...existing, ...updates };
    },
  },
});

const { modifyDriveConfig } = await import("@/lib/services/drive-config-service");
const { updateDriveConfigSchema } = await import("@/lib/utils/drive-config-validation");

test("poll interval is bounded to 5..1440 minutes", () => {
  for (const ok of [5, 60, 1440]) assert.ok(updateDriveConfigSchema.safeParse({ poll_interval_minutes: ok }).success);
  for (const bad of [0, 4, 1441, 10_000_000, 7.5]) assert.ok(!updateDriveConfigSchema.safeParse({ poll_interval_minutes: bad }).success);
});

test("changing the shared drive resets sync state", async () => {
  await modifyDriveConfig({ root_id: "new" }, "admin-1");
  assert.deepEqual(updateCalls.at(-1), { root_id: "new", start_page_token: null, last_synced_at: null });
});

test("other updates keep sync state", async () => {
  await modifyDriveConfig({ root_name: "Renamed", root_id: "old" }, "admin-1");
  assert.deepEqual(updateCalls.at(-1), { root_name: "Renamed", root_id: "old" });
});
