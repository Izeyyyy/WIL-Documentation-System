import { z } from "zod";
import { requireRole } from "@/lib/services/authorization-service";
import { listIncomplete } from "@/lib/services/document.service";
import { parse } from "@/lib/services/reference-codes.service";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

const querySchema = z.object({
  category: z.string().regex(/^[A-Z]{3}$/).optional(),
  missing: z.enum(["title", "description", "document_date"]).optional(),
  status: z.enum(["provisional", "confirmed"]).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().positive().default(1),
});

// UC-2.4 Review Incomplete Records.
export async function GET(request: Request) {
  try {
    await requireRole(["admin", "staff"]);
    const params = Object.fromEntries([...new URL(request.url).searchParams].filter(([, v]) => v !== ""));
    return successResponse(await listIncomplete(parse(querySchema, params)), "Incomplete records retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}
