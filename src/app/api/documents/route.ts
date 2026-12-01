
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";
import { getDocuments } from "@/lib/repositories/document-repository";
import { requireRole } from "@/lib/services/authorization-service";
import { z } from "zod";
import { ApiError } from "@/lib/utils/api-error";

export const documentsQuerySchema = z.object({
  q: z.string().trim().min(1).optional(),
  category: z.string().trim().min(1).optional(),
  purpose: z.string().trim().min(1).optional(),
  year: z.coerce.number().int().min(1).max(9999).optional(),
  status: z.enum(["complete", "incomplete", "archived"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
});

export async function GET(request: Request) {
  try {
    await requireRole(["admin", "staff", "viewer"]);

    const { searchParams } = new URL(request.url);

    const parsed = documentsQuerySchema.safeParse({
      q: searchParams.get("q") ?? undefined,
      category: searchParams.get("category") ?? undefined,
      purpose: searchParams.get("purpose") ?? undefined,
      year: searchParams.get("year") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      throw new ApiError("Invalid document query parameters.", 400);
    }

    const { page, pageSize, ...filters } = parsed.data;
    const result = await getDocuments(page, pageSize, filters);

    return successResponse(
      result,
      "Documents retrieved successfully."
    );
  } catch (error) {
    return handleApiError(error);
  }
}
