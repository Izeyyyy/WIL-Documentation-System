import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";
import { getDocumentById } from "@/lib/repositories/document-repository";
import { requireRole } from "@/lib/services/authorization-service";
import { ApiError } from "@/lib/utils/api-error";
import { isUuid } from "@/lib/utils/is-uuid";
import { z } from "zod";
import { updateDocument } from "@/lib/services/document-management.service";

export const updateDocumentSchema = z
  .object({
    title: z.string().trim().nullable().optional(),
    description: z.string().trim().nullable().optional(),
    document_date: z.iso.date().nullable().optional(),
    category_code: z.string().trim().min(1).nullable().optional(),
    purpose_code: z.string().trim().min(1).nullable().optional(),
    doc_year: z.number().int().min(1).max(9999).nullable().optional(),
    office_code: z.string().trim().min(1).nullable().optional(),
  })
  .strict();

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(["admin", "staff", "viewer"]);

    const { id } = await params;

    if (!isUuid(id)) {
      throw new ApiError("Invalid document ID.", 400);
    }

    const document = await getDocumentById(id);

    if (!document) {
      throw new ApiError("Document not found.", 404);
    }

    return successResponse(
      document,
      "Document retrieved successfully."
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["staff", "admin"]);
    const { id } = await params;

    if (!isUuid(id)) {
      throw new ApiError("Invalid document ID.", 400);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApiError("Request body must be valid JSON.", 400);
    }

    const parsed = updateDocumentSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError("Invalid document update.", 400);
    }
    if (Object.keys(parsed.data).length === 0) {
      throw new ApiError("No document fields provided.", 400);
    }

    const document = await updateDocument(id, parsed.data, user.id);
    return successResponse(document, "Document updated successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}