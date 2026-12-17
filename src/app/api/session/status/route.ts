import { NextResponse, type NextRequest } from "next/server";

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

  const playerSession = playerToken ? await readPlayerSession(playerToken) : null;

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
