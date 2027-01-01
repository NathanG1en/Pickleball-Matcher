import "server-only";

/**
 * Neon Auth as the sign-in server for connected apps (#318). These calls carry the visitor's
 * Neon session cookie. That session alone never identifies a player: getConnectingPlayer also
 * needs the app's own sign-in for the same email. They run on the server, so the browser proxy
 * in api/auth/[...path] doesn't need to allow them.
 */
export interface GoogleSignIn {
  readonly userId: string;
  readonly sessionId: string;
  readonly email: string;
}

type NeonAnswer<T> = { data: T | null; error: { message?: string } | null };

/** Loaded when used: Settings reaches this file through its actions but never signs anyone in. */
const neonAuth = async () => (await import("@/lib/auth/neon-server")).getNeonAuth();

/** Only the calls used here; the library types more than this. */
interface NeonOAuthCalls {
  continue(input: { selected: true; oauth_query: string }): Promise<NeonAnswer<{ url?: string }>>;
  consent(input: { accept: boolean; oauth_query: string }): Promise<NeonAnswer<{ url?: string }>>;
  publicClient(input: { query: { client_id: string } }): Promise<NeonAnswer<{ client_name?: string }>>;
  getConsents(): Promise<NeonAnswer<unknown>>;
  deleteConsent(input: { id: string }): Promise<NeonAnswer<unknown>>;
}

const calls = async () => (await neonAuth() as unknown as { oauth2: NeonOAuthCalls }).oauth2;

/** The current Google sign-in with a verified email, read fresh rather than from the cached cookie. */
export async function getGoogleSignIn(): Promise<GoogleSignIn | null> {
  const { data } = await (await neonAuth()).getSession({ query: { disableCookieCache: "true" } });
  const user = data?.user;
  const sessionId = data?.session?.id;
  if (!user?.id || !sessionId || !user.email || user.emailVerified !== true) return null;
  return { userId: user.id, sessionId, email: user.email.trim().toLowerCase() };
}

/** Moves a signed-in player from the sign-in page to the next step. Null when the request expired. */
export async function continueAuthorization(oauthQuery: string): Promise<string | null> {
  const { data, error } = await (await calls()).continue({ selected: true, oauth_query: oauthQuery });
  return error ? null : data?.url ?? null;
}

/** Answers the app's request. Null when the request expired or was changed. */
export async function answerAuthorization(oauthQuery: string, accept: boolean): Promise<string | null> {
  const { data, error } = await (await calls()).consent({ accept, oauth_query: oauthQuery });
  return error ? null : data?.url ?? null;
}

/** The name an app gave itself, or null when Neon Auth doesn't know the app. */
export async function getClientName(clientId: string): Promise<string | null> {
  const { data, error } = await (await calls()).publicClient({ query: { client_id: clientId } });
  if (error || !data) return null;
  return data.client_name ?? "";
}

/**
 * Neon Auth remembers an approval and would skip our approval page next time, leaving the app
 * with tokens we refuse. Forgetting it makes every new connection ask again.
 */
export async function forgetApproval(clientId: string): Promise<void> {
  const { data, error } = await (await calls()).getConsents();
  if (error) throw new Error("Couldn't read Neon Auth approvals");
  const list = Array.isArray(data) ? data : [];
  for (const consent of list as { id?: string; clientId?: string; client_id?: string }[]) {
    if (!consent.id || (consent.clientId ?? consent.client_id) !== clientId) continue;
    const removed = await (await calls()).deleteConsent({ id: consent.id });
    if (removed.error) throw new Error("Couldn't clear a Neon Auth approval");
  }
}
