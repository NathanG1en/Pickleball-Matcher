import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/auth/google/complete/route";
import { createGoogleReturnToken, GOOGLE_RETURN_COOKIE, type GoogleIdentity } from "@/lib/auth/google-return";
import { createPendingGoogleSignupToken } from "@/lib/auth/pending-google-signup";
import { GOOGLE_EMAIL_UNVERIFIED } from "@/lib/domain/player-account-service";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

describe("GET /auth/google/complete", () => {
  let repository: InMemoryRepositories;
  const visit = (cookie: string) =>
    GET(new NextRequest("http://localhost:3000/auth/google/complete?next=%2Fplayers", { headers: { cookie } }));
  const open = async (over: Partial<GoogleIdentity> = {}) => visit(`${GOOGLE_RETURN_COOKIE}=${await createGoogleReturnToken({
    email: "player@example.test", name: "Player", emailVerified: true, ...over,
  })}`);
  const register = (emailVerified: boolean) =>
    repository.createPlayerAccount({
      id: "usr_1", username: "player", name: "Player", skillLevel: "intermediate", initialRating: 1000,
      email: "player@example.test", emailVerified, createdAt: new Date(),
    });

  beforeEach(() => {
    vi.stubEnv("PLAYER_SESSION_SECRET", "player-session-secret-for-auth-tests-32-bytes");
    vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "made-up-neon-cookie-secret-for-tests-32-bytes");
    repository = new InMemoryRepositories();
    setTestDependencies({ repository });
  });
  afterEach(() => {
    setTestDependencies(null);
    vi.unstubAllEnvs();
  });

  it("signs into the account that verified the email", async () => {
    await register(true);
    const response = await open();
    expect(new URL(response.headers.get("location")!).pathname).toBe("/players");
    expect(response.cookies.get("player_session")?.value).toBeTruthy();
  });

  it("does not open an account that never verified the email", async () => {
    await register(false);
    const response = await open();
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/player-login");
    expect(location.searchParams.get("error")).toBe(GOOGLE_EMAIL_UNVERIFIED);
    expect(response.cookies.get("player_session")).toBeUndefined();
  });

  it("does not trust a Neon session that didn't just come from Google", async () => {
    await register(true);
    const signup = await createPendingGoogleSignupToken({ email: "player@example.test", name: null });
    for (const cookie of ["__Secure-neon-auth.session_token=made-up", `${GOOGLE_RETURN_COOKIE}=made-up`, `${GOOGLE_RETURN_COOKIE}=${signup}`]) {
      const response = await visit(cookie);
      expect(new URL(response.headers.get("location")!).pathname).toBe("/player-login");
      expect(response.cookies.get("player_session")).toBeUndefined();
    }
  });

  it("does not accept an email Google hasn't verified", async () => {
    await register(true);
    const response = await open({ emailVerified: false });
    expect(new URL(response.headers.get("location")!).pathname).toBe("/player-login");
    expect(response.cookies.get("player_session")).toBeUndefined();
  });

  it("uses the return cookie once, for a returning or a first-time player", async () => {
    const firstTime = await open();
    expect(new URL(firstTime.headers.get("location")!).pathname).toBe("/player-signup/finish");
    await register(true);
    for (const response of [firstTime, await open()]) {
      expect(response.cookies.get(GOOGLE_RETURN_COOKIE)).toMatchObject({ value: "", path: "/auth/google/complete" });
    }
  });
});
