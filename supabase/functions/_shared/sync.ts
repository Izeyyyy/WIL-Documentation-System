// Drive scan and incremental sync (UC-1.5 initial scan, UC-2.1). Runtime-neutral: used by the
// sync-drive Edge Function and by scripts/run-sync. Classification, coding and registration happen
// in SQL (sync_upsert_files -> auto_register_file), so every caller codes files the same way.
import {
  FOLDER_MIME,
  GoogleApiError,
  GoogleAuthError,
  GoogleClient,
  GoogleRateLimitError,
  type DriveFile,
} from "./google.ts";

export type SyncConfig = {
  driveMode: "shared_drive" | "folder";
  rootId: string;
  startPageToken: string | null;
  refreshToken: string;
};

type FolderRow = { id: string; name?: string; parentId?: string; removed: boolean };
type FileRow = {
  id: string; name: string; mimeType: string; parentId: string | null; createdTime?: string;
  modifiedTime?: string; size: number | null; webViewLink?: string; trashed: boolean;
};
type Counts = { added: number; updated: number; removed: number; registered: number };

/** Everything the engine needs from the database (implemented by supabaseSyncDb). */
export interface SyncDb {
  getConfig(): Promise<SyncConfig | null>;
  knownFolderIds(): Promise<string[]>;
  upsertFolders(folders: FolderRow[]): Promise<void>;
  replaceFolders(seenIds: string[]): Promise<void>;
  refreshTree(runId: number): Promise<number>;
  upsertFiles(runId: number, files: FileRow[]): Promise<Counts>;
  markRemoved(runId: number, ids: string[]): Promise<number>;
  markMissing(runId: number, seenIds: string[]): Promise<number>;
  progress(runId: number, seen: number, c: Counts): Promise<void>;
  finish(runId: number, ok: boolean, token: string | null, warning: string | null, error: string | null): Promise<void>;
  needsReconnect(message: string): Promise<void>;
  pendingCodes(limit: number): Promise<{ drive_file_id: string; document_code: string }[]>;
  codeWritten(driveFileId: string): Promise<void>;
}

export type SyncResult = Counts & { seen: number; token: string; warning: string | null; codesWritten: number; codesPending: number };

const toFileRow = (f: DriveFile): FileRow => ({
  id: f.id, name: f.name, mimeType: f.mimeType, parentId: f.parents?.[0] ?? null,
  createdTime: f.createdTime, modifiedTime: f.modifiedTime, size: f.size ? Number(f.size) : null,
  webViewLink: f.webViewLink, trashed: Boolean(f.trashed),
});

const BATCH = 200;
const add = (a: Counts, b: Counts): Counts => ({
  added: a.added + b.added, updated: a.updated + b.updated, removed: a.removed + b.removed, registered: a.registered + b.registered,
});

/** Every non-trashed item under the root. Folder mode walks the tree; Shared Drive mode lists the drive. */
export async function listTree(google: GoogleClient, cfg: Pick<SyncConfig, "driveMode" | "rootId">) {
  if (cfg.driveMode === "shared_drive") {
    const items = await google.listAll("trashed = false", cfg.rootId);
    return { folders: items.filter((f) => f.mimeType === FOLDER_MIME), files: items.filter((f) => f.mimeType !== FOLDER_MIME) };
  }
  const folders: DriveFile[] = [];
  const files: DriveFile[] = [];
  const queue = [cfg.rootId];
  while (queue.length) {
    const parent = queue.shift()!;
    for (const item of await google.listAll(`'${parent.replace(/'/g, "\\'")}' in parents and trashed = false`)) {
      if (item.mimeType === FOLDER_MIME) {
        folders.push(item);
        queue.push(item.id);
      } else {
        files.push(item);
      }
    }
  }
  return { folders, files };
}

async function upsertInBatches(db: SyncDb, runId: number, files: FileRow[], seen: number, total: Counts) {
  // Oldest first, so codes follow creation order across batches too.
  files.sort((a, b) => (a.createdTime ?? "").localeCompare(b.createdTime ?? ""));
  for (let i = 0; i < files.length; i += BATCH) {
    total = add(total, await db.upsertFiles(runId, files.slice(i, i + BATCH)));
    await db.progress(runId, seen, total);
  }
  return total;
}

