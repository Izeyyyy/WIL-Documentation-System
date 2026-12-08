import { requireRole } from "@/lib/services/authorization-service";
import { parse, ruleUpdateSchema, updateRule } from "@/lib/services/reference-codes.service";
import { ApiError } from "@/lib/utils/api-error";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(["admin"]);
    const id = Number((await params).id);
    if (!Number.isSafeInteger(id) || id < 1) throw new ApiError("Invalid rule ID.", 400);
    const input = parse(ruleUpdateSchema, await readJson(request));
    return successResponse(await updateRule(id, input), "Rule updated.");
  } catch (error) {
    return handleApiError(error);
  }
}
