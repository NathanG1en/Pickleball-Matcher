import { NextResponse, type NextRequest } from "next/server";

import { isCurrentPlayerSession } from "@/app/actions/action-context";
import { PLAYER_SESSION_COOKIE, readPlayerSession } from "@/lib/auth/player-session";
import {
  getOrganizerSessionSecret,
  ORGANIZER_SESSION_COOKIE,
  readOrganizerSession,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const playerToken = request.cookies.get(PLAYER_SESSION_COOKIE)?.value;
  const organizerToken = request.cookies.get(ORGANIZER_SESSION_COOKIE)?.value;

  const signedPlayerSession = playerToken ? await readPlayerSession(playerToken) : null;
  // A cookie from before the account's last password change no longer counts (#220).
  let playerSession = signedPlayerSession;
  if (signedPlayerSession) {
    try {
      if (!(await isCurrentPlayerSession(signedPlayerSession))) playerSession = null;
    } catch {
      // If the version can't be checked, keep the previous behaviour rather than signing out.
    }
  }

  let organizerSession = null;
  if (organizerToken) {
    try {
      organizerSession = await readOrganizerSession(organizerToken, {
        secret: getOrganizerSessionSecret(),
      });
    } catch {
      organizerSession = null;
    }
  }

  const response = NextResponse.json(
    {
      signedIn: Boolean(playerSession),
      hasOrganizerSession: Boolean(organizerSession),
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
  if (organizerToken && !organizerSession) {
    response.cookies.delete(ORGANIZER_SESSION_COOKIE);
  }

  return response;
}
