import { NextResponse, type NextRequest } from "next/server";
import { getActionRepository } from "@/app/actions/action-context";
import { GOOGLE_EMAIL_UNVERIFIED } from "@/lib/domain/player-account-service";
import { GOOGLE_RETURN_COOKIE, GOOGLE_RETURN_PATH, readGoogleReturnToken } from "@/lib/auth/google-return";
import { createPlayerSession, PLAYER_SESSION_COOKIE, playerSessionCookieOptions } from "@/lib/auth/player-session";
import {
  createPendingGoogleSignupToken,
  PENDING_GOOGLE_SIGNUP_COOKIE,
  pendingGoogleSignupCookieOptions,
} from "@/lib/auth/pending-google-signup";

export const dynamic = "force-dynamic";

function safeReturnPath(path: string | null): string {
  if (path && path.startsWith("/") && !path.startsWith("//") && !path.includes("\\")) return path;
  return "/";
}

/** A return cookie signs in once. */
const usedReturn = { name: GOOGLE_RETURN_COOKIE, path: GOOGLE_RETURN_PATH };

function backToLogin(request: NextRequest, next: string, message: string) {
  const loginUrl = new URL("/player-login", request.nextUrl.origin);
  if (next !== "/") loginUrl.searchParams.set("next", next);
  loginUrl.searchParams.set("error", message);
  return NextResponse.redirect(loginUrl);
}

/**
 * Where Google sign-in lands. `src/proxy.ts` has just swapped Neon Auth's one-time verifier for a
 * new session and put the Google identity in a signed cookie. Only that cookie is trusted here: a
 * Neon session on its own doesn't show that Google started it (#320).
 * A player whose account has verified that email is signed straight in; an account that never
 * verified it is not opened, since someone else may have made it. A first-time player
 * goes to "Finish your profile" to choose a username, gender and skill level before the account
 * is created.
 */
export async function GET(request: NextRequest) {
  const next = safeReturnPath(request.nextUrl.searchParams.get("next"));

  const user = await readGoogleReturnToken(request.cookies.get(GOOGLE_RETURN_COOKIE)?.value);
  if (!user) {
    return backToLogin(request, next, "Google sign-in didn't finish. Please try again.");
  }
  if (!user.emailVerified) {
    return backToLogin(request, next, "Google didn't confirm that email address. Please try another account.");
  }

  try {
    const repository = getActionRepository();
    const existing = await repository.getPlayerAccountByEmail(user.email);
    if (existing && !existing.emailVerified) return backToLogin(request, next, GOOGLE_EMAIL_UNVERIFIED);
    if (existing) {
      const response = NextResponse.redirect(new URL(next, request.nextUrl.origin));
      // Issued at the account's current session version (#220).
      const sessionVersion = (await repository.getPlayerSessionVersion(existing.id)) ?? 0;
      response.cookies.set(PLAYER_SESSION_COOKIE, await createPlayerSession(existing.id, sessionVersion), playerSessionCookieOptions);
      response.cookies.delete(PENDING_GOOGLE_SIGNUP_COOKIE);
      response.cookies.delete(usedReturn);
      return response;
    }

    const finishUrl = new URL("/player-signup/finish", request.nextUrl.origin);
    if (next !== "/") finishUrl.searchParams.set("next", next);
    const response = NextResponse.redirect(finishUrl);
    response.cookies.set(
      PENDING_GOOGLE_SIGNUP_COOKIE,
      await createPendingGoogleSignupToken({ email: user.email, name: user.name }),
      pendingGoogleSignupCookieOptions,
    );
    response.cookies.delete(usedReturn);
    return response;
  } catch (error) {
    console.error("Google sign-in: unable to open the player account", error);
    return backToLogin(request, next, "Couldn't sign you in with Google. Please try again.");
  }
}
