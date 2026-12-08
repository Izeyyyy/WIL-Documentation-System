import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/utils/api-error";
import { fromDbError } from "@/lib/utils/db-error";

export const PAGE_SIZE = 25;
export const EXPORT_LIMIT = 5000;

const date = z.iso.date();
export const searchSchema = z
  .object({
    q: z.string().trim().max(200).optional(),
    category: z.string().regex(/^[A-Z]{3}$/).optional(),
    purpose: z.string().regex(/^[ABC][0-9]$/).optional(),
    codeStatus: z.enum(["provisional", "confirmed"]).optional(),
    recordStatus: z.enum(["complete", "incomplete"]).optional(),
    includeRemoved: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
    docFrom: date.optional(),
    docTo: date.optional(),
    regFrom: date.optional(),
    regTo: date.optional(),
    sort: z.enum(["registered_at", "document_code", "title", "document_date", "category_code", "purpose_code"]).default("registered_at"),
    dir: z.enum(["asc", "desc"]).default("desc"),
    page: z.coerce.number().int().positive().default(1),
  })
  .refine((v) => !v.docFrom || !v.docTo || v.docFrom <= v.docTo, { message: "The document date range is reversed." })
  .refine((v) => !v.regFrom || !v.regTo || v.regFrom <= v.regTo, { message: "The registration date range is reversed." });

export type SearchInput = z.infer<typeof searchSchema>;

export function parseSearch(url: string): SearchInput {
  const params = Object.fromEntries([...new URL(url).searchParams].filter(([, v]) => v !== ""));
  const parsed = searchSchema.safeParse(params);
  if (!parsed.success) throw new ApiError(parsed.error.issues.map((i) => i.message).join(" "), 400);
  return parsed.data;
}

/** UC-3.1 masterlist search. Runs as the caller (RLS applies); registration dates are Manila days. */
export async function searchDocuments(input: SearchInput, limit = PAGE_SIZE, offset = (input.page - 1) * PAGE_SIZE) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_documents", {
    p_query: input.q,
    p_category: input.category,
    p_purpose: input.purpose,
    p_code_status: input.codeStatus,
    p_record_status: input.recordStatus,
    p_include_removed: input.includeRemoved ?? false,
    p_doc_from: input.docFrom,
    p_doc_to: input.docTo,
    p_reg_from: input.regFrom ? `${input.regFrom}T00:00:00+08:00` : undefined,
    p_reg_to: input.regTo ? `${input.regTo}T23:59:59.999+08:00` : undefined,
    p_sort: input.sort,
    p_desc: input.dir === "desc",
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw fromDbError(error, "Search failed. Try again.");
  const total = data[0]?.total_count ?? 0;
  return {
    rows: data.map(({ total_count: _t, ...row }) => row), // eslint-disable-line @typescript-eslint/no-unused-vars
    pagination: { page: input.page, pageSize: limit, totalCount: total, totalPages: Math.ceil(total / PAGE_SIZE) },
  };
}
