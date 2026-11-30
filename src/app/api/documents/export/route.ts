import { requireRole } from "@/lib/services/authorization-service";
import { logAudit } from "@/lib/services/audit.service";
import { EXPORT_LIMIT, parseSearch, searchDocuments } from "@/lib/services/search.service";
import { ApiError } from "@/lib/utils/api-error";
import { csvResponse, toCsv } from "@/lib/utils/csv";
import { handleApiError } from "@/lib/utils/handle-api-error";

// CSV export of the current search: Records Staff and Administrators only (RA 10173), and audited.
export async function GET(request: Request) {
  try {
    const user = await requireRole(["admin", "staff"]);
    const input = parseSearch(request.url);
    const { rows, pagination } = await searchDocuments(input, EXPORT_LIMIT, 0);
    if (pagination.totalCount > EXPORT_LIMIT) {
      throw new ApiError(`${pagination.totalCount} documents match; an export holds at most ${EXPORT_LIMIT}. Add filters and export again.`, 400);
    }
    const { page: _page, ...filters } = input; // eslint-disable-line @typescript-eslint/no-unused-vars
    await logAudit({ actorId: user.id, action: "DOCUMENTS_EXPORTED", entityType: "documents", entityId: null, newValues: { filters, rows: rows.length } });

    return csvResponse(
      toCsv(
        [
          ["Document code", "document_code"], ["Title", "title"], ["Description", "description"],
          ["Category", "category_code"], ["Purpose", "purpose_code"], ["Document date", "document_date"],
          ["Code status", "code_status"], ["Record status", "record_status"], ["Registered (UTC)", "registered_at"],
          ["File name", "file_name"], ["Folder", "folder_path"], ["Drive link", "web_view_link"], ["Drive status", "registration_status"],
        ],
        rows
      ),
      `masterlist-${new Date().toISOString().slice(0, 10)}.csv`
    );
  } catch (error) {
    return handleApiError(error);
  }
}
