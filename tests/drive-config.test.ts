import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { GoogleApiError } from "@shared/google.ts";

let existing: Record<string, unknown> = { id: 1, refresh_token_secret_id: "secret", root_id: "OLDROOT1234", root_name: "Old", start_page_token: "tok" };
const updates: Record<string, unknown>[] = [];
const FOLDER = "application/vnd.google-apps.folder";

// Fake Google: "SHAREDDRIVE1" is a Shared Drive, "FOLDER12345" a folder, "FILE1234567" a file.
const google = {
  getDrive: async (id: string) => {
    if (id === "SHAREDDRIVE1") return { id, name: "WIL Office" };
    throw new GoogleApiError(404, "not found");
  },
  getFile: async (id: string) => {
    if (id === "FOLDER12345") return { id, name: "Test folder", mimeType: FOLDER };
    if (id === "FILE1234567") return { id, name: "a.pdf", mimeType: "application/pdf" };
    throw new GoogleApiError(404, "not found");
  },
  listAll: async (q: string, driveId?: string) => {
    const items = [
      { id: "sub", name: "Events", mimeType: FOLDER, parents: ["SHAREDDRIVE1"] },
      { id: "f1", name: "a.pdf", mimeType: "application/pdf", parents: ["sub"] },
    ];
    if (driveId) return items;
    const parent = q.match(/'([^']+)' in parents/)?.[1];
    return items.filter((i) => i.parents[0] === parent);
  },
};

mock.module("@/lib/google/server", { namedExports: { withGoogle: async (fn: (g: unknown) => unknown) => fn(google) } });
mock.module("@/lib/repositories/drive-config-repository", {
  namedExports: {
    getDriveConfig: async () => existing,
    updateDriveConfig: async (u: Record<string, unknown>) => (updates.push(u), { ...existing, ...u }),
  },
});

const { detectDriveTarget, saveDriveSettings } = await import("@/lib/services/drive-config-service");
const { saveDriveSchema } = await import("@/lib/utils/drive-config-validation");

const status = (p: Promise<unknown>) => p.then(() => 200, (e) => (e as { statusCode: number }).statusCode);

test("detects Shared Drive vs folder, and rejects files and bad input", async () => {
  const drive = await detectDriveTarget("https://drive.google.com/drive/folders/SHAREDDRIVE1");
  assert.deepEqual(drive, { mode: "shared_drive", id: "SHAREDDRIVE1", name: "WIL Office", fileCount: 1, folders: [{ id: "sub", name: "Events" }] });
  assert.equal((await detectDriveTarget("FOLDER12345")).mode, "folder");
  assert.equal(await status(detectDriveTarget("FILE1234567")), 400);
  assert.equal(await status(detectDriveTarget("???")), 400);
});

test("poll interval is bounded to 5..1440 minutes", () => {
  for (const ok of [5, 15, 1440]) assert.ok(saveDriveSchema.safeParse({ root: "x", poll_interval_minutes: ok }).success);
  for (const bad of [0, 4, 1441, 7.5]) assert.ok(!saveDriveSchema.safeParse({ root: "x", poll_interval_minutes: bad }).success);
});

test("changing to another Drive needs confirmation, then resets the change token", async () => {
  const input = { root: "FOLDER12345", poll_interval_minutes: 15, excluded_folders: [] };
  assert.equal(await status(saveDriveSettings(input, "admin-1")), 409);
  assert.equal(updates.length, 0);

  await saveDriveSettings({ ...input, confirm_change: true }, "admin-1");
  assert.equal(updates.at(-1)?.root_id, "FOLDER12345");
  assert.equal(updates.at(-1)?.drive_mode, "folder");
  assert.equal(updates.at(-1)?.start_page_token, null);
});

test("saving the same Drive keeps the token; excluded folder URLs become IDs", async () => {
  existing = { ...existing, root_id: "FOLDER12345" };
  await saveDriveSettings({ root: "FOLDER12345", poll_interval_minutes: 30, excluded_folders: ["https://drive.google.com/drive/folders/PRIVATE12345"] }, "a");
  assert.ok(!("start_page_token" in updates.at(-1)!));
  assert.deepEqual(updates.at(-1)?.excluded_folder_ids, ["PRIVATE12345"]);
  assert.equal(await status(saveDriveSettings({ root: "FOLDER12345", poll_interval_minutes: 30, excluded_folders: ["bad id!"] }, "a")), 400);
});

test("saving before a Google account is connected is refused", async () => {
  existing = { id: 1, refresh_token_secret_id: null, root_id: null };
  assert.equal(await status(saveDriveSettings({ root: "FOLDER12345", poll_interval_minutes: 15, excluded_folders: [] }, "a")), 409);
});
