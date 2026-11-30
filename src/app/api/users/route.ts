import { z } from "zod";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";
import { requireRole } from "@/lib/services/authorization-service";
import { getUsers } from "@/lib/repositories/user-repository";
import { createUser } from "@/lib/services/user.service";
import { ApiError } from "@/lib/utils/api-error";

const pageSchema = z.coerce.number().int().positive().default(1);

const createSchema = z.strictObject({
  email: z.email("Enter a valid email address.").max(254),
  fullName: z.string().trim().max(200).optional(),
  role: z.enum(["admin", "staff", "viewer"], "Choose a role."),
});

export async function GET(request: Request) {
  try {
    await requireRole(["admin"]);
    const page = pageSchema.safeParse(new URL(request.url).searchParams.get("page") ?? undefined);
    if (!page.success) throw new ApiError("Invalid page number.", 400);

    return successResponse(await getUsers(page.data, 25), "Users retrieved successfully.");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRole(["admin"]);
    const body = await request.json().catch(() => {
      throw new ApiError("Request body must be valid JSON.", 400);
    });
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(parsed.error.issues.map((i) => i.message).join(" "), 400);

    return successResponse(await createUser(parsed.data), "User added.", 201);
  } catch (error) {
    return handleApiError(error);
  }
}
