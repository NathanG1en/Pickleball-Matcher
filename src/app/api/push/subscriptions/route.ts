// Read only: writes are server actions in src/app/actions/push.ts (#235).
import { NextResponse } from "next/server";
import { getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository } from "@/lib/polls/context";
import { getPublicVapidKey } from "@/lib/polls/push";

export async function GET() {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const pollRepo = getPollRepository();
  const [subscriptions, preferences] = await Promise.all([
    pollRepo.listPushSubscriptionsForAccount(accountId),
    pollRepo.getNotificationPreferences(accountId),
  ]);
  const vapidPublicKey = getPublicVapidKey();

  return NextResponse.json({
    enabled: subscriptions.length > 0,
    subscriptionCount: subscriptions.length,
    endpoints: subscriptions.map((s) => s.endpoint),
    vapidPublicKey,
    preferences,
  });
}
