// Cells starting with these run as formulas in Excel/Sheets (CSV injection), so they get a ' prefix.
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text;
}

/** RFC 4180 CSV with a header row. `columns` maps header -> row key. */
export function toCsv<T extends Record<string, unknown>>(columns: [string, keyof T][], rows: T[]): string {
  const lines = [columns.map(([header]) => cell(header)).join(",")];
  for (const row of rows) lines.push(columns.map(([, key]) => cell(row[key])).join(","));
  return lines.join("\r\n") + "\r\n";
}

export function csvResponse(csv: string, filename: string) {
  // BOM so Excel opens UTF-8 (names with ñ etc.) correctly.
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
