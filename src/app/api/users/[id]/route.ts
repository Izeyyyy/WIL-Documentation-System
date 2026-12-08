
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";
import { requireRole } from "@/lib/services/authorization-service";
import { getUserById, updateUser, type UpdateUserData } from "@/lib/repositories/user-repository";
import { isUuid } from "@/lib/utils/is-uuid";
import { ApiError } from "@/lib/utils/api-error";
import type { UserRole } from "@/types/database-enums";

const VALID_ROLES: UserRole[] = ["admin", "staff", "viewer"];

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await requireRole(["admin"]);
    const { id } = await params;

    if (!isUuid(id)) {
      throw new ApiError("Invalid user ID.", 400);
    }

    if (currentUser.id === id) {
      throw new ApiError(
        "You cannot change your own account. Ask another Administrator.",
        403
      );
    }

    const body = await request.json().catch(() => null);

    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new ApiError("Request body must be a JSON object.", 400);
    }

    const updates: UpdateUserData = {};

    if ("full_name" in body) {
      if (body.full_name !== null && (typeof body.full_name !== "string" || body.full_name.length > 200)) {
        throw new ApiError("Invalid name.", 400);
      }
      updates.full_name = body.full_name?.trim() || null;
    }

    if ("role" in body) {
      if (!VALID_ROLES.includes(body.role)) {
        throw new ApiError("Invalid user role.", 400);
      }

      updates.role = body.role;
    }

    if ("is_active" in body) {
      if (typeof body.is_active !== "boolean") {
        throw new ApiError("Invalid account status.", 400);
      }

      updates.is_active = body.is_active;
    }

    if (Object.keys(updates).length === 0) {
      throw new ApiError("No valid updates provided.", 400);
    }

    // Old/new values are audited by the profiles trigger; the last-admin rule is a DB trigger too.
    const existingUser = await getUserById(id);
    const updatedUser = existingUser && (await updateUser(id, updates));

    if (!existingUser || !updatedUser) {
      throw new ApiError("User not found.", 404);
    }

    return successResponse(
      updatedUser,
      "User updated successfully."
    );
  } catch (error) {
    return handleApiError(error);
  }
}
