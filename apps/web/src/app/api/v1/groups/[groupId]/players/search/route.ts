import { getRosterService } from "@/app/actions/action-context";
import { apiOk, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";

/** Accounts to add to the roster: matches for `q`, or suggestions without it. */
export async function GET(request: Request, context: { params: Promise<{ groupId: string }> }) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { access } = await requireApiGroupAction(request, groupId, "organize");
    const query = new URL(request.url).searchParams.get("q")?.replace(/^@/, "").trim() ?? "";
    const service = getRosterService();
    const players =
      query.length >= 2 ? await service.searchAccounts(access, query) : query ? [] : await service.suggestAccounts(access);
    return apiOk({
      players: players.map(({ accountId, username, name, rating, isRestricted, alreadyInGroup }) => ({
        accountId,
        username,
        name,
        rating: isRestricted ? null : rating ?? null,
        isRestricted,
        alreadyInGroup,
      })),
    });
  });
}
