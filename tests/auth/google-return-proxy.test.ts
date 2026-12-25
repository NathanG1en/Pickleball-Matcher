import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GOOGLE_RETURN_COOKIE, readGoogleReturnToken } from "@/lib/auth/google-return";

const SESSION = "__Secure-neon-auth.session_token";
const CHALLENGE = "__Secure-neon-auth.session_challenge";

/** Like Neon's library: a good verifier makes a new session, and any other keeps the one sent. */
const exchange = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/neon-server", () => ({
  isNeonAuthServerConfigured: () => true,
  getNeonAuth: () => ({ middleware: () => exchange }),
}));

const { default: proxy } = await import("@/proxy");

describe("the Google return proxy (#320)", () => {
  const visit = (query: string, cookie: string) =>
    proxy(new NextRequest(`http://localhost:3000/auth/google/complete?next=%2Fplayers${query}`, { headers: { cookie } }));
  const identity = (response: NextResponse) => readGoogleReturnToken(
    response.headers.getSetCookie().find((c) => c.startsWith(`${GOOGLE_RETURN_COOKIE}=`))?.split(";")[0]!.split("=")[1]);
  const neon = vi.fn();

  beforeEach(() => {
    vi.stubEnv("PLAYER_SESSION_SECRET", "player-session-secret-for-auth-tests-32-bytes");
    vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "made-up-neon-cookie-secret-for-tests-32-bytes");
    vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test/neondb/auth/");
    vi.stubGlobal("fetch", neon);
    neon.mockResolvedValue(Response.json({ user: { email: "Player@example.test", name: "Player", emailVerified: true } }));
    exchange.mockImplementation((request: NextRequest) => {
      const good = request.nextUrl.searchParams.get("neon_auth_session_verifier") === "good";
      const session = good ? "from-google" : request.cookies.get(SESSION)?.value;
      const response = NextResponse.redirect("http://localhost:3000/auth/google/complete?next=%2Fplayers");
      if (session) response.headers.append("Set-Cookie", `${SESSION}=${session}; Path=/; Secure; HttpOnly`);
      return response;
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it("hands over the player Google just signed in, whatever session was there before", async () => {
    const response = await visit("&neon_auth_session_verifier=good", `other=1; ${SESSION}=older; ${CHALLENGE}=c`);
    expect(await identity(response)).toEqual({ email: "player@example.test", name: "Player", emailVerified: true });
    expect(neon).toHaveBeenCalledWith("https://auth.example.test/neondb/auth/get-session?disableCookieCache=true",
      expect.objectContaining({ headers: { cookie: `${SESSION}=from-google` } }));
    expect(exchange.mock.calls[0]![0].headers.get("cookie")).toBe(`other=1; ${CHALLENGE}=c`);
    expect(response.headers.getSetCookie().join()).toContain(`${SESSION}=from-google`);
  });

  it("hands over nothing for a session that came another way", async () => {
    const cookies = `${SESSION}=from-password; ${SESSION}=again; __Secure-neon-auth.local.session_data=x; ${CHALLENGE}=made-up`;
    expect(await identity(await visit("&neon_auth_session_verifier=made-up", cookies))).toBeNull();
    expect(await identity(await visit("", cookies))).toBeNull();
    expect(neon).not.toHaveBeenCalled();
  });

  it("hands over nothing when Neon Auth can't say who signed in", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    neon.mockResolvedValueOnce(new Response("", { status: 500 })).mockRejectedValueOnce(new Error("offline"));
    for (let i = 0; i < 2; i++) {
      expect(await identity(await visit("&neon_auth_session_verifier=good", `${CHALLENGE}=c`))).toBeNull();
    }
    expect(logged).toHaveBeenCalledTimes(1);
  });
});
