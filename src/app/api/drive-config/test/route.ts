import { requireRole } from "@/lib/services/authorization-service";
import { detectDriveTarget } from "@/lib/services/drive-config-service";
import { parse } from "@/lib/services/reference-codes.service";
import { testDriveSchema } from "@/lib/utils/drive-config-validation";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// Test Connection: shows the Shared Drive or folder name, its mode and file count.
export async function POST(request: Request) {
  try {
    await requireRole(["admin"]);
    const { root } = parse(testDriveSchema, await readJson(request));
    return successResponse(await detectDriveTarget(root), "Connection works.");
  } catch (error) {
    return handleApiError(error);
  }
}
