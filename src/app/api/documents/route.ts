import { requireRole } from "@/lib/services/authorization-service";
import { parseSearch, searchDocuments } from "@/lib/services/search.service";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// UC-3.1 Search and Filter: 25 per page, sortable. Every active role may search.
export async function GET(request: Request) {
  try {
    await requireRole(["admin", "staff", "viewer"]);
    return successResponse(await searchDocuments(parseSearch(request.url)), "Documents retrieved successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}
