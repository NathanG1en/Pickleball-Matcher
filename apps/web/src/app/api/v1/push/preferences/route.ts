import { canAccessNotificationScope } from "@/app/actions/push-access";
import { ApiHttpError, apiOk, parseJsonBody, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { getPollRepository } from "@/lib/polls/context";
import { pollNotificationPreferencesSchema } from "@/lib/polls/validation";

// The mobile app's copy of /api/push/preferences and the preference actions in
// src/app/actions/push.ts: the same stored settings, for an account, a group or one poll (#354).

interface Scope {
  readonly groupId?: string;
  readonly pollId?: string;
}

function readScope(request: Request): Scope {
  const { searchParams } = new URL(request.url);
  return {
    groupId: searchParams.get("groupId")?.trim() || undefined,
    pollId: searchParams.get("pollId")?.trim() || undefined,
  };
}

async function requireScope(accountId: string, scope: Scope): Promise<void> {
  if (!(await canAccessNotificationScope(accountId, scope))) {
    throw new ApiHttpError(403, "not_allowed", "You don't have access to those notification settings.");
  }
}

export async function GET(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const scope = readScope(request);
    await requireScope(accountId, scope);
    return apiOk(await getPollRepository().getScopedNotificationPreferences(accountId, scope));
  });
}

export async function PUT(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const { groupId, pollId, ...preferences } = pollNotificationPreferencesSchema.parse(await parseJsonBody(request));
    await requireScope(accountId, { groupId, pollId });
    return apiOk(
      await getPollRepository().upsertScopedNotificationPreferences(accountId, preferences, { groupId, pollId }),
    );
  });
}

/** Drops a group's or poll's own settings, so it follows the wider ones again. */
export async function DELETE(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const scope = readScope(request);
    if (!scope.groupId && !scope.pollId) {
      throw new ApiHttpError(422, "invalid", "Specify groupId or pollId to reset an override.");
    }
    await requireScope(accountId, scope);
    return apiOk(await getPollRepository().deleteScopedNotificationPreferences(accountId, scope));
  });
}
