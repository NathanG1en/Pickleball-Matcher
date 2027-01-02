import { getRosterService } from "@/app/actions/action-context";
import { apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { claimGuestProfileSchema } from "@/lib/validation/group";

/** Merges a guest profile's games and groups into the signed-in account. */
export async function POST(request: Request, context: { params: Promise<{ shareToken: string }> }) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const { shareToken } = claimGuestProfileSchema.parse(await context.params);
    const { username, mergedGroupIds } = await getRosterService().claimGuestProfile(accountId, shareToken);
    return apiOk({ username, mergedGroupCount: mergedGroupIds.length });
  });
}
