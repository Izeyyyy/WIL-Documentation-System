import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";
import { requireRole } from "@/lib/services/authorization-service";
import { ApiError } from "@/lib/utils/api-error";
import { isUuid } from "@/lib/utils/is-uuid";
import {
  deleteTemplateRecord,
  getTemplate,
  templateUpdateSchema,
  updateTemplateRecord,
} from "@/lib/services/templates.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(["admin", "staff", "viewer"]);
    const { id } = await params;
    if (!isUuid(id)) throw new ApiError("Invalid template ID.", 400);
    const template = await getTemplate(id);
    if (!template) throw new ApiError("Template not found.", 404);
    return successResponse(template, "Template retrieved successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["admin"]);
    const { id } = await params;
    if (!isUuid(id)) throw new ApiError("Invalid template ID.", 400);
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("Request body must be valid JSON.", 400);
    }
    const parsed = templateUpdateSchema.safeParse(body);
    if (!parsed.success) throw new ApiError("Invalid template update.", 400);
    if (Object.keys(parsed.data).length === 0) {
      throw new ApiError("No template fields provided.", 400);
    }
    const updated = await updateTemplateRecord(id, parsed.data, user.id);
    return successResponse(updated, "Template updated successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["admin"]);
    const { id } = await params;
    if (!isUuid(id)) throw new ApiError("Invalid template ID.", 400);
    const deleted = await deleteTemplateRecord(id, user.id);
    return successResponse(deleted, "Template deleted successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}
