import { requireRole } from "@/lib/services/authorization-service";
import { confirmDocument, editSchema } from "@/lib/services/document.service";
import { parse } from "@/lib/services/reference-codes.service";
import { ApiError } from "@/lib/utils/api-error";
import { isUuid } from "@/lib/utils/is-uuid";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// Confirm a provisional code. If the category or purpose was changed, the provisional code is
// retired and a new confirmed code is issued instead (Correct).
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole(["admin", "staff"]);
    const { id } = await params;
    if (!isUuid(id)) throw new ApiError("Invalid document ID.", 400);
    const input = parse(editSchema, await readJson(request));
    const result = await confirmDocument(id, input, user.id);
    return successResponse(result, `Code ${result.document.document_code} confirmed.`);
  } catch (error) {
    return handleApiError(error);
  }
}
