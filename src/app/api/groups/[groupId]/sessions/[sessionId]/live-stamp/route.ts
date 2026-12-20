import { NextResponse, type NextRequest } from "next/server";

import { getActionRepository } from "@/app/actions/action-context";
import { canViewGroupSession } from "@/app/actions/session-access";
import { buildSessionLiveStamp } from "@/lib/sessions/live-stamp";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Lightweight GET poll target for live session viewers.
 * Runs outside Next.js's sequential Server Action queue so background polling
 * never delays user-triggered mutations.
 */
export async function GET(
  _request: NextRequest,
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
    const [session, startedRounds, canView] = await Promise.all([
      repository.getSession(sessionId),
      repository.listLiveStampRounds(sessionId),
      canViewGroupSession(groupId),
    ]);

    // Visitors who may not open the session page get the same answer as a missing session.
    if (!session || session.groupId !== groupId || !canView) {
      return NextResponse.json(
        { ok: false, error: "Session not found." },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { ok: true, data: { stamp: buildSessionLiveStamp(session, startedRounds) } },
      { headers: NO_STORE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to check for session updates." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
