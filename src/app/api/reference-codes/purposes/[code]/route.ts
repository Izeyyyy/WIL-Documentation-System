import { requireRole } from "@/lib/services/authorization-service";
import { purposeUpdateSchema, parse, updatePurpose } from "@/lib/services/reference-codes.service";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

export async function PATCH(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    await requireRole(["admin"]);
    const { code } = await params;
    const input = parse(purposeUpdateSchema, await readJson(request));
    return successResponse(await updatePurpose(code, input), "Purpose updated.");
  } catch (error) {
    return handleApiError(error);
  }
}
