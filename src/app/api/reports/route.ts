import { requireRole } from "@/lib/services/authorization-service";
import { listMyReports, reportSchema, saveDraft } from "@/lib/services/report.service";
import { parse } from "@/lib/services/reference-codes.service";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// The caller's drafts and recent reports.
export async function GET() {
  try {
    const user = await requireRole(["admin", "staff"]);
    return successResponse(await listMyReports(user.id), "Reports retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}

// Save (or update) a draft. Missing inputs are allowed in a draft.
export async function POST(request: Request) {
  try {
    const user = await requireRole(["admin", "staff"]);
    return successResponse(await saveDraft(parse(reportSchema, await readJson(request)), user.id), "Draft saved.", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
