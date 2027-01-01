import { NextResponse, type NextRequest } from "next/server";
import {
  createGoogleReturnToken,
  GOOGLE_RETURN_COOKIE,
  googleReturnCookieOptions,
  hasVerifier,
  readNewSession,
  withoutNeonSession,
} from "@/lib/auth/google-return";
import { getNeonAuth, isNeonAuthServerConfigured } from "@/lib/auth/neon-server";

/**
 * Finishes Google sign-in. Neon Auth sends the browser back with a one-time verifier, and only its
 * middleware can swap that for a Neon session cookie. It runs on the Google return page alone, so
 * it never guards or slows any other route; player sign-in still uses the app's own session.
 * The return page trusts only the signed cookie set here (#320). Without one (no Neon Auth
 * settings, no verifier, or a verifier Neon refuses) it reports the sign-in didn't finish.
 */
let middleware: ((request: NextRequest) => Promise<NextResponse> | NextResponse) | null = null;

export default async function proxy(request: NextRequest) {
  if (!isNeonAuthServerConfigured() || !hasVerifier(request)) return NextResponse.next();
  middleware ??= getNeonAuth().middleware({
    loginUrl: "/player-login",
    publicRoutes: ["/auth/google/complete"],
  }) as unknown as (request: NextRequest) => Promise<NextResponse> | NextResponse;
  const response = await middleware(withoutNeonSession(request));
  try {
    const identity = await readNewSession(response, process.env.NEON_AUTH_BASE_URL!);
    if (identity) {
      // Appended by hand: response.cookies.set would drop the cookies Neon Auth appended.
      const own = NextResponse.next();
      own.cookies.set(GOOGLE_RETURN_COOKIE, await createGoogleReturnToken(identity), googleReturnCookieOptions);
      for (const cookie of own.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
    }
  } catch (error) {
    console.error("Google sign-in: unable to read the new Neon Auth session", error);
  }
  return response;
}

export const config = {
  matcher: ["/auth/google/complete"],
};
