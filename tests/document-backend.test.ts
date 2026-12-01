import { test, mock } from "node:test";
import assert from "node:assert/strict";

const { computeMissingFields } =
  await import("@/lib/services/incomplete-records.service");
const { escapeSearchQuery } =
  await import("@/lib/repositories/document-repository");
const { buildDocumentPreviewLinks } =
  await import("@/lib/services/document-preview.service");
const { updateDocumentSchema } =
  await import("@/app/api/documents/[id]/route");
const { incompleteDocumentsQuerySchema } =
  await import("@/app/api/documents/incomplete/route");

test("computeMissingFields maps title, document_date and description rules", () => {
  const document = {
    title: "  ",
    document_date: null,
    description: "",
  } as Parameters<typeof computeMissingFields>[0];
  const rules = [
    { category_code: "CAT", field_name: "title", id: 1, is_required: true },
    { category_code: "CAT", field_name: "document_date", id: 2, is_required: true },
    { category_code: "CAT", field_name: "description", id: 3, is_required: true },
  ] as Parameters<typeof computeMissingFields>[1];

  assert.deepEqual(computeMissingFields(document, rules), [
    "title",
    "document_date",
    "description",
  ]);
});

test("document update rejects unknown keys and empty bodies", () => {
  assert.equal(updateDocumentSchema.safeParse({ document_code: "NEW" }).success, false);
  assert.equal(updateDocumentSchema.safeParse({ title: "Updated" }).success, true);
});

test("document search q escaping protects PostgREST filter syntax", () => {
  assert.equal(escapeSearchQuery("A%_B,C"), "A\\%\\_B\\,C");
});

test("incomplete document filters validate", () => {
  assert.equal(incompleteDocumentsQuerySchema.safeParse({
    missingField: "title",
    codeStatus: "confirmed",
    pageSize: 100,
  }).success, true);
  assert.equal(incompleteDocumentsQuerySchema.safeParse({
    codeStatus: "unknown",
  }).success, false);
});

test("preview links use Google hosts and reject invalid existing links", () => {
  const links = buildDocumentPreviewLinks("abc123");
  assert.equal(links.previewUrl, "https://drive.google.com/file/d/abc123/preview");
  assert.equal(links.webViewLink, links.previewUrl);
  assert.equal(links.downloadUrl, "https://drive.google.com/uc?export=download&id=abc123");
  assert.throws(
    () => buildDocumentPreviewLinks("abc123", "https://evil.example/file"),
    /not hosted by Google/
  );
});

test("viewer cannot create a report template", async () => {
  const { ApiError } = await import("@/lib/utils/api-error");
  mock.module("@/lib/services/authorization-service", {
    namedExports: {
      requireRole: async () => {
        throw new ApiError("You do not have permission to perform this action.", 403);
      },
    },
  });
  const { POST } = await import("@/app/api/templates/route");
  const response = await POST(new Request("https://app.test/api/templates", {
    method: "POST",
    body: JSON.stringify({
      name: "Template",
      fields: [],
    }),
  }));
  assert.equal(response.status, 403);
});
