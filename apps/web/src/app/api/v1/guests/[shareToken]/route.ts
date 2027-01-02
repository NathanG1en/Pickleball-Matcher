import { getActionRepository } from "@/app/actions/action-context";
import { ApiHttpError, apiOk, authenticateApiRequest, withApiV1 } from "@/app/api/v1/_lib/http";
import { loadGuestProfileView } from "@/lib/guests/guest-profile-view";

/** A shared guest profile. Holding the link is enough to see it, signed in or not. */
export async function GET(request: Request, context: { params: Promise<{ shareToken: string }> }) {
  return withApiV1(async () => {
    const { shareToken } = await context.params;
    const view = await loadGuestProfileView(getActionRepository(), shareToken, await authenticateApiRequest(request));
    if (!view) throw new ApiHttpError(404, "not_found", "Guest profile not found.");
    return apiOk(view);
  });
}
