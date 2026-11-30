import { z } from "zod";
import { requireRole } from "@/lib/services/authorization-service";
import { getSyncRuns, startSync } from "@/lib/services/sync.service";
import { parse } from "@/lib/services/reference-codes.service";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// Run history, newest first (every active role may see sync status).
export async function GET() {
  try {
    await requireRole(["admin", "staff", "viewer"]);
    return successResponse(await getSyncRuns(), "Sync runs retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}

// Sync Now (UC-2.1): Records Staff and Administrators. `full` forces a full rescan.
export async function POST(request: Request) {
  try {
    await requireRole(["admin", "staff"]);
    const body = request.headers.get("content-length") === "0" ? {} : await readJson(request).catch(() => ({}));
    const { full } = parse(z.object({ full: z.boolean().default(false) }), body);
    return successResponse(await startSync("manual", full), "Sync started.", 202);
  } catch (error) {
    return handleApiError(error);
  }
}
