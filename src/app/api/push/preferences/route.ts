import { NextResponse } from "next/server";
import { getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository } from "@/lib/polls/context";
import { pollNotificationPreferencesSchema } from "@/lib/polls/validation";

export async function GET() {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const preferences = await getPollRepository().getNotificationPreferences(accountId);
  return NextResponse.json({ preferences });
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

  const preferences = await getPollRepository().upsertNotificationPreferences(
    accountId,
    parsed.data,
  );
  return NextResponse.json({ preferences });
}
