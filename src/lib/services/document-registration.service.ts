import { createClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/utils/api-error";
import { fromDbError } from "@/lib/utils/db-error";
import type { Document } from "@/types/document";

export type RegisterDocumentInput = {
  driveFileId: string;
  categoryCode: string;
  purposeCode: string;
  title?: string;
  description?: string;
  documentDate?: string;
};

/**
 * Gives a queued Drive file a confirmed code. All checks (role, excluded/removed/already
 * registered, active codes) and the code itself run in one transaction in register_document().
 * The audit row is written by the documents trigger.
 */
export async function registerDocument(input: RegisterDocumentInput): Promise<Document> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_document", {
    p_drive_file_id: input.driveFileId,
    p_category: input.categoryCode,
    p_purpose: input.purposeCode,
    p_code_status: "confirmed",
    p_title: input.title,
    p_description: input.description,
    p_document_date: input.documentDate,
  });

  if (error) throw fromDbError(error, "Failed to register document.");
  if (!data) throw new ApiError("Failed to register document.", 500);
  return data as Document;
}
