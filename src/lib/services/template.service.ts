import { z } from "zod";
import { FOLDER_MIME, parseDriveId } from "@shared/google.ts";
import { withGoogle } from "@/lib/google/server";
import { extractText, findPlaceholders, suggestField } from "@/lib/reports/placeholders";
import { createClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/utils/api-error";
import { fromDbError } from "@/lib/utils/db-error";

export const REPORT_TYPES = ["event_accomplishment", "terminal_report", "program_summary"] as const;

const field = z.strictObject({
  placeholder: z.string().regex(/^[A-Za-z0-9_.]+$/),
  label: z.string().trim().min(1, "Every placeholder needs a label.").max(200),
  source: z.enum(["user_input", "document", "system"]),
  source_key: z.string().nullable().optional(),
  data_type: z.enum(["text", "date", "number"]),
  is_required: z.boolean(),
});

export const templateSchema = z.strictObject({
  name: z.string().trim().min(1, "Template name is required.").max(200),
  report_type: z.enum(REPORT_TYPES, "Choose a report type."),
  google_doc: z.string().trim().min(1, "Choose the Google Doc template."),
  output_folder: z.string().trim().min(1, "Choose the output folder."),
  category_code: z.string().regex(/^[A-Z]{3}$/, "Choose a default category."),
  purpose_code: z.string().regex(/^[ABC][0-9]$/).nullable().optional(),
  is_active: z.boolean().optional(),
  fields: z.array(field).min(1, "The template has no placeholders."),
});
export type TemplateInput = z.infer<typeof templateSchema>;

/** Reads a Google Doc and returns its placeholders with suggested settings, or why it is unusable. */
export async function scanTemplate(docInput: string) {
  const id = parseDriveId(docInput);
  if (!id) throw new ApiError("Enter the Google Doc URL or ID.", 400);
  const doc = await withGoogle((g) => g.getDocument(id), "Google could not open that Google Doc. Check the link and that the connected account can see it.");
  const { placeholders, problems } = findPlaceholders(extractText(doc));
  if (problems.length) throw new ApiError(problems.join(" "), 400);
  return { google_doc_id: id, title: doc.title, fields: placeholders.map(suggestField) };
}

/** The output folder must be the synced root or a folder under it, so reports are registered and kept. */
async function resolveOutputFolder(input: string) {
  const id = parseDriveId(input);
  if (!id) throw new ApiError("Enter the output folder URL or ID.", 400);
  const supabase = await createClient();
  const { data: config } = await supabase.from("drive_config").select("root_id").eq("id", 1).maybeSingle();
  if (!config?.root_id) throw new ApiError("Connect Google Drive before adding templates.", 409);
  if (id !== config.root_id) {
    const { data: folder } = await supabase.from("drive_folders").select("folder_id,is_removed,is_excluded").eq("folder_id", id).maybeSingle();
    if (!folder || folder.is_removed) {
      throw new ApiError("The output folder must be inside the connected Shared Drive or folder. Pick a folder there (run a sync first if it is new).", 400);
    }
    if (folder.is_excluded) throw new ApiError("The output folder is excluded from sync, so reports saved there could not be registered.", 400);
  }
  const file = await withGoogle((g) => g.getFile(id, "id,mimeType"));
  if (file.mimeType !== FOLDER_MIME) throw new ApiError("The output location must be a folder.", 400);
  return id;
}

export async function saveTemplate(input: TemplateInput, id: string | null) {
  const scan = await scanTemplate(input.google_doc);
  const expected = [...scan.fields.map((f) => f.placeholder)].sort().join(",");
  const given = [...input.fields.map((f) => f.placeholder)].sort().join(",");
  if (expected !== given) throw new ApiError("The Google Doc's placeholders changed. Click Rescan template and review the mapping.", 409);
  for (const f of input.fields) {
    if (f.source === "document" && !f.source_key) throw new ApiError(`Choose which document value fills {{${f.placeholder}}}.`, 400);
    if (f.source === "system" && !f.source_key) throw new ApiError(`Choose which system value fills {{${f.placeholder}}}.`, 400);
  }
  const outputFolder = await resolveOutputFolder(input.output_folder);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_report_template", {
    p_id: id as string,
    p_template: {
      name: input.name, report_type: input.report_type, google_doc_id: scan.google_doc_id, output_folder_id: outputFolder,
      category_code: input.category_code, purpose_code: input.purpose_code ?? null, is_active: input.is_active ?? true,
    },
    p_fields: input.fields.map((f) => ({ ...f, source_key: f.source === "user_input" ? null : f.source_key })),
  });
  if (error?.code === "23505") throw new ApiError("This Google Doc is already registered as a template.", 409);
  if (error) throw fromDbError(error, "Failed to save the template.");
  return data;
}

export async function setTemplateActive(id: string, isActive: boolean) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("report_templates").update({ is_active: isActive }).eq("id", id).select().maybeSingle();
  if (error) throw fromDbError(error, "Failed to update the template.");
  if (!data) throw new ApiError("Template not found.", 404);
  return data;
}

export async function listTemplates(activeOnly: boolean) {
  const supabase = await createClient();
  let query = supabase.from("report_templates").select("*, template_fields(*)").order("name");
  if (activeOnly) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error) throw fromDbError(error, "Failed to load templates.");
  return data.map((t) => ({ ...t, template_fields: [...t.template_fields].sort((a, b) => a.sort_order - b.sort_order) }));
}
