import { NextResponse } from "next/server";
import { getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository } from "@/lib/polls/context";
import { pollNotificationPreferencesSchema } from "@/lib/polls/validation";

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

export async function PUT(request: Request) {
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

  const parsed = pollNotificationPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid notification preferences." },
      { status: 400 },
    );
  }

  const scoped = await getPollRepository().upsertScopedNotificationPreferences(
    accountId,
    {
      notifyNewCourtProposals: parsed.data.notifyNewCourtProposals,
      notifyPollVotes: parsed.data.notifyPollVotes,
      notifyNewTimeProposals: parsed.data.notifyNewTimeProposals,
    },
    {
      groupId: parsed.data.groupId,
      pollId: parsed.data.pollId,
    },
  );
  return NextResponse.json(scoped);
}

export async function DELETE(request: Request) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const groupId = searchParams.get("groupId")?.trim() || undefined;
  const pollId = searchParams.get("pollId")?.trim() || undefined;
  if (!groupId && !pollId) {
    return NextResponse.json(
      { error: "Specify groupId or pollId to reset an override." },
      { status: 400 },
    );
  }

  const scoped = await getPollRepository().deleteScopedNotificationPreferences(accountId, {
    groupId,
    pollId,
  });
  return NextResponse.json(scoped);
}
