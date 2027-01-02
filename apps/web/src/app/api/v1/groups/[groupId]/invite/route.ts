import { getActionRepository, getPlayerAccountService } from "@/app/actions/action-context";
import { ApiHttpError, apiOk, getApiGroupAccess, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";

type Context = { params: Promise<{ groupId: string }> };

/** What an invite link shows before joining. The link is the invitation, so it also works signed out. */
export async function GET(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const access = await getApiGroupAccess(request, groupId);
    const group = await access.group();
    if (!group) throw new ApiHttpError(404, "not_found", "Group not found.");
    const [account, isOrganizer, accountPlayer, roster] = await Promise.all([
      access.accountId ? getActionRepository().getPlayerAccount(access.accountId) : null,
      access.isOrganizer(),
      access.accountPlayer(),
      access.roster(),
    ]);
    return apiOk({
      group: {
        id: group.id,
        name: group.name,
        isPublic: group.isPublic === true,
        playerCount: roster.filter((p) => p.active).length,
      },
      account: account ? { name: account.name, username: account.username } : null,
      role: isOrganizer ? "organizer" : accountPlayer ? "member" : null,
    });
  });
}

/** Joins through the link, which also lets a player into a private group. */
export async function POST(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    await getPlayerAccountService().joinGroupViaInvite(await requireApiPlayer(request), groupId);
    return apiOk({ joined: true as const, groupId });
  });
}
