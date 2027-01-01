import { z } from "zod";

import { getActionRepository, nextRecordId } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiPlayer,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const createGroupSchema = z.object({
  name: z.string().trim().min(1, "Group name is required.").max(80, "Group name must be 80 characters or fewer."),
  isPublic: z.boolean().default(false),
});

export async function GET(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const repository = getActionRepository();
    const groups = await repository.listAccountGroups(accountId);

    const summaries = await Promise.all(
      groups.map(async (group) => {
        const [fullGroup, sessions] = await Promise.all([
          repository.getGroup(group.id),
          repository.listSessions(group.id),
        ]);
        const activeSession = sessions.find((s) => s.status === "active") ?? null;
        return {
          id: group.id,
          name: group.name,
          isPublic: fullGroup?.isPublic ?? false,
          isHost: Boolean(group.isHost),
          playerCount: group.playerCount,
          activeSession: activeSession
            ? {
                id: activeSession.id,
                name: activeSession.name ?? null,
                type: activeSession.type ?? "structured",
                currentRoundNumber: activeSession.currentRoundNumber,
                startedAt: activeSession.startedAt.toISOString(),
              }
            : null,
          createdAt: (fullGroup?.createdAt ?? new Date()).toISOString(),
        };
      }),
    );

    return apiOk({ groups: summaries });
  });
}

export async function POST(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const body = createGroupSchema.parse(await parseJsonBody(request));
    const repository = getActionRepository();
    const account = await repository.getPlayerAccount(accountId);
    if (!account) throw new ApiHttpError(401, "unauthorized", "Sign in required.");

    const groupId = nextRecordId("grp");
    const hostPlayerId = nextRecordId("plr");
    const now = new Date();

    await repository.transaction(async (tx) => {
      await tx.insertGroup({
        id: groupId,
        name: body.name,
        isPublic: body.isPublic,
        ownerAccountId: accountId,
        createdAt: now,
      });
      await tx.createPlayer({
        id: hostPlayerId,
        groupId,
        accountId: account.id,
        name: account.name,
        gender: account.gender,
        active: true,
      });
    });

    return apiOk(
      {
        group: {
          id: groupId,
          name: body.name,
          isPublic: body.isPublic,
          isHost: true,
          playerCount: 1,
          activeSession: null,
          createdAt: now.toISOString(),
        },
      },
      201,
    );
  });
}
