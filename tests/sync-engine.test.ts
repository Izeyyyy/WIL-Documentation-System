import { test } from "node:test";
import assert from "node:assert/strict";
import { executeSync, type SyncDb } from "@shared/sync.ts";
import { GoogleClient, GoogleRateLimitError, parseDriveId } from "@shared/google.ts";

const FOLDER = "application/vnd.google-apps.folder";
type Item = { id: string; name: string; mimeType: string; parents: string[]; createdTime: string; trashed?: boolean };

// ---------------------------------------------------------------- fake Google

function fakeGoogle(opts: {
  items: Item[];
  changes?: { fileId: string; removed?: boolean; file?: Item }[];
  badToken?: boolean;
  invalidGrant?: boolean;
  rateLimitTimes?: number;
}) {
  const calls: string[] = [];
  let limited = opts.rateLimitTimes ?? 0;
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const fetchImpl = (async (input: URL | string, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(`${init?.method ?? "GET"} ${url.pathname}`);
    if (url.pathname === "/token") {
      return opts.invalidGrant ? json({ error: "invalid_grant" }, 400) : json({ access_token: "at", expires_in: 3600 });
    }
    if (limited > 0) {
      limited--;
      return json({ error: { errors: [{ reason: "rateLimitExceeded" }] } }, 403);
    }
    if (url.pathname.endsWith("/changes/startPageToken")) return json({ startPageToken: "token-new" });
    if (url.pathname.endsWith("/changes")) {
      if (opts.badToken) return json({ error: { message: "Invalid page token" } }, 404);
      return json({ changes: opts.changes ?? [], newStartPageToken: "token-after-changes" });
    }
    if (url.pathname.endsWith("/files") && (init?.method ?? "GET") === "GET") {
      const parent = url.searchParams.get("q")!.match(/'([^']+)' in parents/)![1];
      return json({ files: opts.items.filter((i) => i.parents[0] === parent && !i.trashed) });
    }
    if (init?.method === "PATCH") return json({ id: url.pathname.split("/").pop() });
    return json({ error: { message: `unexpected ${url}` } }, 400);
  }) as typeof fetch;
  return { fetchImpl, calls };
}

// ---------------------------------------------------------------- fake DB

function fakeDb(startPageToken: string | null, knownFolders: string[] = []) {
  const log = {
    folders: [] as unknown[],
    files: [] as { id: string; createdTime?: string; parentId: string | null; trashed: boolean }[],
    removed: [] as string[],
    missingSeen: null as string[] | null,
    finished: null as null | { ok: boolean; token: string | null; warning: string | null; error: string | null },
    reconnect: null as string | null,
    written: [] as string[],
  };
  const db: SyncDb = {
    getConfig: async () => ({ driveMode: "folder", rootId: "root", startPageToken, refreshToken: "rt" }),
    knownFolderIds: async () => knownFolders,
    upsertFolders: async (f) => void log.folders.push(...f),
    replaceFolders: async () => {},
    refreshTree: async () => 0,
    upsertFiles: async (_run, files) => {
      log.files.push(...files);
      return { added: files.length, updated: 0, removed: files.filter((f) => f.trashed).length, registered: 0 };
    },
    markRemoved: async (_run, ids) => (log.removed.push(...ids), ids.length),
    markMissing: async (_run, seen) => ((log.missingSeen = seen), 0),
    progress: async () => {},
    finish: async (_run, ok, token, warning, error) => void (log.finished = { ok, token, warning, error }),
    needsReconnect: async (m) => void (log.reconnect = m),
    pendingCodes: async () => [{ drive_file_id: "f1", document_code: "WIL-EVT-A0-2026-001" }],
    codeWritten: async (id) => void log.written.push(id),
  };
  return { db, log };
}

const noSleep = async () => {};
const run = (db: SyncDb, fetchImpl: typeof fetch, fullRescan = false) =>
  executeSync({ db, runId: 1, clientId: "c", clientSecret: "s", fetchImpl, sleep: noSleep, fullRescan });

const tree: Item[] = [
  { id: "sub", name: "Events", mimeType: FOLDER, parents: ["root"], createdTime: "2026-01-01T00:00:00Z" },
  { id: "f2", name: "b.pdf", mimeType: "application/pdf", parents: ["sub"], createdTime: "2026-02-01T00:00:00Z" },
  { id: "f1", name: "a.pdf", mimeType: "application/pdf", parents: ["root"], createdTime: "2026-01-15T00:00:00Z" },
  { id: "t1", name: "old.pdf", mimeType: "application/pdf", parents: ["root"], createdTime: "2026-01-01T00:00:00Z", trashed: true },
];

