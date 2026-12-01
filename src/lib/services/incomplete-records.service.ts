import type { Tables } from "@/types/database.types";
import type { Document } from "@/types/document";

const FIELD_MAP: Record<string, keyof Document> = {
  title: "title",
  document_date: "document_date",
  description: "description",
};

export function computeMissingFields(
  document: Document,
  rules: Tables<"required_field_rules">[]
): string[] {
  const missing: string[] = [];

  for (const rule of rules) {
    if (!rule.is_required) continue;

    const column = FIELD_MAP[rule.field_name];
    if (!column) {
      continue;
    }

    const value = document[column];
    if (typeof value !== "string" || value.trim().length === 0) {
      missing.push(rule.field_name);
    }
  }

  return [...new Set(missing)];
}
