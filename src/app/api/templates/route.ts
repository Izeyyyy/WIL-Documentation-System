import { z } from "zod";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";
import { requireRole } from "@/lib/services/authorization-service";
import { ApiError } from "@/lib/utils/api-error";
import {
  createTemplateRecord,
  listTemplates,
  templateCreateSchema,
} from "@/lib/services/templates.service";

const querySchema = z.object({
  category: z.string().trim().min(1).optional(),
  purpose: z.string().trim().min(1).optional(),
  active: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
});

export async function GET(request: Request) {
  try {
    await requireRole(["admin", "staff", "viewer"]);
    const { searchParams } = new URL(request.url);
    const parsed = querySchema.safeParse({
      category: searchParams.get("category") ?? undefined,
      purpose: searchParams.get("purpose") ?? undefined,
      active: searchParams.get("active") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) throw new ApiError("Invalid template query parameters.", 400);
    const { page, pageSize, active, ...filters } = parsed.data;
    const result = await listTemplates(page, pageSize, {
      ...filters,
      active: active === undefined ? undefined : active === "true",
    });
    return successResponse(result, "Templates retrieved successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRole(["admin"]);
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("Request body must be valid JSON.", 400);
    }
    const parsed = templateCreateSchema.safeParse(body);
    if (!parsed.success) throw new ApiError("Invalid template details.", 400);
    const created = await createTemplateRecord(parsed.data, user.id);
    return successResponse(created, "Template created successfully.", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
