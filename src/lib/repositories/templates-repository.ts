import { createRepositoryClient } from "@/lib/repositories/base-repository";
import { ApiError } from "@/lib/utils/api-error";
import type { Tables, TablesInsert, TablesUpdate } from "@/types/database.types";

export type ReportTemplate = Tables<"report_templates">;
export type TemplateField = Tables<"template_fields">;
export type ReportTemplateInsert = TablesInsert<"report_templates">;
export type TemplateFieldInsert = TablesInsert<"template_fields">;

export async function getTemplates(
  page: number,
  pageSize: number,
  filters: { category?: string; purpose?: string; active?: boolean }
) {
  const supabase = await createRepositoryClient();
  const from = (page - 1) * pageSize;
  let query = supabase
    .from("report_templates")
    .select("*", { count: "exact" })
    .order("name", { ascending: true });

  if (filters.category) query = query.eq("category_code", filters.category);
  if (filters.purpose) query = query.eq("purpose_code", filters.purpose);
  if (filters.active !== undefined) query = query.eq("is_active", filters.active);

  const result = await query.range(from, from + pageSize - 1);
  if (result.error) {
    console.error("Template retrieval failed:", result.error);
    throw new ApiError("Failed to retrieve templates.", 500);
  }
  const totalCount = result.count ?? 0;
  return {
    templates: (result.data ?? []) as ReportTemplate[],
    pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) },
  };
}

export async function getTemplateById(id: string) {
  const supabase = await createRepositoryClient();
  const { data: template, error: templateError } = await supabase
    .from("report_templates")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (templateError) throw new ApiError("Failed to retrieve template.", 500);
  if (!template) return null;

  const { data: fields, error: fieldsError } = await supabase
    .from("template_fields")
    .select("*")
    .eq("template_id", id)
    .order("placeholder", { ascending: true });
  if (fieldsError) throw new ApiError("Failed to retrieve template fields.", 500);

  return { ...template, fields: fields ?? [] } as ReportTemplate & { fields: TemplateField[] };
}

export async function createTemplate(
  template: ReportTemplateInsert,
  fields: Omit<TemplateFieldInsert, "template_id">[]
) {
  const supabase = await createRepositoryClient();
  const { data, error } = await supabase
    .from("report_templates")
    .insert(template)
    .select("*")
    .single();
  if (error || !data) throw new ApiError("Failed to create template.", 500);

  if (fields.length > 0) {
    const fieldRows = fields.map((field) => ({ ...field, template_id: data.id }));
    const { error: fieldsError } = await supabase.from("template_fields").insert(fieldRows);
    if (fieldsError) {
      await supabase.from("report_templates").delete().eq("id", data.id);
      throw new ApiError("Failed to create template fields.", 500);
    }
  }
  return getTemplateById(data.id);
}

export async function updateTemplate(
  id: string,
  templateUpdates: TablesUpdate<"report_templates">,
  fields: Omit<TemplateFieldInsert, "template_id">[] | null
) {
  const supabase = await createRepositoryClient();
  const existing = await getTemplateById(id);
  if (!existing) return null;

  const templateUpdate = await supabase
    .from("report_templates")
    .update(templateUpdates)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (templateUpdate.error) throw new ApiError("Failed to update template.", 500);

  if (fields !== null) {
    const oldFields = existing.fields.map(({ placeholder, label, data_type, source, is_required }) => ({
      placeholder,
      label,
      data_type,
      source,
      is_required,
    }));
    const { error: deleteError } = await supabase
      .from("template_fields")
      .delete()
      .eq("template_id", id);
    if (deleteError) {
      await supabase.from("report_templates").update({
        name: existing.name,
        category_code: existing.category_code,
        purpose_code: existing.purpose_code,
        report_type: existing.report_type,
        google_doc_id: existing.google_doc_id,
        output_folder_id: existing.output_folder_id,
        is_active: existing.is_active,
      }).eq("id", id);
      throw new ApiError("Failed to replace template fields.", 500);
    }
    if (fields.length > 0) {
      const fieldRows = fields.map((field) => ({ ...field, template_id: id }));
      const { error: insertError } = await supabase.from("template_fields").insert(fieldRows);
      if (insertError) {
        await supabase.from("report_templates").update({
          name: existing.name,
          category_code: existing.category_code,
          purpose_code: existing.purpose_code,
          report_type: existing.report_type,
          google_doc_id: existing.google_doc_id,
          output_folder_id: existing.output_folder_id,
          is_active: existing.is_active,
        }).eq("id", id);
        if (oldFields.length > 0) {
          await supabase.from("template_fields").insert(
            oldFields.map((field) => ({ ...field, template_id: id }))
          );
        }
        throw new ApiError("Failed to replace template fields; template update was rolled back.", 500);
      }
    }
  }
  return getTemplateById(id);
}

export async function softDeleteTemplate(id: string) {
  const supabase = await createRepositoryClient();
  const { data, error } = await supabase
    .from("report_templates")
    .update({ is_active: false })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw new ApiError("Failed to delete template.", 500);
  return data as ReportTemplate | null;
}
