import { AUDIT_EXPORT_LIMIT, exportAuditLogs, logAudit } from "@/lib/services/audit.service";
import { ApiError } from "@/lib/utils/api-error";
import { requireRole } from "@/lib/services/authorization-service";
import { parseAuditQuery } from "@/lib/utils/audit-query";
import { csvResponse, toCsv } from "@/lib/utils/csv";
import { handleApiError } from "@/lib/utils/handle-api-error";

export async function GET(request: Request) {
  try {
    const user = await requireRole(["admin"]);
    const { filters, raw } = parseAuditQuery(request.url);
    const { logs, totalCount } = await exportAuditLogs(filters);
    if (totalCount > AUDIT_EXPORT_LIMIT) {
      throw new ApiError(
        `${totalCount.toLocaleString()} entries match; an export holds at most ${AUDIT_EXPORT_LIMIT.toLocaleString()}. Narrow the date range and export again.`,
        400
      );
    }

    // The export itself is an audited event (UC-1.3).
    await logAudit({
      actorId: user.id,
      action: "AUDIT_LOG_EXPORTED",
      entityType: "audit_logs",
      entityId: null,
      newValues: { filters: raw, rows: logs.length, matching: totalCount },
    });

    const csv = toCsv(
      [
        ["Time (UTC)", "created_at"],
        ["User", "actor_email"],
        ["User ID", "actor_id"],
        ["Action", "action"],
        ["Entity", "entity_type"],
        ["Entity ID", "entity_id"],
        ["Old values", "old_values"],
        ["New values", "new_values"],
      ],
      logs
    );
    return csvResponse(csv, `audit-log-${new Date().toISOString().slice(0, 10)}.csv`);
  } catch (error) {
    return handleApiError(error);
  }
}
