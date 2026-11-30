import { requireActiveProfile } from "@/lib/services/authorization-service";
import { generateReport, reportSchema } from "@/lib/services/report.service";
import { parse } from "@/lib/services/reference-codes.service";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// Copying and filling a Doc takes a few seconds; allow up to 60 s (target: under 30 s).
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const { profile } = await requireActiveProfile(["admin", "staff"]);
    const result = await generateReport(parse(reportSchema, await readJson(request)), profile);
    return successResponse(result, `Report created as ${result.document.document_code}.`, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
