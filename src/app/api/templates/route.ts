import { requireActiveProfile, requireRole } from "@/lib/services/authorization-service";
import { listTemplates, saveTemplate, templateSchema } from "@/lib/services/template.service";
import { parse } from "@/lib/services/reference-codes.service";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// Administrators see every template; Records Staff only active ones (to generate reports).
export async function GET() {
  try {
    const { profile } = await requireActiveProfile(["admin", "staff"]);
    return successResponse(await listTemplates(profile.role !== "admin"), "Templates retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRole(["admin"]);
    return successResponse(await saveTemplate(parse(templateSchema, await readJson(request)), null), "Template saved.", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
