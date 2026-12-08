import { requireRole } from "@/lib/services/authorization-service";
import { getRequiredFields, parse, requiredFieldSchema, setRequiredField } from "@/lib/services/reference-codes.service";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

export async function GET() {
  try {
    await requireRole(["admin", "staff", "viewer"]);
    return successResponse(await getRequiredFields(), "Required fields retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}

// Sets one category/field flag. Existing documents of that category are re-checked by the database.
export async function PUT(request: Request) {
  try {
    await requireRole(["admin"]);
    const input = parse(requiredFieldSchema, await readJson(request));
    return successResponse(await setRequiredField(input), "Required fields updated.");
  } catch (error) {
    return handleApiError(error);
  }
}
