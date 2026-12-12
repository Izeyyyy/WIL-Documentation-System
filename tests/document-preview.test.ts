import { test, mock } from "node:test";
import assert from "node:assert/strict";

const { ApiError } = await import("@/lib/utils/api-error");

let file: Record<string, unknown> | null = null;
let role = "viewer";
const audits: Record<string, unknown>[] = [];

mock.module("@/lib/services/document.service", {
  namedExports: { getDocumentDetail: async (id: string) => ({ id, title: "Minutes", drive_files: file }) },
});
mock.module("@/lib/services/audit.service", { namedExports: { logAudit: async (e: Record<string, unknown>) => void audits.push(e) } });
mock.module("@/lib/services/authorization-service", {
  namedExports: {
    requireRole: async (allowed: string[]) => {
      if (!allowed.includes(role)) throw new ApiError("You do not have permission to perform this action.", 403);
      return { id: "u1", role };
    },
  },
});

const { buildDocumentPreviewLinks, getDocumentPreview } = await import("@/lib/services/document-preview.service");
const { GET } = await import("@/app/api/documents/[id]/preview/route");

const DOC_ID = "11111111-1111-4111-8111-111111111111";
const call = (id: string) => GET(new Request(`https://app.test/api/documents/${id}/preview`), { params: Promise.resolve({ id }) });

test("preview links point at Google Drive", () => {
  const links = buildDocumentPreviewLinks("abc123", "https://docs.google.com/document/d/abc123/edit");
  assert.equal(links.previewUrl, "https://drive.google.com/file/d/abc123/preview");
  assert.equal(links.webViewLink, "https://docs.google.com/document/d/abc123/edit");
  assert.equal(links.downloadUrl, "https://drive.google.com/uc?export=download&id=abc123");
  assert.equal(buildDocumentPreviewLinks("abc123").webViewLink, links.previewUrl);
});

test("preview links reject non-Google hosts, plain http and bad file ids", () => {
  assert.throws(() => buildDocumentPreviewLinks("abc123", "https://evil.example/file"), /not hosted by Google/);
  assert.throws(() => buildDocumentPreviewLinks("abc123", "http://drive.google.com/file/d/abc123"), /not hosted by Google/);
  assert.throws(() => buildDocumentPreviewLinks("abc/123"), /Invalid Google Drive file ID/);
  assert.throws(() => buildDocumentPreviewLinks("abc?x=1"), /Invalid Google Drive file ID/);
  assert.throws(() => buildDocumentPreviewLinks(""), /Invalid Google Drive file ID/);
});

test("preview of a trashed or removed file is 409 and not audited", async () => {
  audits.length = 0;
  for (const f of [{ drive_file_id: "abc", is_trashed: true }, { drive_file_id: "abc", registration_status: "removed" }]) {
    file = f;
    await assert.rejects(getDocumentPreview(DOC_ID, "u1"), (e: InstanceType<typeof ApiError>) => e.statusCode === 409);
  }
  file = null;
  await assert.rejects(getDocumentPreview(DOC_ID, "u1"), (e: InstanceType<typeof ApiError>) => e.statusCode === 404);
  assert.equal(audits.length, 0);
});

test("a viewer can preview; the view is audited as DOCUMENT_VIEWED", async () => {
  audits.length = 0;
  role = "viewer";
  file = { drive_file_id: "abc", name: "minutes.pdf", mime_type: "application/pdf", web_view_link: "https://drive.google.com/file/d/abc/view", is_trashed: false };
  const res = await call(DOC_ID);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.previewUrl, "https://drive.google.com/file/d/abc/preview");
  assert.deepEqual(audits, [{ actorId: "u1", action: "DOCUMENT_VIEWED", entityType: "documents", entityId: DOC_ID }]);
});

test("preview route rejects bad ids and unknown roles", async () => {
  role = "viewer";
  assert.equal((await call("not-a-uuid")).status, 400);
  role = "guest";
  assert.equal((await call(DOC_ID)).status, 403);
});
