// UC-4.1 placeholder detection for Google Docs templates. Pure functions over documents.get output.

type Node = Record<string, unknown>;
const TOKEN = /\{\{\s*([^{}]*?)\s*\}\}/g;
const NAME = /^[A-Za-z0-9_.]+$/;
// Loop/section syntax ({{#rows}}, {{/rows}}, {{items[]}}) would need rows repeated per item.
const VARIABLE_ROWS = /^[#/^]|\[\]/;

export const SYSTEM_KEYS = ["today", "prepared_by", "report_code"] as const;

/** All text of a document: body, tables (recursively), headers and footers, one line per paragraph. */
export function extractText(doc: Node): string {
  const lines: string[] = [];
  const walk = (content: unknown) => {
    for (const el of (content as Node[] | undefined) ?? []) {
      const paragraph = el.paragraph as { elements?: { textRun?: { content?: string } }[] } | undefined;
      if (paragraph) lines.push((paragraph.elements ?? []).map((e) => e.textRun?.content ?? "").join(""));
      const table = el.table as { tableRows?: { tableCells?: { content?: unknown }[] }[] } | undefined;
      table?.tableRows?.forEach((row) => row.tableCells?.forEach((cell) => walk(cell.content)));
      if (el.tableOfContents) walk((el.tableOfContents as Node).content);
    }
  };
  walk((doc.body as Node | undefined)?.content);
  for (const part of ["headers", "footers"]) {
    for (const section of Object.values((doc[part] as Record<string, Node> | undefined) ?? {})) walk(section.content);
  }
  return lines.join("\n");
}

export type PlaceholderScan = { placeholders: string[]; problems: string[] };

/** Unique placeholder names in document order, plus problems that make the template unusable. */
export function findPlaceholders(text: string): PlaceholderScan {
  const placeholders: string[] = [];
  const invalid = new Set<string>();
  let variableRows = false;
  for (const [, raw] of text.matchAll(TOKEN)) {
    if (VARIABLE_ROWS.test(raw)) variableRows = true;
    else if (!NAME.test(raw)) invalid.add(raw);
    else if (!placeholders.includes(raw)) placeholders.push(raw);
  }
  const problems: string[] = [];
  if (variableRows) problems.push("The template uses repeating rows ({{#…}} or […]). Variable-row tables are not supported; use fixed placeholders.");
  if (invalid.size) problems.push(`Placeholder names may use only letters, digits, _ and . (found: ${[...invalid].map((p) => `{{${p}}}`).join(", ")}).`);
  if (!placeholders.length && !problems.length) problems.push("No {{placeholder}} markers were found in this Google Doc. Add them, then scan again.");
  return { placeholders, problems };
}

/** Starting values for the field mapping table; the Administrator can change all of them. */
export function suggestField(placeholder: string) {
  const key = placeholder.toLowerCase();
  const system = (SYSTEM_KEYS as readonly string[]).includes(key);
  const label = placeholder.replace(/[_.]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, (c) => c.toUpperCase());
  return {
    placeholder,
    label,
    source: system ? ("system" as const) : ("user_input" as const),
    source_key: system ? key : null,
    data_type: /date|day/.test(key) ? "date" : /count|number|total|participants|amount|qty/.test(key) ? "number" : "text",
    is_required: !system,
  };
}

/** Values shown in the Doc: dates as "November 30, 2026"; everything else as typed. */
export function formatValue(value: string, dataType: string): string {
  if (dataType === "date" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00+08:00`).toLocaleDateString("en-US", { timeZone: "Asia/Manila", dateStyle: "long" });
  }
  return value;
}
