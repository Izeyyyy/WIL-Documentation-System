import { ApiError } from "@/lib/utils/api-error";
import { logAudit } from "@/lib/services/audit.service";
import { getDocumentDetail } from "@/lib/services/document.service";

function isGoogleDriveHost(link: string): boolean {
  try {
    const url = new URL(link);
    return url.protocol === "https:" && (url.hostname === "drive.google.com" || url.hostname === "docs.google.com");
  } catch {
    return false;
  }
}

/** Preview, open and download links for a Drive file. Only Google-hosted https links are returned. */
export function buildDocumentPreviewLinks(driveFileId: string, webViewLink?: string | null) {
  if (!driveFileId || /[/?#]/.test(driveFileId)) {
    throw new ApiError("Invalid Google Drive file ID.", 400);
  }
  if (webViewLink && !isGoogleDriveHost(webViewLink)) {
    throw new ApiError("Drive file link is not hosted by Google.", 400);
  }

  const encodedId = encodeURIComponent(driveFileId);
  const previewUrl = `https://drive.google.com/file/d/${encodedId}/preview`;
  return {
    previewUrl,
    webViewLink: webViewLink || previewUrl,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${encodedId}`,
  };
}

/** UC-3.2 Preview and Open Document. RLS applies through getDocumentDetail; each view is audited. */
export async function getDocumentPreview(documentId: string, actorId: string) {
  const document = await getDocumentDetail(documentId); // 404 when the caller cannot see it
  const file = document.drive_files;
  if (!file) throw new ApiError("Document drive file not found.", 404);
  if (file.is_trashed || file.registration_status === "removed") {
    throw new ApiError("This file was removed from the Shared Drive. Its record is kept.", 409);
  }

  const links = buildDocumentPreviewLinks(file.drive_file_id, file.web_view_link);

  await logAudit({ actorId, action: "DOCUMENT_VIEWED", entityType: "documents", entityId: documentId });

  return { documentId, title: document.title ?? file.name, mimeType: file.mime_type, ...links };
}
