import { z } from "zod";
import { ApiError } from "@/lib/utils/api-error";
import { logAudit } from "@/lib/services/audit.service";
import {
  createTemplate,
  getTemplateById,
  getTemplates,
  softDeleteTemplate,
  updateTemplate,
  type ReportTemplateInsert,
  type TemplateFieldInsert,
} from "@/lib/repositories/templates-repository";

const templateFieldsSchema = z.array(
  z.object({
    placeholder: z.string().trim().min(1),
    label: z.string().trim().nullable().optional(),
    data_type: z.string().trim().nullable().optional(),
    source: z.enum(["user_input", "document", "ocr", "system"]),
    is_required: z.boolean(),
  }).strict()
);

export const templateCreateSchema = z.object({
  name: z.string().trim().min(1),
  category_code: z.string().trim().nullable().optional(),
  purpose_code: z.string().trim().nullable().optional(),
  report_type: z.string().trim().nullable().optional(),
  google_doc_id: z.string().trim().nullable().optional(),
  output_folder_id: z.string().trim().nullable().optional(),
  is_active: z.boolean().optional(),
  fields: templateFieldsSchema,
}).strict();

export const templateUpdateSchema = z.object({
  name: z.string().trim().min(1).optional(),
  category_code: z.string().trim().nullable().optional(),
  purpose_code: z.string().trim().nullable().optional(),
  report_type: z.string().trim().nullable().optional(),
  google_doc_id: z.string().trim().nullable().optional(),
  output_folder_id: z.string().trim().nullable().optional(),
  is_active: z.boolean().optional(),
  fields: templateFieldsSchema.optional(),
}).strict();

function validatePlaceholders(fields: z.infer<typeof templateFieldsSchema>) {
  const placeholders = fields.map((field) => field.placeholder);
  if (new Set(placeholders).size !== placeholders.length) {
    throw new ApiError("Template placeholders must be unique.", 400);
  }
}

export async function listTemplates(page: number, pageSize: number, filters: { category?: string; purpose?: string; active?: boolean }) {
  return getTemplates(page, pageSize, filters);
}

export async function getTemplate(id: string) {
  return getTemplateById(id);
}

export async function createTemplateRecord(
  input: z.infer<typeof templateCreateSchema>,
  actorId: string
) {
  validatePlaceholders(input.fields);
  const { fields, ...template } = input;
  const insert: ReportTemplateInsert = { ...template, created_by: actorId };
  const created = await createTemplate(
    insert,
    fields as Omit<TemplateFieldInsert, "template_id">[]
  );
  if (!created) throw new ApiError("Template was not created.", 500);
  await logAudit({
    actorId,
    action: "TEMPLATE_CREATED",
    entityType: "template",
    entityId: created.id,
    newValues: created,
  });
  return created;
}

export async function updateTemplateRecord(
  id: string,
  input: z.infer<typeof templateUpdateSchema>,
  actorId: string
) {
  if (input.fields) validatePlaceholders(input.fields);
  const existing = await getTemplateById(id);
  if (!existing) throw new ApiError("Template not found.", 404);
  const { fields, ...templateUpdates } = input;
  const updated = await updateTemplate(
    id,
    templateUpdates,
    fields ? fields as Omit<TemplateFieldInsert, "template_id">[] : null
  );
  if (!updated) throw new ApiError("Template not found.", 404);
  await logAudit({
    actorId,
    action: "TEMPLATE_UPDATED",
    entityType: "template",
    entityId: id,
    oldValues: existing,
    newValues: updated,
  });
  return updated;
}

export async function deleteTemplateRecord(id: string, actorId: string) {
  const existing = await getTemplateById(id);
  if (!existing) throw new ApiError("Template not found.", 404);
  const deleted = await softDeleteTemplate(id);
  if (!deleted) throw new ApiError("Template not found.", 404);
  await logAudit({
    actorId,
    action: "TEMPLATE_DELETED",
    entityType: "template",
    entityId: id,
    oldValues: existing,
    newValues: deleted,
  });
  return deleted;
}
