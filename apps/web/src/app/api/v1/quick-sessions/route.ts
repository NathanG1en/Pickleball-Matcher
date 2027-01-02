import { getActionRepository, getQuickSessionService } from "@/app/actions/action-context";
import { apiOk, apiWriteRequest, getApiGroupAccess, parseJsonBody, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { can } from "@/lib/auth/group-access";
import { saveTemporaryGroupSchema } from "@/lib/validation/temporary";

/** The groups a quick session can be saved into, with the members its players can be linked to. */
export async function GET(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const repository = getActionRepository();
    const groups = await Promise.all(
      (await repository.listAccountGroups(accountId)).map(async ({ id, name }) => {
        const access = await getApiGroupAccess(request, id, { accountId });
        if (!(await can(access, "organize")).allowed) return [];
        const players = (await access.roster()).filter((player) => player.active);
        return [{ id, name, players: players.map((player) => ({ id: player.id, name: player.name })) }];
      }),
    );
    return apiOk({ groups: groups.flat() });
  });
}

/** Saves a session played on the phone into a new group, or one the caller organizes. */
export async function POST(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const body = saveTemporaryGroupSchema.parse(await parseJsonBody(request));
    const access = body.targetGroupId ? await getApiGroupAccess(request, body.targetGroupId, { accountId }) : null;
    const groupId = await getQuickSessionService().save(accountId, access, body, apiWriteRequest(request, accountId));
    return apiOk({ groupId }, 201);
  });
}
