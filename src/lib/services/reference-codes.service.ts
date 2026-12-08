import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/utils/api-error";
import { fromDbError } from "@/lib/utils/db-error";
import type {
  CategoryReferenceCode,
  ClassificationRuleReference,
  PurposeReferenceCode,
} from "@/types/reference-codes";

// ---------------------------------------------------------------- validation (UC-1.4)

const name = z.string().trim().min(1, "Name is required.").max(200);
const description = z.string().trim().max(1000).nullable().optional();

// Accepts patterns the database will accept too (it re-checks with its own regex engine).
const pattern = z
  .string()
  .trim()
  .min(1, "Pattern is required.")
  .max(500)
  .refine((value) => {
    try {
      new RegExp(value, "i");
      return true;
    } catch {
      return false;
    }
  }, "Pattern is not a valid regular expression.");

export const categoryCreateSchema = z.strictObject({
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Category code must be 3 letters, e.g. EVT."),
  name,
  description,
});
export const categoryUpdateSchema = z.strictObject({ name: name.optional(), description, is_active: z.boolean().optional() });

const group = z.enum(["Internal", "University", "External"], "Choose a group.");
export const purposeCreateSchema = z.strictObject({
  code: z.string().trim().toUpperCase().regex(/^[ABC][0-9]$/, "Purpose code must be A, B or C followed by one digit, e.g. A2."),
  group_name: group,
  name,
  description,
});
export const purposeUpdateSchema = z.strictObject({
  name: name.optional(),
  group_name: group.optional(),
  description,
  is_active: z.boolean().optional(),
});

export const ruleCreateSchema = z.strictObject({
  pattern,
  match_on: z.enum(["filename", "folder_path", "ocr_text"], "Choose what the pattern matches."),
  category_code: z.string().regex(/^[A-Z]{3}$/, "Choose a category."),
  purpose_code: z.string().regex(/^[ABC][0-9]$/, "Choose a purpose."),
  priority: z.number().int().min(0).max(10000).default(100),
});
export const ruleUpdateSchema = ruleCreateSchema.partial().extend({ is_active: z.boolean().optional() });

export const requiredFieldSchema = z.strictObject({
  category_code: z.string().regex(/^[A-Z]{3}$/),
  field_name: z.enum(["title", "description", "document_date"]),
  is_required: z.boolean(),
});

export function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) throw new ApiError(result.error.issues.map((i) => i.message).join(" "), 400);
  return result.data;
}

// ---------------------------------------------------------------- reads

export async function getReferenceCategories(includeInactive = false): Promise<CategoryReferenceCode[]> {
  const supabase = await createClient();
  let query = supabase.from("categories").select("*").order("code");
  if (!includeInactive) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error) throw fromDbError(error, "Failed to retrieve reference categories.");
  return data;
}

export async function getReferencePurposes(includeInactive = false): Promise<PurposeReferenceCode[]> {
  const supabase = await createClient();
  let query = supabase.from("purposes").select("*").order("code");
  if (!includeInactive) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error) throw fromDbError(error, "Failed to retrieve reference purposes.");
  return data;
}

export async function getReferenceRules(filters: {
  categoryCode?: string;
  purposeCode?: string;
  includeInactive?: boolean;
}): Promise<ClassificationRuleReference[]> {
  const supabase = await createClient();
  let query = supabase.from("classification_rules").select("*").order("priority").order("id");
  if (!filters.includeInactive) query = query.eq("is_active", true);
  if (filters.categoryCode) query = query.eq("category_code", filters.categoryCode);
  if (filters.purposeCode) query = query.eq("purpose_code", filters.purposeCode);
  const { data, error } = await query;
  if (error) throw fromDbError(error, "Failed to retrieve reference rules.");
  return data;
}

export async function getRequiredFields() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("required_field_rules").select("*").order("category_code").order("field_name");
  if (error) throw fromDbError(error, "Failed to retrieve required fields.");
  return data;
}

// ---------------------------------------------------------------- writes (RLS: Administrators)

// Database messages for rules (inactive code, never delete) are already user-facing.
async function single<T>(promise: PromiseLike<{ data: T | null; error: { code?: string; message: string } | null }>, what: string) {
  const { data, error } = await promise;
  if (error?.code === "23505") throw new ApiError(`This ${what} already exists.`, 409);
  if (error?.code === "23503") throw new ApiError("The chosen category or purpose does not exist.", 400);
  if (error) throw fromDbError(error, `Failed to save the ${what}.`);
  if (!data) throw new ApiError(`That ${what} was not found.`, 404);
  return data;
}

export async function createCategory(input: z.infer<typeof categoryCreateSchema>) {
  const supabase = await createClient();
  return single(supabase.from("categories").insert(input).select().single(), "category");
}

export async function updateCategory(code: string, input: z.infer<typeof categoryUpdateSchema>) {
  const supabase = await createClient();
  return single(supabase.from("categories").update(input).eq("code", code).select().maybeSingle(), "category");
}

export async function createPurpose(input: z.infer<typeof purposeCreateSchema>) {
  const supabase = await createClient();
  return single(supabase.from("purposes").insert(input).select().single(), "purpose");
}

export async function updatePurpose(code: string, input: z.infer<typeof purposeUpdateSchema>) {
  const supabase = await createClient();
  return single(supabase.from("purposes").update(input).eq("code", code).select().maybeSingle(), "purpose");
}

export async function createRule(input: z.infer<typeof ruleCreateSchema>) {
  const supabase = await createClient();
  return single(supabase.from("classification_rules").insert(input).select().single(), "rule");
}

export async function updateRule(id: number, input: z.infer<typeof ruleUpdateSchema>) {
  const supabase = await createClient();
  return single(supabase.from("classification_rules").update(input).eq("id", id).select().maybeSingle(), "rule");
}

export async function setRequiredField(input: z.infer<typeof requiredFieldSchema>) {
  const supabase = await createClient();
  return single(
    supabase.from("required_field_rules").upsert(input, { onConflict: "category_code,field_name" }).select().single(),
    "required field"
  );
}
