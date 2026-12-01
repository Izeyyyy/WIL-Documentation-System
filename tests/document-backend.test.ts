import { test } from "node:test";
import assert from "node:assert/strict";

const { computeMissingFields } =
  await import("@/lib/services/incomplete-records.service");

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