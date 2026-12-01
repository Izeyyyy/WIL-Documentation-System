import { requireActiveProfile } from "@/lib/services/authorization-service";
import { getDashboard } from "@/lib/services/dashboard.service";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

export async function GET() {
  try {
    const { profile } = await requireActiveProfile(["admin", "staff", "viewer"]);
    return successResponse(await getDashboard(profile.role), "Dashboard retrieved.");
  } catch (error) {
    return handleApiError(error);
  }
}
