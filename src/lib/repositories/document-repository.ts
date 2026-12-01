
import { createRepositoryClient } from "./base-repository";
import type { Document } from "@/types/document";
import { ApiError } from "@/lib/utils/api-error";
import type { TablesUpdate } from "@/types/database.types";
import type { Tables } from "@/types/database.types";

export async function getDocuments(
  page: number = 1,
  pageSize: number = 25,
  filters: {
    q?: string;
    category?: string;
    purpose?: string;
    year?: number;
    status?: Document["record_status"];
  } = {}
) {
  const supabase = await createRepositoryClient();
  const from = (page - 1) * pageSize;
  let query = supabase
    .from("documents")
    .select("*", { count: "exact" })
    .order("registered_at", { ascending: false })
    .order("id", { ascending: true });

  if (filters.q) {
    const escaped = escapeSearchQuery(filters.q);
    query = query.or(
      `document_code.ilike.%${escaped}%,title.ilike.%${escaped}%`
    );
  }
  if (filters.category) query = query.eq("category_code", filters.category);
  if (filters.purpose) query = query.eq("purpose_code", filters.purpose);
  if (filters.year !== undefined) query = query.eq("doc_year", filters.year);
  if (filters.status) query = query.eq("record_status", filters.status);

  const result = await query.range(from, from + pageSize - 1);
  if (result.error) {
    console.error("Failed to retrieve documents:", result.error);
    throw new ApiError("Failed to retrieve documents.", 500);
  }

  const totalCount = result.count ?? 0;
  return {
    documents: (result.data ?? []) as Document[],
    pagination: {
      page,
      pageSize,
      totalCount,
      totalPages: Math.ceil(totalCount / pageSize),
    },
  };
}

export function escapeSearchQuery(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .replace(/,/g, "\\,");
}

export async function getIncompleteDocuments(
  page: number,
  pageSize: number,
  filters: {
    category?: string;
    missingField?: string;
    codeStatus?: "provisional" | "confirmed";
  }
) {
  const supabase = await createRepositoryClient();
  const from = (page - 1) * pageSize;
  let query = supabase
    .from("documents")
    .select("*", { count: "exact" })
    .eq("record_status", "incomplete")
    .order("registered_at", { ascending: false })
    .order("id", { ascending: true });

  if (filters.category) query = query.eq("category_code", filters.category);
  if (filters.missingField) query = query.contains("missing_fields", [filters.missingField]);
  if (filters.codeStatus) query = query.eq("code_status", filters.codeStatus);

  const result = await query.range(from, from + pageSize - 1);
  if (result.error) {
    console.error("Failed to retrieve incomplete documents:", result.error);
    throw new ApiError("Failed to retrieve incomplete documents.", 500);
  }

  const totalCount = result.count ?? 0;
  return {
    documents: (result.data ?? []) as Document[],
    pagination: {
      page,
      pageSize,
      totalCount,
      totalPages: Math.ceil(totalCount / pageSize),
    },
  };
}

export async function getDriveFileById(driveFileId: string) {
  const supabase = await createRepositoryClient();
  const { data, error } = await supabase
    .from("drive_files")
    .select("drive_file_id,name,mime_type,web_view_link,is_trashed")
    .eq("drive_file_id", driveFileId)
    .maybeSingle();

  if (error) {
    console.error("Drive file retrieval failed:", error);
    throw new ApiError("Failed to retrieve drive file.", 500);
  }

  return data;
}

export async function getDocumentById(
  id: string
): Promise<Document | null> {
  const supabase = await createRepositoryClient();

  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Document retrieval failed:", error);

    throw new ApiError(
        "Failed to retrieve document.",
        500
    );
  }

  return data as Document | null;
}

export type UpdateDocumentData = TablesUpdate<"documents">;

/** Returns null when no document has this id. */
export async function updateDocument(
  id: string,
  updates: UpdateDocumentData
): Promise<Document | null> {
  const supabase = await createRepositoryClient();

  const { data, error } = await supabase
    .from("documents")
    .update(updates)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    console.error("Document update failed:", error);
    throw new ApiError("Failed to update document.", 500);
  }

  return data as Document | null;
}

export async function getRequiredFieldRules(
  categoryCode: string
): Promise<Tables<"required_field_rules">[]> {
  const supabase = await createRepositoryClient();
  const { data, error } = await supabase
    .from("required_field_rules")
    .select("*")
    .eq("category_code", categoryCode)
    .eq("is_required", true);

  if (error) {
    console.error("Required field rules retrieval failed:", error);
    throw new ApiError("Failed to retrieve required field rules.", 500);
  }

  return data ?? [];
}
