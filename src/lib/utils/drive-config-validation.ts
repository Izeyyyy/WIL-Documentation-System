import { z } from "zod";

export const createDriveConfigSchema = z.strictObject({
  root_id: z.string().trim().min(1, "Shared Drive or folder ID is required."),
  root_name: z.string().trim().min(1, "Shared Drive or folder name is required."),
  drive_mode: z.enum(["shared_drive", "folder"]),
});

export const updateDriveConfigSchema = z.strictObject({
  root_id: z.string().trim().min(1).optional(),
  root_name: z.string().trim().min(1).optional(),
  drive_mode: z.enum(["shared_drive", "folder"]).optional(),
  poll_interval_minutes: z.number().int().min(5).max(1440).optional(), // 5 min to 1 day
}).refine(
  (data) => Object.keys(data).length > 0,
  "At least one configuration field must be provided."
);