import { z } from "zod";
import { requireRole } from "@/lib/services/authorization-service";
import { saveTemplate, setTemplateActive, templateSchema } from "@/lib/services/template.service";
import { parse } from "@/lib/services/reference-codes.service";
import { ApiError } from "@/lib/utils/api-error";
import { isUuid } from "@/lib/utils/is-uuid";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

async function templateId(params: Promise<{ id: string }>) {
  const { id } = await params;
  if (!isUuid(id)) throw new ApiError("Invalid template ID.", 400);
  return id;
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(["admin"]);
    const id = await templateId(params);
    return successResponse(await saveTemplate(parse(templateSchema, await readJson(request)), id), "Template saved.");
  } catch (error) {
    return handleApiError(error);
  }
}

// Activate / deactivate (templates are never deleted: generated reports refer to them).
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(["admin"]);
    const id = await templateId(params);
    const { is_active } = parse(z.strictObject({ is_active: z.boolean() }), await readJson(request));
    return successResponse(await setTemplateActive(id, is_active), is_active ? "Template activated." : "Template deactivated.");
  } catch (error) {
    return handleApiError(error);
  }
}
