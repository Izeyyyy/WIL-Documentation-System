import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/utils/api-error";
import type { Json } from "@/types/database.types";
import type { AuditAction, AuditLog } from "@/types/audit";

export type LogAuditInput = {
  actorId: string | null;
  action: AuditAction;
  entityType: string | null;
  entityId: string | null;
  oldValues?: Json | null;
  newValues?: Json | null;
};

export type AuditLogFilters = {
  actorId?: string;
  action?: string;
  entityType?: string;
  from?: string;
  to?: string;
};

/**
 * Writes an application event (sign-in, export, sync, report). Data changes are audited by
 * database triggers instead. Uses the service role because users have no INSERT policy on
 * audit_logs; failures are logged, never thrown, so the audited action itself is not undone.
 */
export async function logAudit(input: LogAuditInput): Promise<void> {
  try {
    const supabase = createAdminClient();
    const { error } = await supabase.from("audit_logs").insert({
      actor_id: input.actorId,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId,
      old_values: input.oldValues ?? null,
      new_values: input.newValues ?? null,
    });

    if (error) {
      console.error("Failed to write audit log:", error);
    }
  } catch (error) {
    console.error("Failed to write audit log:", error);
  }
}

const AUDIT_COLUMNS = "id,actor_id,action,entity_type,entity_id,old_values,new_values,created_at";
export const AUDIT_EXPORT_LIMIT = 10_000;

type AuditRow = AuditLog & { actor_email: string | null };

async function queryAuditLogs(filters: AuditLogFilters, fromIndex: number, toIndex: number) {
  const supabase = await createClient();
  let query = supabase
    .from("audit_logs")
    .select(AUDIT_COLUMNS, { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(fromIndex, toIndex);

  if (filters.actorId) query = query.eq("actor_id", filters.actorId);
  if (filters.action) query = query.eq("action", filters.action);
  if (filters.entityType) query = query.eq("entity_type", filters.entityType);
  if (filters.from) query = query.gte("created_at", filters.from);
  if (filters.to) query = query.lte("created_at", filters.to);

  const { data, error, count } = await query;
  if (error) {
    console.error("Audit log query failed:", error);
    throw new ApiError("Failed to retrieve audit logs.", 500);
  }

  // actor_id has no FK (append-only), so names are looked up separately. Administrators read all profiles.
  const actorIds = [...new Set(data.map((row) => row.actor_id).filter((id): id is string => Boolean(id)))];
  const emails = new Map<string, string>();
  if (actorIds.length) {
    const { data: profiles } = await supabase.from("profiles").select("id,email").in("id", actorIds);
    profiles?.forEach((p) => emails.set(p.id, p.email));
  }

  const logs: AuditRow[] = data.map((row) => ({
    ...row,
    actor_email: row.actor_id ? emails.get(row.actor_id) ?? null : null,
  }));
  return { logs, totalCount: count ?? 0 };
}

export async function getAuditLogs(page: number, pageSize: number, filters: AuditLogFilters) {
  const fromIndex = (page - 1) * pageSize;
  const { logs, totalCount } = await queryAuditLogs(filters, fromIndex, fromIndex + pageSize - 1);
  return {
    logs,
    pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) },
  };
}

/** Rows for the CSV export (newest first, capped). */
export async function exportAuditLogs(filters: AuditLogFilters) {
  return queryAuditLogs(filters, 0, AUDIT_EXPORT_LIMIT - 1);
}
