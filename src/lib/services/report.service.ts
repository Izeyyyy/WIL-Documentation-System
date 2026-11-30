import { z } from "zod";
import { getGoogleClient } from "@/lib/google/server";
import { formatValue } from "@/lib/reports/placeholders";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/services/audit.service";
import { writeCodeNow } from "@/lib/services/document.service";
import { ApiError } from "@/lib/utils/api-error";
import { fromDbError } from "@/lib/utils/db-error";
import type { Document } from "@/types/document";

export const reportSchema = z.strictObject({
  template_id: z.uuid("Choose a template."),
  title: z.string().trim().min(1, "Give the report a title.").max(200),
  purpose_code: z.string().regex(/^[ABC][0-9]$/).nullable().optional(),
  values: z.record(z.string(), z.string().max(5000)).default({}),
  related_document_ids: z.array(z.uuid()).max(20).default([]),
  draft_id: z.uuid().optional(),
});
export type ReportInput = z.infer<typeof reportSchema>;

type Actor = { id: string; full_name: string | null; email: string };
type Field = { placeholder: string; label: string; source: string; source_key: string | null; data_type: string; is_required: boolean };

const manilaToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

/** Missing required inputs, and malformed numbers/dates. System values are filled by the server. */
export function checkInputs(fields: Field[], values: Record<string, string>) {
  const missing: string[] = [];
  const invalid: string[] = [];
  for (const f of fields) {
    if (f.source === "system") continue;
    const value = values[f.placeholder]?.trim() ?? "";
    if (!value) {
      if (f.is_required) missing.push(f.label);
    } else if (f.data_type === "number" && !/^-?\d+(\.\d+)?$/.test(value)) {
      invalid.push(`${f.label} must be a number`);
    } else if (f.data_type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      invalid.push(`${f.label} must be a date`);
    }
  }
  return { missing, invalid };
}

/** {{name}} → text for every placeholder except report_code (known only after registration). */
export function buildReplacements(fields: Field[], values: Record<string, string>, actor: Actor) {
  const system: Record<string, string> = { today: formatValue(manilaToday(), "date"), prepared_by: actor.full_name || actor.email };
  const out: Record<string, string> = {};
  for (const f of fields) {
    if (f.source === "system" && f.source_key === "report_code") continue;
    const raw = f.source === "system" ? system[f.source_key ?? ""] ?? "" : values[f.placeholder]?.trim() ?? "";
    const text = f.source === "system" ? raw : formatValue(raw, f.data_type);
    out[`{{${f.placeholder}}}`] = text;
    out[`{{ ${f.placeholder} }}`] = text;
  }
  return out;
}

async function loadTemplate(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("report_templates").select("*, template_fields(*)").eq("id", id).maybeSingle();
  if (error) throw fromDbError(error, "Failed to load the template.");
  if (!data || !data.is_active) throw new ApiError("That template does not exist or is inactive.", 404);
  return data;
}

async function saveReportRow(input: ReportInput, row: Record<string, unknown>, actorId: string) {
  const supabase = await createClient();
  const base = {
    template_id: input.template_id, title: input.title, purpose_code: input.purpose_code ?? null,
    input_values: input.values, related_document_ids: input.related_document_ids, generated_by: actorId, ...row,
  };
  const query = input.draft_id
    ? supabase.from("generated_reports").update(base).eq("id", input.draft_id).eq("generated_by", actorId)
    : supabase.from("generated_reports").insert(base);
  const { data, error } = await query.select().maybeSingle();
  if (error) throw fromDbError(error, "Failed to save the report record.");
  if (!data) throw new ApiError("That draft was not found.", 404);
  return data;
}

export async function saveDraft(input: ReportInput, actorId: string) {
  await loadTemplate(input.template_id);
  return saveReportRow(input, { status: "draft" }, actorId);
}

export async function listMyReports(actorId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("generated_reports")
    .select("id,template_id,status,title,purpose_code,input_values,related_document_ids,document_id,output_drive_file_id,error_message,duration_ms,updated_at,generated_at")
    .eq("generated_by", actorId)
    .order("updated_at", { ascending: false })
    .limit(30);
  if (error) throw fromDbError(error, "Failed to load your reports.");
  return data;
}

