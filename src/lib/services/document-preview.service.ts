import { ApiError } from "@/lib/utils/api-error";
import { logAudit } from "@/lib/services/audit.service";
import { getDocumentById, getDriveFileById } from "@/lib/repositories/document-repository";

function isGoogleDriveHost(link: string): boolean {
  try {
    const url = new URL(link);
    return url.protocol === "https:" &&
      (url.hostname === "drive.google.com" || url.hostname === "docs.google.com");
  } catch {
    return false;
  }
}

export function buildDocumentPreviewLinks(driveFileId: string, webViewLink?: string | null) {
  if (!driveFileId || driveFileId.includes("/") || driveFileId.includes("?") || driveFileId.includes("#")) {
    throw new ApiError("Invalid Google Drive file ID.", 400);
  }
  if (webViewLink && !isGoogleDriveHost(webViewLink)) {
    throw new ApiError("Drive file link is not hosted by Google.", 400);
  }

  const encodedId = encodeURIComponent(driveFileId);
  const previewUrl = `https://drive.google.com/file/d/${encodedId}/preview`;
  return {
    previewUrl,
    webViewLink: webViewLink && isGoogleDriveHost(webViewLink) ? webViewLink : previewUrl,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${encodedId}`,
  };
}

export async function getDocumentPreview(documentId: string, actorId: string) {
  const document = await getDocumentById(documentId);
  if (!document) throw new ApiError("Document not found.", 404);

  const driveFile = await getDriveFileById(document.drive_file_id);
  if (!driveFile) throw new ApiError("Document drive file not found.", 404);
  if (driveFile.is_trashed) throw new ApiError("Document drive file is trashed.", 409);

  const links = buildDocumentPreviewLinks(
    driveFile.drive_file_id,
    driveFile.web_view_link
  );

  await logAudit({
    actorId,
    action: "DOCUMENT_VIEWED",
    entityType: "document",
    entityId: documentId,
  });

  return {
    documentId,
    title: document.title,
    mimeType: driveFile.mime_type,
    ...links,
  };
}
