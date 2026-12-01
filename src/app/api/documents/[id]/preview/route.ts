import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";
import { requireRole } from "@/lib/services/authorization-service";
import { ApiError } from "@/lib/utils/api-error";
import { isUuid } from "@/lib/utils/is-uuid";
import { getDocumentPreview } from "@/lib/services/document-preview.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["admin", "staff", "viewer"]);
    const { id } = await params;
    if (!isUuid(id)) throw new ApiError("Invalid document ID.", 400);

    const preview = await getDocumentPreview(id, user.id);
    return successResponse(preview, "Document preview retrieved successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}
