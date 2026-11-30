import { z } from "zod";
import { requireRole } from "@/lib/services/authorization-service";
import { scanTemplate } from "@/lib/services/template.service";
import { parse } from "@/lib/services/reference-codes.service";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// Detects {{placeholders}} in a Google Doc via documents.get.
export async function POST(request: Request) {
  try {
    await requireRole(["admin"]);
    const { google_doc } = parse(z.strictObject({ google_doc: z.string().trim().min(1).max(500) }), await readJson(request));
    return successResponse(await scanTemplate(google_doc), "Template scanned.");
  } catch (error) {
    return handleApiError(error);
  }
}
