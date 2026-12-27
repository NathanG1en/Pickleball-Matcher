import { NextResponse, type NextRequest } from "next/server";

import { getActionRepository } from "@/app/actions/action-context";
import { can, getGroupAccess } from "@/app/actions/group-access";
import { buildSessionLiveStamp, liveStampDigest } from "@/lib/sessions/live-stamp";
import type { LiveSessionSnapshot } from "@/lib/sessions/live-session-snapshot";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Lightweight GET poll target for live session viewers.
 * Runs outside Next.js's sequential Server Action queue so background polling
 * never delays user-triggered mutations.
 *
 * With `?stamp=` (the digest of the stamp on screen), a changed session also returns its snapshot: the
 * session, roster, attendance and started rounds the page would load (#233). The screen
 * applies it in place instead of refreshing the page. Without it, only the stamp is returned.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  const { groupId, sessionId } = await params;
  if (!groupId || !sessionId) {
    return NextResponse.json(
      { ok: false, error: "Invalid parameters" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const repository = getActionRepository();
    const access = await getGroupAccess(groupId);
    const [session, startedRounds, viewDecision] = await Promise.all([
      repository.getSession(sessionId),
      repository.listLiveStampRounds(sessionId),
      can(access, "view_session"),
    ]);

    // Visitors who may not open the session page get the same answer as a missing session.
    if (!session || session.groupId !== groupId || !viewDecision.allowed) {
      return NextResponse.json(
        { ok: false, error: "Session not found." },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    const stamp = buildSessionLiveStamp(session, startedRounds);
    const clientStamp = request.nextUrl.searchParams.get("stamp");
    if (!clientStamp || clientStamp === liveStampDigest(stamp)) {
      return NextResponse.json({ ok: true, data: { stamp } }, { headers: NO_STORE_HEADERS });
    }

    // Something changed: reuse the cached roster from GroupAccess instead of re-fetching it (#331).
    const [players, attendance, fullRounds] = await Promise.all([
      access.roster(),
      repository.listAttendance(sessionId),
      repository.listStartedRounds(sessionId),
    ]);
    const snapshot: LiveSessionSnapshot = { session, players, attendance, startedRounds: fullRounds };
    return NextResponse.json(
      { ok: true, data: { stamp: buildSessionLiveStamp(session, fullRounds), snapshot } },
      { headers: NO_STORE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to check for session updates." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