test("initial scan walks sub-folders, skips trash, registers oldest first and stores the token taken before listing", async () => {
  const { db, log } = fakeDb(null);
  const g = fakeGoogle({ items: tree });
  const res = await run(db, g.fetchImpl);
  assert.ok(res.ok, res.error);
  assert.deepEqual(log.files.map((f) => f.id), ["f1", "f2"]);
  assert.deepEqual(log.missingSeen?.sort(), ["f1", "f2"], "known files not seen are marked removed");
  assert.equal(log.finished?.token, "token-new");
  assert.ok(g.calls.indexOf("GET /drive/v3/changes/startPageToken") < g.calls.indexOf("GET /drive/v3/files"));
  assert.deepEqual(log.written, ["f1"], "pending code written to appProperties");
  assert.ok(g.calls.includes("PATCH /drive/v3/files/f1"));
  assert.ok(!g.calls.some((c) => c.startsWith("DELETE")), "never deletes");
});

test("folder mode keeps only changes inside the root and treats moved-out files as removed", async () => {
  const { db, log } = fakeDb("token-old", ["sub"]);
  const g = fakeGoogle({
    items: [],
    changes: [
      { fileId: "in", file: { id: "in", name: "new.pdf", mimeType: "application/pdf", parents: ["sub"], createdTime: "2026-03-01T00:00:00Z" } },
      { fileId: "elsewhere", file: { id: "elsewhere", name: "private.pdf", mimeType: "application/pdf", parents: ["my-drive-root"], createdTime: "2026-03-01T00:00:00Z" } },
      { fileId: "gone", removed: true },
      { fileId: "nested", file: { id: "nested", name: "x.pdf", mimeType: "application/pdf", parents: ["newfolder"], createdTime: "2026-03-02T00:00:00Z" } },
      { fileId: "newfolder", file: { id: "newfolder", name: "New", mimeType: FOLDER, parents: ["sub"], createdTime: "2026-03-01T00:00:00Z" } },
    ],
  });
  const res = await run(db, g.fetchImpl);
  assert.ok(res.ok, res.error);
  assert.deepEqual(log.files.map((f) => f.id), ["in", "nested"], "new folder created in the same batch is in scope");
  assert.deepEqual(log.removed.sort(), ["elsewhere", "gone"], "outside the root or deleted -> removed if known");
  assert.equal(log.finished?.token, "token-after-changes");
});

test("an invalid page token falls back to a full rescan with a warning", async () => {
  const { db, log } = fakeDb("expired", []);
  const res = await run(db, fakeGoogle({ items: tree, badToken: true }).fetchImpl);
  assert.ok(res.ok);
  assert.match(log.finished?.warning ?? "", /full rescan/);
  assert.equal(log.finished?.token, "token-new");
});

test("invalid_grant fails the run, keeps the old token and flags the connection for reconnect", async () => {
  const { db, log } = fakeDb("token-old", []);
  const res = await run(db, fakeGoogle({ items: tree, invalidGrant: true }).fetchImpl);
  assert.equal(res.ok, false);
  assert.deepEqual({ ok: log.finished?.ok, token: log.finished?.token }, { ok: false, token: null });
  assert.match(log.reconnect ?? "", /reconnect/);
});

test("rate limits are retried with backoff up to 5 times, then the run fails keeping the token", async () => {
  const sleeps: number[] = [];
  const ok = fakeGoogle({ items: [], rateLimitTimes: 5 });
  const google = new GoogleClient({ clientId: "c", clientSecret: "s", refreshToken: "r" }, ok.fetchImpl, async (ms) => void sleeps.push(ms));
  await google.getStartPageToken();
  assert.equal(sleeps.length, 5);
  assert.ok(sleeps[4] >= 8000, "exponential");

  const tooMany = fakeGoogle({ items: [], rateLimitTimes: 6 });
  const g2 = new GoogleClient({ clientId: "c", clientSecret: "s", refreshToken: "r" }, tooMany.fetchImpl, noSleep);
  await assert.rejects(g2.getStartPageToken(), GoogleRateLimitError);

  const { db, log } = fakeDb("token-old", []);
  const res = await run(db, fakeGoogle({ items: [], rateLimitTimes: 99 }).fetchImpl);
  assert.equal(res.ok, false);
  assert.equal(log.finished?.token, null, "failed run does not store a token");
});

test("Drive IDs are read from Shared Drive, folder and file URLs", () => {
  assert.equal(parseDriveId("https://drive.google.com/drive/folders/1NYZbIgN5bScegIN78bP35PRsGyWW-bWC?usp=drive_link"), "1NYZbIgN5bScegIN78bP35PRsGyWW-bWC");
  assert.equal(parseDriveId("https://drive.google.com/drive/u/0/folders/0AByZ_SharedDrive123"), "0AByZ_SharedDrive123");
  assert.equal(parseDriveId("https://docs.google.com/document/d/1abcDEFghiJKL/edit"), "1abcDEFghiJKL");
  assert.equal(parseDriveId("  0AByZ_SharedDrive123 "), "0AByZ_SharedDrive123");
  assert.equal(parseDriveId("not an id!"), null);
});
