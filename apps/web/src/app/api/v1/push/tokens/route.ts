import { apiOk, parseJsonBody, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { getPollRepository } from "@/lib/polls/context";
import { deleteExpoPushTokenInputSchema, expoPushTokenInputSchema } from "@/lib/polls/validation";

/** Turns alerts on for one install of the mobile app (#354). Safe to repeat on every app start. */
export async function PUT(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const input = expoPushTokenInputSchema.parse(await parseJsonBody(request));
    await getPollRepository().saveExpoPushToken({
      accountId,
      ...input,
      userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
    });
    return apiOk({ registered: true });
  });
}

/** Turns alerts off for one install: the player switched them off or signed out. */
export async function DELETE(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const { token } = deleteExpoPushTokenInputSchema.parse(await parseJsonBody(request));
    const removed = await getPollRepository().deletePushSubscription(accountId, token);
    return apiOk({ removed: removed > 0 });
  });
}