/**
 * UC-4.2: copy the template into the output folder, fill it, register the copy with a confirmed
 * code, write generated_reports and the audit log. If anything fails before registration, the
 * copy is deleted (the only delete this system makes) and the inputs are kept.
 */
export async function generateReport(input: ReportInput, actor: Actor) {
  const started = Date.now();
  const template = await loadTemplate(input.template_id);
  const fields = [...template.template_fields].sort((a, b) => a.sort_order - b.sort_order) as Field[];
  const purpose = template.purpose_code ?? input.purpose_code;
  if (!purpose) throw new ApiError("Choose a purpose for this report.", 400);

  const { missing, invalid } = checkInputs(fields, input.values);
  if (missing.length) throw new ApiError(`Fill in the missing inputs: ${missing.join(", ")}.`, 400);
  if (invalid.length) throw new ApiError(`${invalid.join("; ")}.`, 400);

  const google = await getGoogleClient();
  const admin = createAdminClient();
  const supabase = await createClient();
  let copyId: string | null = null;
  let document: Document;

  try {
    const copy = await google.copyFile(template.google_doc_id, input.title, template.output_folder_id);
    copyId = copy.id;
    await google.replaceAllText(copy.id, buildReplacements(fields, input.values, actor));

    const { data: folder } = await admin.from("drive_folders").select("folder_path").eq("folder_id", template.output_folder_id).maybeSingle();
    const { error: fileError } = await admin.from("drive_files").insert({
      drive_file_id: copy.id, name: copy.name, mime_type: copy.mimeType, web_view_link: copy.webViewLink,
      parent_id: template.output_folder_id, folder_path: folder?.folder_path ?? "", created_time: copy.createdTime, modified_time: copy.modifiedTime,
    });
    if (fileError) throw fromDbError(fileError, "Failed to record the report file.");

    const { data, error } = await supabase.rpc("register_document", {
      p_drive_file_id: copy.id, p_category: template.category_code, p_purpose: purpose, p_code_status: "confirmed", p_title: input.title,
    });
    if (error) throw fromDbError(error, "Failed to register the report.");
    document = data as Document;
  } catch (error) {
    if (copyId) {
      await google.deleteOwnCopy(copyId).catch((e) => console.error("Could not delete the partial report copy:", e));
      await admin.from("drive_files").delete().eq("drive_file_id", copyId);
    }
    const message = (error as Error).message || "Unknown error";
    await saveReportRow(input, { status: "failed", error_message: message, duration_ms: Date.now() - started }, actor.id).catch(() => {});
    await logAudit({ actorId: actor.id, action: "REPORT_FAILED", entityType: "report_templates", entityId: template.id, newValues: { title: input.title, error: message } });
    throw new ApiError(`The report could not be generated: ${message} Your inputs were kept; try again.`, error instanceof ApiError ? error.statusCode : 502);
  }

  // After registration the record is kept even if these follow-up steps fail.
  let warning: string | null = null;
  if (fields.some((f) => f.source === "system" && f.source_key === "report_code")) {
    try {
      await google.replaceAllText(copyId, { "{{report_code}}": document.document_code, "{{ report_code }}": document.document_code });
    } catch (error) {
      warning = `The report code could not be written into the document: ${(error as Error).message}`;
    }
  }
  const codeWritten = await writeCodeNow(document, actor.id);
  const duration = Date.now() - started;
  const report = await saveReportRow(input, {
    status: "generated", document_id: document.id, output_drive_file_id: copyId, duration_ms: duration,
    generated_at: new Date().toISOString(), error_message: warning, purpose_code: purpose,
  }, actor.id);
  await logAudit({
    actorId: actor.id, action: "REPORT_GENERATED", entityType: "generated_reports", entityId: report.id,
    newValues: { template: template.name, document_code: document.document_code, duration_ms: duration },
  });
  return { report, document, url: `https://docs.google.com/document/d/${copyId}/edit`, durationMs: duration, codeWritten, warning };
}
