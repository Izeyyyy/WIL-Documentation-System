import { z } from "zod";
import { requireRole } from "@/lib/services/authorization-service";
import { excludeFile } from "@/lib/services/document.service";
import { parse } from "@/lib/services/reference-codes.service";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

export async function POST(request: Request) {
  try {
    await requireRole(["admin", "staff"]);
    const { driveFileId } = parse(z.strictObject({ driveFileId: z.string().trim().min(1).max(200) }), await readJson(request));
    return successResponse(await excludeFile(driveFileId), "File excluded. It will not be registered.");
  } catch (error) {
    return handleApiError(error);
  }
}
