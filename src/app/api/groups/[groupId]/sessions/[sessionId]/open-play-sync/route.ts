import { publicErrorMessage } from "@/lib/errors/public-error";
import { NextResponse, type NextRequest } from "next/server";

import { defaultDependencies, getActionRepository } from "@/app/actions/action-context";
import { canViewGroupSession } from "@/app/actions/session-access";
import { buildOpenPlaySyncStamp } from "@/lib/sessions/open-play-sync-stamp";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";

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
    // Most polls find nothing new, so check with the lean read first (#234) and load
    // the full round history only when the stamp differs from the client's.
    const [session, players, attendance, syncRounds] = await Promise.all([
      repository.getSession(sessionId),
      repository.listPlayers(groupId, { includeInactive: false }),
      repository.listAttendance(sessionId),
      repository.listOpenPlaySyncRounds(sessionId),
    ]);

    // Visitors who may not open the session page get the same answer as a missing session,
    // and nothing is changed on their behalf. The active roster is enough:
    // membership requires an active player.
    if (!session || session.groupId !== groupId || !(await canViewGroupSession(groupId, players))) {
      return NextResponse.json(
        { ok: false, error: "Open play session not found." },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    // Polling never writes (#231): a session past the inactivity window is shown closed.
    const now = defaultDependencies.now();
    const leanView = viewOpenPlaySession(session, syncRounds, now);
    const clientStamp = request.nextUrl.searchParams.get("stamp");
    if (clientStamp && clientStamp === buildOpenPlaySyncStamp(leanView.session, players, attendance, leanView.startedRounds)) {
      return NextResponse.json(
        { ok: true, unchanged: true, stamp: clientStamp },
        { headers: NO_STORE_HEADERS },
      );
    }

    // Something changed: send the full state, with a stamp computed from exactly what is sent.
    const { session: effectiveSession, startedRounds: effectiveRounds } =
      viewOpenPlaySession(session, await repository.listStartedRounds(sessionId), now);
    const stamp = buildOpenPlaySyncStamp(effectiveSession, players, attendance, effectiveRounds);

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