async function fullScan(db: SyncDb, google: GoogleClient, runId: number, cfg: SyncConfig) {
  // Token first, so changes made while we list are picked up by the next incremental run.
  const token = await google.getStartPageToken(cfg.driveMode === "shared_drive" ? cfg.rootId : undefined);
  const { folders, files } = await listTree(google, cfg);
  await db.progress(runId, files.length, { added: 0, updated: 0, removed: 0, registered: 0 });

  await db.upsertFolders(folders.map((f) => ({ id: f.id, name: f.name, parentId: f.parents?.[0], removed: false })));
  await db.replaceFolders(folders.map((f) => f.id));
  let counts: Counts = { added: 0, updated: 0, removed: await db.refreshTree(runId), registered: 0 };

  counts = await upsertInBatches(db, runId, files.map(toFileRow), files.length, counts);
  counts.removed += await db.markMissing(runId, files.map((f) => f.id));
  return { counts, seen: files.length, token };
}

async function incremental(db: SyncDb, google: GoogleClient, runId: number, cfg: SyncConfig & { startPageToken: string }) {
  const driveId = cfg.driveMode === "shared_drive" ? cfg.rootId : undefined;
  const { changes, newStartPageToken } = await google.listChanges(cfg.startPageToken, driveId);

  // In folder mode changes cover the whole My Drive: keep only items whose parent is inside the root.
  const knownFolders = new Set(await db.knownFolderIds());
  const known = new Set([cfg.rootId, ...knownFolders]);
  const inScope = (f?: DriveFile) => Boolean(f?.parents?.some((p) => known.has(p)) || (driveId && f?.driveId === driveId));

  // Folders first, repeating so a new folder inside another new folder is picked up.
  const folderChanges = changes.filter((c) => c.file?.mimeType === FOLDER_MIME);
  const folders: FolderRow[] = [];
  let progress = true;
  const pending = new Set(folderChanges);
  while (progress) {
    progress = false;
    for (const c of [...pending]) {
      if (c.file && !c.file.trashed && inScope(c.file)) {
        known.add(c.fileId);
        folders.push({ id: c.fileId, name: c.file.name, parentId: c.file.parents?.[0], removed: false });
        pending.delete(c);
        progress = true;
      }
    }
  }
  // Remaining folder changes were trashed or moved out of the root. A permanently deleted item has
  // no metadata, so it is a folder only if we already know it as one.
  for (const c of pending) if (knownFolders.has(c.fileId)) folders.push({ id: c.fileId, removed: true });
  for (const c of changes) if (!c.file && knownFolders.has(c.fileId)) folders.push({ id: c.fileId, removed: true });

  let counts: Counts = { added: 0, updated: 0, removed: 0, registered: 0 };
  if (folders.length) {
    await db.upsertFolders(folders);
    counts.removed += await db.refreshTree(runId);
  }

  const fileChanges = changes.filter((c) => c.file?.mimeType !== FOLDER_MIME);
  const upserts = fileChanges.filter((c) => c.file && inScope(c.file)).map((c) => toFileRow(c.file!));
  const gone = fileChanges.filter((c) => !c.file || !inScope(c.file)).map((c) => c.fileId);

  counts = await upsertInBatches(db, runId, upserts, upserts.length, counts);
  if (gone.length) counts.removed += await db.markRemoved(runId, gone);
  return { counts, seen: upserts.length, token: newStartPageToken };
}

/** Writes pending document codes to appProperties within a time budget; leftovers wait for the next sync. */
export async function writePendingCodes(db: SyncDb, google: GoogleClient, budgetMs = 60_000, concurrency = 4) {
  const deadline = Date.now() + budgetMs;
  const pending = await db.pendingCodes(1000);
  let written = 0;
  const failures: string[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < pending.length && Date.now() < deadline) {
        const item = pending[next++];
        try {
          await google.setDocumentCode(item.drive_file_id, item.document_code);
          await db.codeWritten(item.drive_file_id);
          written++;
        } catch (error) {
          if (error instanceof GoogleAuthError || error instanceof GoogleRateLimitError) throw error;
          failures.push(`${item.document_code}: ${(error as Error).message}`);
        }
      }
    })
  );
  return { written, pending: pending.length - written, failures };
}

/**
 * Runs one sync for an already-started run (begin_sync_run). Never throws: the run is always
 * finished, and a failed run keeps the previous page token.
 */
