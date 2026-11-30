import { FOLDER_MIME, GoogleApiError, parseDriveId, type GoogleClient } from "@shared/google.ts";
import { listTree } from "@shared/sync.ts";
import { withGoogle } from "@/lib/google/server";
import { getDriveConfig, updateDriveConfig } from "@/lib/repositories/drive-config-repository";
import { ApiError } from "@/lib/utils/api-error";

export type DriveTarget = {
  mode: "shared_drive" | "folder";
  id: string;
  name: string;
  fileCount: number;
  folders: { id: string; name: string }[];
};

/** Settings without the Vault secret id. */
export async function fetchDriveConfig() {
  const config = await getDriveConfig();
  if (!config) return null;
  const { refresh_token_secret_id, ...rest } = config;
  return { ...rest, google_connected: Boolean(refresh_token_secret_id) };
}

/**
 * UC-1.5 Test Connection: accepts a Shared Drive or folder URL/ID, detects which it is
 * (drives.get first, then files.get with a folder mimeType check) and counts its files.
 */
export async function detectDriveTarget(input: string): Promise<DriveTarget> {
  const id = parseDriveId(input);
  if (!id) throw new ApiError("Enter a Shared Drive or folder URL, or its ID.", 400);

  return withGoogle(async (google: GoogleClient) => {
    let mode: DriveTarget["mode"] = "shared_drive";
    let name: string;
    try {
      name = (await google.getDrive(id)).name;
    } catch (error) {
      if (!(error instanceof GoogleApiError) || ![403, 404].includes(error.status)) throw error;
      const file = await google.getFile(id, "id,name,mimeType");
      if (file.mimeType !== FOLDER_MIME) throw new ApiError("That link is a file, not a Shared Drive or folder.", 400);
      mode = "folder";
      name = file.name;
    }
    const tree = await listTree(google, { driveMode: mode, rootId: id });
    return {
      mode,
      id,
      name,
      fileCount: tree.files.length,
      folders: tree.folders.filter((f) => f.parents?.[0] === id).map((f) => ({ id: f.id, name: f.name })),
    };
  });
}

export type SaveDriveInput = {
  root: string;
  poll_interval_minutes: number;
  excluded_folders: string[];
  confirm_change?: boolean;
};

/** UC-1.5 Save. Changing to a different Drive or folder needs explicit confirmation. */
export async function saveDriveSettings(input: SaveDriveInput, actorId: string) {
  const existing = await getDriveConfig();
  if (!existing?.refresh_token_secret_id) {
    throw new ApiError("Connect a Google account first.", 409);
  }

  const target = await detectDriveTarget(input.root);
  const changing = Boolean(existing.root_id && existing.root_id !== target.id);
  if (changing && !input.confirm_change) {
    throw new ApiError(
      `This changes the connection from "${existing.root_name}" to "${target.name}". Files from the old location will be marked removed (their records are kept). Confirm to continue.`,
      409
    );
  }

  const excluded = input.excluded_folders.map((f) => parseDriveId(f));
  if (excluded.some((f) => !f)) throw new ApiError("One of the excluded folders is not a valid folder URL or ID.", 400);

  const config = await updateDriveConfig({
    root_id: target.id,
    root_name: target.name,
    drive_mode: target.mode,
    poll_interval_minutes: input.poll_interval_minutes,
    excluded_folder_ids: [...new Set(excluded as string[])],
    status: "connected",
    status_message: null,
    configured_by: actorId,
    // A new root starts from a fresh full scan and change token.
    ...(changing || !existing.root_id ? { start_page_token: null, last_synced_at: null } : {}),
  });
  return { config, target };
}
