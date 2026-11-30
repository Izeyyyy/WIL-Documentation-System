import { requireRole } from "@/lib/services/authorization-service";
import { fetchDriveConfig, saveDriveSettings } from "@/lib/services/drive-config-service";
import { startSync } from "@/lib/services/sync.service";
import { parse } from "@/lib/services/reference-codes.service";
import { saveDriveSchema } from "@/lib/utils/drive-config-validation";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

export async function GET() {
  try {
    await requireRole(["admin"]);
    return successResponse(await fetchDriveConfig(), "Drive configuration retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}

// Saves the Drive settings, then starts the initial (full) scan in the background.
export async function PUT(request: Request) {
  try {
    const user = await requireRole(["admin"]);
    const input = parse(saveDriveSchema, await readJson(request));
    const { config } = await saveDriveSettings(input, user.id);
    const { refresh_token_secret_id: _secret, ...safe } = config; // eslint-disable-line @typescript-eslint/no-unused-vars

    let scan: { runId?: number; error?: string };
    try {
      scan = await startSync("initial", true);
    } catch (error) {
      scan = { error: (error as Error).message };
    }
    return successResponse({ config: safe, scan }, "Drive settings saved.");
  } catch (error) {
    return handleApiError(error);
  }
}
