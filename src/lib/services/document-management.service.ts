import { createClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/services/audit.service";
import { ApiError } from "@/lib/utils/api-error";
import {
  getDocumentById,
  getRequiredFieldRules,
  updateDocument as updateDocumentInRepository,
  type UpdateDocumentData,
} from "@/lib/repositories/document-repository";
import type { Document } from "@/types/document";
import { computeMissingFields } from "@/lib/services/incomplete-records.service";

export async function updateDocument(
  id: string,
  updates: UpdateDocumentData,
  actorId: string
): Promise<Document> {
  const existing = await getDocumentById(id);
  if (!existing) {
    throw new ApiError("Document not found.", 404);
  }

  const supabase = await createClient();

  if (updates.category_code !== undefined && updates.category_code !== null) {
    const { data, error } = await supabase
      .from("categories")
      .select("code")
      .eq("code", updates.category_code)
      .eq("is_active", true)
      .maybeSingle();
    if (error || !data) {
      throw new ApiError("Category is missing or inactive.", 400);
    }
  }

  if (updates.purpose_code !== undefined && updates.purpose_code !== null) {
    const { data, error } = await supabase
      .from("purposes")
      .select("code")
      .eq("code", updates.purpose_code)
      .eq("is_active", true)
      .maybeSingle();
    if (error || !data) {
      throw new ApiError("Purpose is missing or inactive.", 400);
    }
  }

  const changed = { ...updates };
  delete changed.document_code;
  delete changed.sequence_no;

  // document_code and sequence_no intentionally remain unchanged; category/purpose
  // edits do not regenerate an existing document's code.
  if (Object.keys(changed).length === 0) {
    throw new ApiError("No document fields provided.", 400);
  }

  const merged = { ...existing, ...changed };
  const rules = merged.category_code
    ? await getRequiredFieldRules(merged.category_code)
    : [];
  const missingFields = computeMissingFields(merged, rules);

  changed.missing_fields = missingFields;
  if (existing.record_status !== "archived") {
    changed.record_status = missingFields.length > 0 ? "incomplete" : "complete";
  }

  const updated = await updateDocumentInRepository(id, changed);
  if (!updated) {
    throw new ApiError("Document not found.", 404);
  }

  await logAudit({
    actorId,
    action: "DOCUMENT_UPDATED",
    entityType: "document",
    entityId: id,
    oldValues: existing,
    newValues: updated,
  });

  return updated;
}
