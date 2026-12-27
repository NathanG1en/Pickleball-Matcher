import { NextResponse, type NextRequest } from "next/server";

import { isCurrentPlayerSession } from "@/app/actions/action-context";
import { PLAYER_SESSION_COOKIE, readPlayerSession } from "@/lib/auth/player-session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const playerToken = request.cookies.get(PLAYER_SESSION_COOKIE)?.value;

  const signedPlayerSession = playerToken ? await readPlayerSession(playerToken) : null;
  // A cookie from before the account's last password change (or for a deleted account) no longer counts (#220, #324).
  let playerSession = signedPlayerSession;
  if (signedPlayerSession) {
    try {
      if (!(await isCurrentPlayerSession(signedPlayerSession))) playerSession = null;
    } catch {
      // Transient DB error: do not fail open as signedIn: true, and do not delete the cookie.
      return NextResponse.json(
        { error: "Unable to verify session." },
        {
          status: 503,
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
          },
        },
      );
    }
  }

  const response = NextResponse.json(
    {
      signedIn: Boolean(playerSession),
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    },
  );

  // Clear expired or invalid cookies so the client is cleanly signed out.
  if (playerToken && !playerSession) {
    response.cookies.delete(PLAYER_SESSION_COOKIE);
  }

  return response;
}
