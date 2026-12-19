import { NextResponse } from "next/server";
import { getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository } from "@/lib/polls/context";
import { getPublicVapidKey } from "@/lib/polls/push";
import {
  deletePushSubscriptionInputSchema,
  pushSubscriptionInputSchema,
} from "@/lib/polls/validation";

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

export async function POST(request: Request) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = pushSubscriptionInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid push subscription." },
      { status: 400 },
    );
  }

  const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;
  const saved = await getPollRepository().upsertPushSubscription({
    accountId,
    endpoint: parsed.data.endpoint,
    p256dh: parsed.data.keys.p256dh,
    auth: parsed.data.keys.auth,
    userAgent,
    deviceLabel: parsed.data.deviceLabel ?? null,
  });

  return NextResponse.json(
    {
      enabled: true,
      subscriptionId: saved.id,
      endpoint: saved.endpoint,
    },
    { status: 201 },
  );
}

export async function DELETE(request: Request) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let endpoint: string | undefined;
  try {
    const text = await request.text();
    if (text.trim().length > 0) {
      const parsed = deletePushSubscriptionInputSchema.safeParse(JSON.parse(text));
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid request." },
          { status: 400 },
        );
      }
      endpoint = parsed.data.endpoint;
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const deletedCount = await getPollRepository().deletePushSubscription(accountId, endpoint);
  return NextResponse.json({
    enabled: false,
    deletedCount,
  });
}
