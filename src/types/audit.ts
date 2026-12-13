import type { Database } from "@/types/database.types";

// Application events written by the server. Row changes are written by database triggers
// with action INSERT / UPDATE / DELETE and entity_type = table name.
export type AuditAction =
  | "SIGN_IN"
  | "SIGN_IN_FAILED"
  | "SIGN_OUT"
  | "AUDIT_LOG_EXPORTED"
  | "DOCUMENTS_EXPORTED"
  | "DOCUMENT_VIEWED"
  | "USER_CREATED"
  | "DRIVE_CONNECTED"
  | "DRIVE_CONNECTION_FAILED"
  | "SYNC_RUN"
  | "APP_PROPERTIES_WRITE_FAILED"
  | "REPORT_GENERATED"
  | "REPORT_FAILED";

export type AuditLog = Database["public"]["Tables"]["audit_logs"]["Row"];
