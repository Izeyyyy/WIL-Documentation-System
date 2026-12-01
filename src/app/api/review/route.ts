import { requireRole } from "@/lib/services/authorization-service";
import { listProvisional, listQueue } from "@/lib/services/document.service";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// UC-2.2 Review New Documents: the Needs Classification queue and the Provisional Codes tab.
export async function GET() {
  try {
    await requireRole(["admin", "staff"]);
    const [queue, provisional] = await Promise.all([listQueue(), listProvisional()]);
    return successResponse({ queue, provisional }, "Review queues retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}
