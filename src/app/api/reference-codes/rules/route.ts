import { z } from "zod";
import { requireRole } from "@/lib/services/authorization-service";
import { createRule, getReferenceRules, parse, ruleCreateSchema } from "@/lib/services/reference-codes.service";
import { readJson } from "@/lib/utils/read-json";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

const querySchema = z.object({
  categoryCode: z.string().trim().min(1).optional(),
  purposeCode: z.string().trim().min(1).optional(),
  all: z.literal("1").optional(),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = parse(querySchema, {
      categoryCode: searchParams.get("categoryCode") ?? undefined,
      purposeCode: searchParams.get("purposeCode") ?? undefined,
      all: searchParams.get("all") ?? undefined,
    });
    await requireRole(query.all ? ["admin"] : ["admin", "staff", "viewer"]);
    const data = await getReferenceRules({ ...query, includeInactive: Boolean(query.all) });
    return successResponse(data, "Rules retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRole(["admin"]);
    const input = parse(ruleCreateSchema, await readJson(request));
    return successResponse(await createRule(input), "Rule added.", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
