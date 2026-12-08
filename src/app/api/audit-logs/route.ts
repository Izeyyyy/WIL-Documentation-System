import { getAuditLogs } from "@/lib/services/audit.service";
import { requireRole } from "@/lib/services/authorization-service";
import { parseAuditQuery } from "@/lib/utils/audit-query";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

export async function GET(request: Request) {
  try {
    await requireRole(["admin"]);
    const { page, pageSize, filters } = parseAuditQuery(request.url);
    return successResponse(await getAuditLogs(page, pageSize, filters), "Audit logs retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}
