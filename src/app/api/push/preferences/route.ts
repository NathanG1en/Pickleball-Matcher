// Read only: writes are server actions in src/app/actions/push.ts (#235).
import { NextResponse } from "next/server";
import { getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository } from "@/lib/polls/context";

export async function GET(request: Request) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const groupId = searchParams.get("groupId")?.trim() || undefined;
  const pollId = searchParams.get("pollId")?.trim() || undefined;

  const scoped = await getPollRepository().getScopedNotificationPreferences(accountId, {
    groupId,
    pollId,
  });
  return NextResponse.json(scoped);
}
