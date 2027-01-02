// Read only: writes are server actions in src/app/actions/push.ts (#235).
import { NextResponse } from "next/server";
import { getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository } from "@/lib/polls/context";
import { getPublicVapidKey } from "@/lib/polls/push";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET() {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const pollRepo = getPollRepository();
  const [devices, preferences] = await Promise.all([
    pollRepo.listPushSubscriptionsForAccount(accountId),
    pollRepo.getNotificationPreferences(accountId),
  ]);
  // Browsers only: a phone's Expo token stays on the server.
  const subscriptions = devices.filter((device) => device.transport === "web");
  const vapidPublicKey = getPublicVapidKey();

  return NextResponse.json(
    {
      enabled: subscriptions.length > 0,
      subscriptionCount: subscriptions.length,
      endpoints: subscriptions.map((s) => s.endpoint),
      vapidPublicKey,
      preferences,
    },
    { headers: NO_STORE_HEADERS },
  );
}
