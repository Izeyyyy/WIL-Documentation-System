import { z } from "zod";

export const testDriveSchema = z.strictObject({
  root: z.string().trim().min(1, "Enter a Shared Drive or folder URL, or its ID.").max(500),
});

export const saveDriveSchema = z.strictObject({
  root: z.string().trim().min(1, "Enter a Shared Drive or folder URL, or its ID.").max(500),
  poll_interval_minutes: z.number().int().min(5, "Polling interval must be 5 to 1440 minutes.").max(1440, "Polling interval must be 5 to 1440 minutes."),
  excluded_folders: z.array(z.string().trim().min(1).max(500)).max(200).default([]),
  confirm_change: z.boolean().optional(),
});
