import { z } from "zod";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";
import { requireRole } from "@/lib/services/authorization-service";
import { ApiError } from "@/lib/utils/api-error";
import { getIncompleteDocuments } from "@/lib/repositories/document-repository";

export const incompleteDocumentsQuerySchema = z.object({
  category: z.string().trim().min(1).optional(),
  missingField: z.string().trim().min(1).optional(),
  codeStatus: z.enum(["provisional", "confirmed"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
});

export async function GET(request: Request) {
  try {
    await requireRole(["admin", "staff", "viewer"]);
    const { searchParams } = new URL(request.url);
    const parsed = incompleteDocumentsQuerySchema.safeParse({
      category: searchParams.get("category") ?? undefined,
      missingField: searchParams.get("missingField") ?? undefined,
      codeStatus: searchParams.get("codeStatus") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      throw new ApiError("Invalid incomplete-document query parameters.", 400);
    }

    const { page, pageSize, ...filters } = parsed.data;
    const result = await getIncompleteDocuments(page, pageSize, filters);
    return successResponse(result, "Incomplete documents retrieved successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}
