// Read only: writes are server actions in src/app/actions/push.ts (#235).
import { NextResponse } from "next/server";
import { getActivePlayerAccountId } from "@/app/actions/action-context";
import { canAccessNotificationScope } from "@/app/actions/push-access";
import { getPollRepository } from "@/lib/polls/context";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET(request: Request) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const { searchParams } = new URL(request.url);
  const groupId = searchParams.get("groupId")?.trim() || undefined;
  const pollId = searchParams.get("pollId")?.trim() || undefined;

  if (!(await canAccessNotificationScope(accountId, { groupId, pollId }))) {
    return NextResponse.json(
      { error: "You don't have access to those notification settings." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const scoped = await getPollRepository().getScopedNotificationPreferences(accountId, {
    groupId,
    pollId,
  });
  return NextResponse.json(scoped, { headers: NO_STORE_HEADERS });
}
