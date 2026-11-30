import { requireRole } from "@/lib/services/authorization-service";
import { getDocumentDetail, getDocumentHistory } from "@/lib/services/document.service";
import { ApiError } from "@/lib/utils/api-error";
import { isUuid } from "@/lib/utils/is-uuid";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(["admin", "staff"]);
    const { id } = await params;
    if (!isUuid(id)) throw new ApiError("Invalid document ID.", 400);
    await getDocumentDetail(id); // 404 for unknown ids, and RLS applies to the caller
    return successResponse(await getDocumentHistory(id), "History retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}
