import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { withGoogle } from "@/lib/google/server";
import { logAudit } from "@/lib/services/audit.service";
import { ApiError } from "@/lib/utils/api-error";
import { fromDbError } from "@/lib/utils/db-error";
import type { Document } from "@/types/document";

const CONFLICT = "Someone else changed this document. Reload it and try again.";
const FILE_COLUMNS = "drive_file_id,name,mime_type,web_view_link,folder_path,created_time,registration_status,is_trashed,app_properties_synced";

// ---------------------------------------------------------------- validation

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
export const editSchema = z.strictObject({
  updated_at: z.string().min(1, "Reload the document and try again."),
  title: optionalText(500),
  description: optionalText(5000),
  document_date: z.iso.date().nullable().optional(),
  category_code: z.string().regex(/^[A-Z]{3}$/, "Choose a category.").optional(),
  purpose_code: z.string().regex(/^[ABC][0-9]$/, "Choose a purpose.").optional(),
});
export type EditInput = z.infer<typeof editSchema>;

// ---------------------------------------------------------------- reads

export async function listQueue() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("drive_files")
    .select(FILE_COLUMNS)
    .eq("registration_status", "unclassified")
    .eq("is_trashed", false)
    .order("created_time", { ascending: true })
    .limit(500);
  if (error) throw fromDbError(error, "Failed to load files that need classification.");
  return data;
}

export async function listProvisional() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select(`*, drive_files!inner(${FILE_COLUMNS})`)
    .eq("code_status", "provisional")
    .eq("drive_files.registration_status", "registered")
    .order("registered_at", { ascending: true })
    .limit(500);
  if (error) throw fromDbError(error, "Failed to load provisional codes.");
  return data;
}

export async function getDocumentDetail(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select(`*, drive_files(${FILE_COLUMNS}), categories(name), purposes(name, group_name)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw fromDbError(error, "Failed to retrieve document.");
  if (!data) throw new ApiError("Document not found.", 404);
  return data;
}

/** UC-2.3 history tab: this document's audit entries. Read with the service role because Records
 * Staff cannot read the audit log in general; the caller's role is checked by the route. */
export async function getDocumentHistory(id: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("audit_logs")
    .select("id,actor_id,action,old_values,new_values,created_at")
    .eq("entity_type", "documents")
    .eq("entity_id", id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw fromDbError(error, "Failed to load the document history.");
  const ids = [...new Set(data.map((r) => r.actor_id).filter((x): x is string => Boolean(x)))];
  const { data: people } = ids.length ? await admin.from("profiles").select("id,full_name,email").in("id", ids) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name || p.email]));
  return data.map((r) => ({ ...r, actor: r.actor_id ? names.get(r.actor_id) ?? "Unknown user" : "System (sync)" }));
}

export async function listIncomplete(filters: { category?: string; missing?: string; status?: string; search?: string; page: number }) {
  const supabase = await createClient();
  const pageSize = 25;
  let query = supabase.from("incomplete_documents").select("*", { count: "exact" });
  if (filters.category) query = query.eq("category_code", filters.category);
  if (filters.missing) query = query.contains("missing_fields", [filters.missing]);
  if (filters.status === "provisional" || filters.status === "confirmed") query = query.eq("code_status", filters.status);
  if (filters.search) {
    const term = filters.search.replace(/[%_,()]/g, " ").trim();
    if (term) query = query.or(`document_code.ilike.${term}%,title.ilike.%${term}%`);
  }
  const from = (filters.page - 1) * pageSize;
  const { data, error, count } = await query.order("registered_at").order("id").range(from, from + pageSize - 1);
  if (error) throw fromDbError(error, "Failed to load incomplete records.");
  return { rows: data, total: count ?? 0, page: filters.page, pageSize };
}

// ---------------------------------------------------------------- writes

/** Writes the code to the file's appProperties now; on failure the next sync retries it. */
export async function writeCodeNow(document: Pick<Document, "drive_file_id" | "document_code">, actorId: string) {
  try {
    await withGoogle((google) => google.setDocumentCode(document.drive_file_id, document.document_code));
    await createAdminClient().rpc("mark_app_properties_written", { p_drive_file_id: document.drive_file_id });
    return true;
  } catch (error) {
    await logAudit({
      actorId,
      action: "APP_PROPERTIES_WRITE_FAILED",
      entityType: "drive_files",
      entityId: document.drive_file_id,
      newValues: { code: document.document_code, error: (error as Error).message, retry: "next sync" },
    });
    return false;
  }
}

/** Optimistic concurrency: the update only applies if updated_at is unchanged since it was read. */
export async function updateDocument(id: string, input: EditInput): Promise<Document> {
  const { updated_at, ...changes } = input;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .update(changes)
    .eq("id", id)
    .eq("updated_at", updated_at)
    .select("*")
    .maybeSingle();
  if (error) throw fromDbError(error, "Failed to update the document.");
  if (data) return data;

  const { data: exists } = await supabase.from("documents").select("id").eq("id", id).maybeSingle();
  if (!exists) throw new ApiError("Document not found.", 404);
  throw new ApiError(CONFLICT, 409);
}

/** Confirm a provisional code, saving any field edits first (both guarded by updated_at). */
export async function confirmDocument(id: string, input: EditInput, actorId: string) {
  const { category_code, purpose_code, ...fields } = input;
  const current = await getDocumentDetail(id);
  if ((category_code && category_code !== current.category_code) || (purpose_code && purpose_code !== current.purpose_code)) {
    return correctDocument(id, { ...input, category_code: category_code ?? current.category_code, purpose_code: purpose_code ?? current.purpose_code }, actorId);
  }
  const saved = Object.keys(fields).length > 1 ? await updateDocument(id, fields) : { updated_at: input.updated_at };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("confirm_document", { p_document_id: id, p_expected_updated_at: saved.updated_at });
  if (error) throw fromDbError(error, "Failed to confirm the code.");
  return { document: data as Document, codeWritten: current.drive_files?.app_properties_synced ?? true };
}

/** Correct: retire the provisional code and issue a new confirmed one, then write it to Drive. */
export async function correctDocument(id: string, input: EditInput & { category_code: string; purpose_code: string }, actorId: string) {
  const { category_code, purpose_code, ...fields } = input;
  const saved = Object.keys(fields).length > 1 ? await updateDocument(id, fields) : { updated_at: input.updated_at };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("correct_document_code", {
    p_document_id: id, p_category: category_code, p_purpose: purpose_code, p_expected_updated_at: saved.updated_at,
  });
  if (error) throw fromDbError(error, "Failed to correct the code.");
  const document = data as Document;
  return { document, codeWritten: await writeCodeNow(document, actorId) };
}

export async function excludeFile(driveFileId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("exclude_file", { p_drive_file_id: driveFileId });
  if (error) throw fromDbError(error, "Failed to exclude the file.");
  return data;
}
