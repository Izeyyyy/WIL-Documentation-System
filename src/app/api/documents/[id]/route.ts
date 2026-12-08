import { requireRole } from "@/lib/services/authorization-service";
import { editSchema, getDocumentDetail, updateDocument } from "@/lib/services/document.service";
import { parse } from "@/lib/services/reference-codes.service";
import { ApiError } from "@/lib/utils/api-error";
import { isUuid } from "@/lib/utils/is-uuid";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

async function documentId(params: Promise<{ id: string }>) {
  const { id } = await params;
  if (!isUuid(id)) throw new ApiError("Invalid document ID.", 400);
  return id;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(["admin", "staff", "viewer"]);
    return successResponse(await getDocumentDetail(await documentId(params)), "Document retrieved successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}

// UC-2.3 Update Document Record. A confirmed code is kept when the category or purpose changes;
// a provisional document's category/purpose is changed only on the review screen (DB rule).
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(["admin", "staff"]);
    const id = await documentId(params);
    const input = parse(editSchema, await readJson(request));
    return successResponse(await updateDocument(id, input), "Document updated.");
  } catch (error) {
    return handleApiError(error);
  }
}
