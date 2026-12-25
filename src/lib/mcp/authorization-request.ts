/** What an app's sign-in request says, read from the signed query Neon Auth sends to our pages. */
export interface AuthorizationRequest {
  readonly clientId: string;
  /** Where the sign-in code goes: the part of a request an app can't fake. */
  readonly redirectHost: string;
  /** The app runs on this device, so its name proves nothing. */
  readonly onThisDevice: boolean;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function readAuthorizationRequest(query: string): AuthorizationRequest | null {
  const params = new URLSearchParams(query);
  // Two values for one name could show the player one address and use another.
  if (params.getAll("client_id").length !== 1 || params.getAll("redirect_uri").length !== 1) return null;
  const clientId = params.get("client_id")!;
  const redirectUri = params.get("redirect_uri")!;
  if (!clientId || clientId.length > 2048 || !URL.canParse(redirectUri)) return null;
  const url = new URL(redirectUri);
  return {
    clientId,
    redirectHost: url.host || url.protocol.replace(/:$/, ""),
    onThisDevice: LOOPBACK.has(url.hostname) || !["http:", "https:"].includes(url.protocol),
  };
}

/** Whether the browser may be sent here: any app address, but never one that runs as code on our page. */
export function isSafeRedirect(url: string): boolean {
  return URL.canParse(url) && !["javascript:", "data:", "vbscript:", "blob:", "file:"].includes(new URL(url).protocol);
}

const FAMILIAR_HOSTS = new Set(["claude.ai", "claude.com", "chatgpt.com", "gemini.google.com"]);

/** Exact matches only. An address that any developer can use, even one of Google's, never belongs here. */
export const isFamiliarHost = (host: string): boolean => FAMILIAR_HOSTS.has(host);
