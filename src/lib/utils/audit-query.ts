import { z } from "zod";
import { ApiError } from "./api-error";
import { toTimestampRange } from "./date-range";

const dateSchema = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);

const querySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(100).default(25),
    actorId: z.uuid().optional(),
    action: z.string().trim().min(1).max(100).optional(),
    entityType: z.string().trim().min(1).max(100).optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
  })
  .refine(({ from, to }) => !from || !to || new Date(from) <= new Date(to), {
    message: "The start date must be on or before the end date.",
  });

/** Parses the audit-log filters shared by the list and the CSV export. */
export function parseAuditQuery(url: string) {
  const params = Object.fromEntries([...new URL(url).searchParams].filter(([, v]) => v !== ""));
  const parsed = querySchema.safeParse(params);
  if (!parsed.success) throw new ApiError(parsed.error.issues.map((i) => i.message).join(" ") || "Invalid filters.", 400);
  const { page, pageSize, from, to, ...filters } = parsed.data;
  return { page, pageSize, filters: { ...filters, ...toTimestampRange(from, to) }, raw: { ...filters, from, to } };
}
