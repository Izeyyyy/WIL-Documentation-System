import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/services/audit.service";
import { LAST_SEEN_COOKIE } from "@/lib/session-activity";
import { successResponse } from "@/lib/utils/api-response";
import { handleApiError } from "@/lib/utils/handle-api-error";

// POST only, so another site cannot sign users out with a plain link or image.
export async function POST() {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    await supabase.auth.signOut({ scope: "local" });
    (await cookies()).delete(LAST_SEEN_COOKIE);

    if (data?.claims?.sub) {
      await logAudit({ actorId: data.claims.sub, action: "SIGN_OUT", entityType: "auth", entityId: null });
    }
    return successResponse(null, "Signed out.");
  } catch (error) {
    return handleApiError(error);
  }
}