export async function executeSync(opts: {
  db: SyncDb;
  runId: number;
  clientId: string;
  clientSecret: string;
  fullRescan?: boolean;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}): Promise<{ ok: boolean; result?: SyncResult; error?: string }> {
  const { db, runId } = opts;
  try {
    const cfg = await db.getConfig();
    if (!cfg) throw new Error("Google Drive is not connected or no Shared Drive/folder is configured.");
    const google = new GoogleClient(
      { clientId: opts.clientId, clientSecret: opts.clientSecret, refreshToken: cfg.refreshToken },
      opts.fetchImpl,
      opts.sleep
    );

    let warning: string | null = null;
    let outcome;
    if (opts.fullRescan || !cfg.startPageToken) {
      outcome = await fullScan(db, google, runId, cfg);
    } else {
      try {
        outcome = await incremental(db, google, runId, { ...cfg, startPageToken: cfg.startPageToken });
      } catch (error) {
        if (!(error instanceof GoogleApiError) || ![400, 404, 410].includes(error.status)) throw error;
        warning = "The saved change token was no longer valid, so a full rescan was run instead.";
        outcome = await fullScan(db, google, runId, cfg);
      }
    }

    const codes = await writePendingCodes(db, google);
    if (codes.failures.length) {
      warning = [warning, `${codes.failures.length} code(s) could not be written to Drive and will be retried: ${codes.failures.slice(0, 3).join("; ")}`]
        .filter(Boolean).join(" ");
    }
    await db.progress(runId, outcome.seen, outcome.counts);
    await db.finish(runId, true, outcome.token, warning, null);
    return {
      ok: true,
      result: { ...outcome.counts, seen: outcome.seen, token: outcome.token, warning, codesWritten: codes.written, codesPending: codes.pending },
    };
  } catch (error) {
    let message = (error as Error).message || String(error);
    if (error instanceof GoogleAuthError) {
      await db.needsReconnect(message).catch(() => {});
    } else if (error instanceof GoogleApiError && (error.status === 403 || error.status === 404)) {
      message = `Google refused access (${error.status}): ${message}. The connected account must be a member of the Shared Drive (or have access to the folder).`;
    }
    await db.finish(runId, false, null, null, message).catch(() => {});
    return { ok: false, error: message };
  }
}

// ------------------------------------------------------------ Supabase adapter

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
type MinimalClient = { rpc: Rpc };

async function call<T>(client: MinimalClient, fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

/** SyncDb backed by a service-role Supabase client. */
export function supabaseSyncDb(client: MinimalClient & { from: (t: string) => any }): SyncDb { // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    async getConfig() {
      const { data, error } = await client.from("drive_config").select("drive_mode,root_id,start_page_token,status").eq("id", 1).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data?.root_id || !data.drive_mode) return null;
      const refreshToken = await call<string | null>(client, "get_drive_refresh_token");
      if (!refreshToken) return null;
      return { driveMode: data.drive_mode, rootId: data.root_id, startPageToken: data.start_page_token, refreshToken };
    },
    async knownFolderIds() {
      const { data, error } = await client.from("drive_folders").select("folder_id").eq("is_removed", false);
      if (error) throw new Error(error.message);
      return (data as { folder_id: string }[]).map((r) => r.folder_id);
    },
    upsertFolders: (folders) => call(client, "sync_upsert_folders", { p_folders: folders }),
    replaceFolders: (seen) => call(client, "sync_replace_folders", { p_seen: seen }),
    refreshTree: (runId) => call(client, "sync_refresh_tree", { p_run_id: runId }),
    async upsertFiles(runId, files) {
      const rows = await call<Counts[]>(client, "sync_upsert_files", { p_run_id: runId, p_files: files });
      return rows[0];
    },
    markRemoved: (runId, ids) => call(client, "sync_mark_removed", { p_run_id: runId, p_ids: ids }),
    markMissing: (runId, seen) => call(client, "sync_mark_missing", { p_run_id: runId, p_seen: seen }),
    progress: (runId, seen, c) =>
      call(client, "sync_progress", { p_run_id: runId, p_seen: seen, p_added: c.added, p_updated: c.updated, p_removed: c.removed }),
    finish: (runId, ok, token, warning, error) =>
      call(client, "finish_sync_run", { p_run_id: runId, p_succeeded: ok, p_token: token, p_warning: warning, p_error: error }),
    needsReconnect: (message) => call(client, "mark_drive_needs_reconnect", { p_message: message }),
    pendingCodes: (limit) => call(client, "pending_app_properties", { p_limit: limit }),
    codeWritten: (id) => call(client, "mark_app_properties_written", { p_drive_file_id: id }),
  };
}
