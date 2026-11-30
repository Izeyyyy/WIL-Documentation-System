import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { extractText, findPlaceholders, formatValue, suggestField } from "@/lib/reports/placeholders";

// ---------------------------------------------------------------- fakes for generateReport

const fields = [
  { placeholder: "event_title", label: "Event title", source: "user_input", source_key: null, data_type: "text", is_required: true, sort_order: 1 },
  { placeholder: "event_date", label: "Event date", source: "user_input", source_key: null, data_type: "date", is_required: true, sort_order: 2 },
  { placeholder: "participants", label: "Participants", source: "user_input", source_key: null, data_type: "number", is_required: false, sort_order: 3 },
  { placeholder: "prepared_by", label: "Prepared by", source: "system", source_key: "prepared_by", data_type: "text", is_required: false, sort_order: 4 },
  { placeholder: "report_code", label: "Code", source: "system", source_key: "report_code", data_type: "text", is_required: false, sort_order: 5 },
];
const template = { id: "t1", name: "Event", is_active: true, google_doc_id: "tpl", output_folder_id: "out", category_code: "EVT", purpose_code: null, template_fields: fields };
const log = { google: [] as string[], deletedRows: [] as string[], reports: [] as Record<string, unknown>[], audits: [] as string[] };
let failReplace = false;

const google = {
  copyFile: async () => (log.google.push("copy"), { id: "copy1", name: "R", mimeType: "doc", webViewLink: "https://docs.google.com/x" }),
  replaceAllText: async (_id: string, r: Record<string, string>) => {
    log.google.push(`replace:${Object.keys(r).filter((k) => !k.startsWith("{{ ")).join(",")}`);
    if (failReplace) throw new Error("Docs API down.");
  },
  deleteOwnCopy: async (id: string) => void log.google.push(`delete:${id}`),
};
const chain = (data: unknown) => {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "order", "limit", "update"]) q[m] = () => q;
  q.maybeSingle = async () => ({ data, error: null });
  return q;
};
mock.module("@/lib/google/server", { namedExports: { getGoogleClient: async () => google } });
mock.module("@/lib/supabase/admin", {
  namedExports: {
    createAdminClient: () => ({
      from: () => ({
        ...chain({ folder_path: "Reports" }),
        insert: async () => ({ error: null }),
        delete: () => ({ eq: async (_c: string, id: string) => void log.deletedRows.push(id) }),
      }),
    }),
  },
});
mock.module("@/lib/supabase/server", {
  namedExports: {
    createClient: async () => ({
      from: (table: string) =>
        table === "report_templates"
          ? chain(template)
          : { insert: (row: Record<string, unknown>) => (log.reports.push(row), chain({ id: "r1", ...row })) },
      rpc: async () => ({ data: { id: "d1", drive_file_id: "copy1", document_code: "WIL-EVT-A2-2026-009" }, error: null }),
    }),
  },
});
mock.module("@/lib/services/audit.service", { namedExports: { logAudit: async (e: { action: string }) => void log.audits.push(e.action) } });
mock.module("@/lib/services/document.service", { namedExports: { writeCodeNow: async () => true } });

const { generateReport, checkInputs } = await import("@/lib/services/report.service");
const actor = { id: "u1", full_name: "Ana Cruz", email: "ana@gmail.com" };
const input = { template_id: "00000000-0000-4000-8000-000000000001", title: "Launch report", purpose_code: "A2", values: { event_title: "Launch", event_date: "2026-11-30" }, related_document_ids: [] };

// ---------------------------------------------------------------- placeholder detection

test("placeholders are found in body paragraphs, tables and headers, in order and unique", () => {
  const p = (text: string) => ({ paragraph: { elements: [{ textRun: { content: text } }] } });
  const doc = {
    body: { content: [p("Title: {{event_title}} on {{ event_date }}"), { table: { tableRows: [{ tableCells: [{ content: [p("{{participants}}")] }] }] } }, p("again {{event_title}}")] },
    headers: { h1: { content: [p("{{report_code}}")] } },
  };
  assert.deepEqual(findPlaceholders(extractText(doc)), { placeholders: ["event_title", "event_date", "participants", "report_code"], problems: [] });
});

test("templates without placeholders, with repeating rows or bad names are rejected", () => {
  assert.match(findPlaceholders("plain text").problems[0], /No \{\{placeholder\}\}/);
  assert.match(findPlaceholders("{{#rows}} {{name}} {{/rows}}").problems[0], /Variable-row tables are not supported/);
  assert.match(findPlaceholders("{{items[]}}").problems[0], /Variable-row/);
  assert.match(findPlaceholders("{{event title}}").problems[0], /letters, digits/);
});

test("field suggestions and value formatting", () => {
  assert.deepEqual(suggestField("event_date"), { placeholder: "event_date", label: "Event date", source: "user_input", source_key: null, data_type: "date", is_required: true });
  assert.equal(suggestField("prepared_by").source, "system");
  assert.equal(suggestField("numberOfParticipants").data_type, "number");
  assert.equal(formatValue("2026-11-30", "date"), "November 30, 2026");
});

test("missing and malformed inputs are reported by label; system fields are never required from the user", () => {
  assert.deepEqual(checkInputs(fields, { event_title: " ", participants: "twelve" }), { missing: ["Event title", "Event date"], invalid: ["Participants must be a number"] });
});

// ---------------------------------------------------------------- generation

test("generate: copy, fill, register, then the report code; record and audit written", async () => {
  const res = await generateReport(input, actor);
  assert.deepEqual(log.google, ["copy", "replace:{{event_title}},{{event_date}},{{participants}},{{prepared_by}}", "replace:{{report_code}}"]);
  assert.equal(res.document.document_code, "WIL-EVT-A2-2026-009");
  assert.equal(log.reports.at(-1)?.status, "generated");
  assert.ok(typeof res.durationMs === "number");
  assert.deepEqual(log.audits, ["REPORT_GENERATED"]);
});

test("generate failure deletes the partial copy and keeps the inputs as a failed record", async () => {
  log.google.length = 0;
  failReplace = true;
  await assert.rejects(generateReport(input, actor), /Your inputs were kept/);
  failReplace = false;
  assert.ok(log.google.includes("delete:copy1"));
  assert.equal(log.reports.at(-1)?.status, "failed");
  assert.deepEqual(log.reports.at(-1)?.input_values, input.values);
  assert.equal(log.audits.at(-1), "REPORT_FAILED");
});

test("generation is blocked while required inputs are missing, before any Drive call", async () => {
  log.google.length = 0;
  await assert.rejects(generateReport({ ...input, values: {} }, actor), /Fill in the missing inputs: Event title, Event date/);
  assert.equal(log.google.length, 0);
});
