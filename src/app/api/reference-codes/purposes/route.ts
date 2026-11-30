import { requireRole } from "@/lib/services/authorization-service";
import { purposeCreateSchema, createPurpose, getReferencePurposes, parse } from "@/lib/services/reference-codes.service";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// ?all=1 includes inactive codes (Administrators managing codes); everyone else gets active ones.
export async function GET(request: Request) {
  try {
    const all = new URL(request.url).searchParams.get("all") === "1";
    await requireRole(all ? ["admin"] : ["admin", "staff", "viewer"]);
    return successResponse(await getReferencePurposes(all), "Purposes retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRole(["admin"]);
    const input = parse(purposeCreateSchema, await readJson(request));
    return successResponse(await createPurpose(input), "Purpose added.", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
