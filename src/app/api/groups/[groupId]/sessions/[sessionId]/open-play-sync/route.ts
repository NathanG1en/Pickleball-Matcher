import { publicErrorMessage } from "@/lib/errors/public-error";
import { NextResponse, type NextRequest } from "next/server";

import { defaultDependencies, getActionRepository } from "@/app/actions/action-context";
import { canViewGroupSession } from "@/app/actions/session-access";
import { buildOpenPlaySyncStamp } from "@/lib/sessions/open-play-sync-stamp";
import { autoCloseOpenPlaySessionIfInactive } from "@/lib/sessions/open-play-auto-close";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * GET poll target for open-play live sync across devices.
 * Runs outside Next.js's sequential Server Action queue so polling never blocks
 * user mutations, and skips returning the full payload when the client's stamp
 * already matches current server state.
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
    const [session, players, attendance, startedRounds] = await Promise.all([
      repository.getSession(sessionId),
      repository.listPlayers(groupId, { includeInactive: false }),
      repository.listAttendance(sessionId),
      repository.listStartedRounds(sessionId),
    ]);

    // Visitors who may not open the session page get the same answer as a missing session,
    // and nothing is changed (no auto-close) on their behalf. The active roster is enough:
    // membership requires an active player.
    if (!session || session.groupId !== groupId || !(await canViewGroupSession(groupId, players))) {
      return NextResponse.json(
        { ok: false, error: "Open play session not found." },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    const autoCloseResult = await autoCloseOpenPlaySessionIfInactive(
      repository,
      session,
      defaultDependencies.now(),
      startedRounds,
    );
    const effectiveSession = autoCloseResult.session;
    const effectiveRounds = autoCloseResult.closed
      ? await repository.listStartedRounds(sessionId)
      : startedRounds;

    const stamp = buildOpenPlaySyncStamp(effectiveSession, players, attendance, effectiveRounds);
    const clientStamp = request.nextUrl.searchParams.get("stamp");
    if (clientStamp && clientStamp === stamp) {
      return NextResponse.json(
        { ok: true, unchanged: true, stamp },
        { headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        unchanged: false,
        stamp,
        data: {
          session: effectiveSession,
          players,
          attendance,
          startedRounds: effectiveRounds,
        },
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: publicErrorMessage(err, "Failed to sync open play session"),
      },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
