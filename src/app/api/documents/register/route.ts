import { z } from "zod";
import { registerDocument } from "@/lib/services/document-registration.service";
import { writeCodeNow } from "@/lib/services/document.service";
import { requireRole } from "@/lib/services/authorization-service";
import { ApiError } from "@/lib/utils/api-error";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// File metadata comes from drive_files (written by the sync), never from the client.
const requestSchema = z.strictObject({
  driveFileId: z.string().trim().min(1).max(200),
  categoryCode: z.string().regex(/^[A-Z]{3}$/, "Choose a category."),
  purposeCode: z.string().regex(/^[ABC][0-9]$/, "Choose a purpose."),
  title: z.string().trim().max(500).optional(),
  description: z.string().trim().max(5000).optional(),
  documentDate: z.iso.date().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireRole(["staff", "admin"]);

    const body = await request.json().catch(() => {
      throw new ApiError("Request body must be valid JSON.", 400);
    });
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(parsed.error.issues.map((issue) => issue.message).join(" "), 400);
    }

    const document = await registerDocument(parsed.data);
    const codeWritten = await writeCodeNow(document, user.id);
    return successResponse({ document, codeWritten }, `Registered as ${document.document_code}.`, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
