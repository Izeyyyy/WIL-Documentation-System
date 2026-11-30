import { createRepositoryClient } from "./base-repository";
import { ApiError } from "@/lib/utils/api-error";
import { fromDbError } from "@/lib/utils/db-error";
import type { Database } from "@/types/database.types";
import type { DriveConfig } from "@/types/drive-config";

export type UpdateDriveConfigData = Database["public"]["Tables"]["drive_config"]["Update"];

// The single drive_config row (id = 1) is created by the seed migration.
export async function getDriveConfig(): Promise<DriveConfig | null> {
  const supabase = await createRepositoryClient();
  const { data, error } = await supabase.from("drive_config").select("*").eq("id", 1).maybeSingle();
  if (error) throw fromDbError(error, "Failed to retrieve drive configuration.");
  return data;
}

/** Runs with the Administrator's session: RLS allows only Administrators, the trigger audits it. */
export async function updateDriveConfig(configData: UpdateDriveConfigData): Promise<DriveConfig> {
  const supabase = await createRepositoryClient();
  const { data, error } = await supabase.from("drive_config").update(configData).eq("id", 1).select("*").maybeSingle();
  if (error) throw fromDbError(error, "Failed to update drive configuration.");
  if (!data) throw new ApiError("Only an Administrator can change the Drive connection.", 403);
  return data;
}
