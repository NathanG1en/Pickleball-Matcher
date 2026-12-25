import { NextRequest, NextResponse } from "next/server";
import { getNeonAuth } from "@/lib/auth/neon-server";

/**
 * Proxies the browser's Neon Auth calls, but only the ones Google sign-in needs.
 *
 * Players sign in with the app's own username and password, so Neon Auth's email sign-in and
 * sign-up stay unreachable through this domain. That alone protects nothing: Neon Auth's own address
 * is public, so /auth/google/complete doesn't trust a Neon session either (#320). Email codes are
 * sent from the server straight to Neon Auth, not through this proxy.
 */
const ALLOWED = new Set(["POST sign-in/social", "GET get-session", "POST sign-out"]);

type Handlers = ReturnType<ReturnType<typeof getNeonAuth>["handler"]>;
type Handler = Handlers["GET"];
type Method = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

// Built on the first allowed request, so a missing Neon Auth setting fails that request with a
// clear error instead of breaking the build.
let handlers: Handlers | null = null;

/**
 * `@neon/auth`'s client bundles Better Auth's `oauthProviderClient`, which automatically attaches
 * `oauth_query` from `window.location.search` on `/connect/sign-in` and `/connect/approve`.
 * Forwarding it makes Neon Auth's OAuth server hijack the Google callback back to `/connect/sign-in`
 * with `neon_auth_session_verifier`, bypassing `/auth/google/complete` (and `src/proxy.ts`).
 * Stripping `oauth_query` keeps Google sign-in returning to `/auth/google/complete` (#318).
 */
async function stripOAuthQuery(request: NextRequest): Promise<NextRequest> {
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) return request;
  const body = await request.text();
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && "oauth_query" in parsed) {
      const rest = { ...(parsed as Record<string, unknown>) };
      delete rest.oauth_query;
      const headers = new Headers(request.headers);
      headers.delete("content-length");
      return new NextRequest(request.url, { method: request.method, headers, body: JSON.stringify(rest) });
    }
  } catch {
    // Forward unparseable JSON as-is so upstream returns its normal 400.
  }
  return new NextRequest(request.url, { method: request.method, headers: request.headers, body });
}

function allowOnly(method: Method): Handler {
  return (async (request: NextRequest, context: Parameters<Handler>[1]) => {
    const path = request.nextUrl.pathname.replace(/^\/api\/auth\/?/, "");
    if (!ALLOWED.has(`${method} ${path}`)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const outgoing = method === "POST" && path === "sign-in/social"
      ? await stripOAuthQuery(request)
      : request;
    handlers ??= getNeonAuth().handler();
    return handlers[method](outgoing, context);
  }) as Handler;
}

export const GET = allowOnly("GET");
export const POST = allowOnly("POST");
export const PUT = allowOnly("PUT");
export const DELETE = allowOnly("DELETE");
export const PATCH = allowOnly("PATCH");
