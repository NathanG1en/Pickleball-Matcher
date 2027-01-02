import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { POST as signupPost } from "@/app/api/v1/auth/signup/route";
import { POST as loginPost } from "@/app/api/v1/auth/login/route";
import { GET as meGet } from "@/app/api/v1/auth/me/route";
import { POST as refreshPost } from "@/app/api/v1/auth/refresh/route";
import { DELETE as deleteAccount } from "@/app/api/v1/auth/account/route";
import { handleNativeOAuthPost } from "@/app/api/v1/auth/_lib/oauth-handler";

function jsonRequest(url: string, method: string, body?: unknown, token?: string): Request {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("/api/v1/auth routes", () => {
  let repo: InMemoryRepositories;

  beforeEach(() => {
    process.env.ORGANIZER_SESSION_SECRET = "test-session-secret-that-is-at-least-32-bytes";
    repo = new InMemoryRepositories();
    setTestDependencies({
      repository: repo,
      passwords: {
        async hash(password) {
          return `hashed:${password}`;
        },
        async matches(password, hash) {
          return hash === `hashed:${password}`;
        },
      },
    });
  });

  afterEach(() => {
    setTestDependencies(null);
  });

  it("supports signup, login, Bearer /me, /refresh, and /account deletion", async () => {
    // 1. Signup
    const signupRes = await signupPost(
      jsonRequest("https://example.test/api/v1/auth/signup", "POST", {
        username: "dink_king",
        name: "Alex Chen",
        gender: "male",
        password: "test-password-1",
        skillLevel: "intermediate",
        email: "alex@example.com",
      }),
    );
    expect(signupRes.status).toBe(201);
    const signupJson = await signupRes.json();
    expect(signupJson.ok).toBe(true);
    expect(signupJson.data.token).toBeTypeOf("string");
    expect(signupJson.data.account.username).toBe("dink_king");
    expect(signupJson.data.account.dupr).toBe("3.5");
    expect(signupJson.data.account.passwordHash).toBeUndefined();

    // Duplicate username returns 409
    const dupRes = await signupPost(
      jsonRequest("https://example.test/api/v1/auth/signup", "POST", {
        username: "dink_king",
        name: "Other",
        gender: "female",
        password: "test-password-1",
      }),
    );
    expect(dupRes.status).toBe(409);

    // 2. Login
    const badLogin = await loginPost(
      jsonRequest("https://example.test/api/v1/auth/login", "POST", {
        identifier: "dink_king",
        password: "wrong-password",
      }),
    );
    expect(badLogin.status).toBe(401);

    const loginRes = await loginPost(
      jsonRequest("https://example.test/api/v1/auth/login", "POST", {
        identifier: "alex@example.com",
        password: "test-password-1",
      }),
    );
    expect(loginRes.status).toBe(200);
    const loginJson = await loginRes.json();
    const token: string = loginJson.data.token;

    // 3. /me with Bearer token
    const unauthMe = await meGet(jsonRequest("https://example.test/api/v1/auth/me", "GET"));
    expect(unauthMe.status).toBe(401);

    const meRes = await meGet(jsonRequest("https://example.test/api/v1/auth/me", "GET", undefined, token));
    expect(meRes.status).toBe(200);
    const meJson = await meRes.json();
    expect(meJson.data.account.username).toBe("dink_king");

    // 4. /refresh
    const refreshRes = await refreshPost(
      jsonRequest("https://example.test/api/v1/auth/refresh", "POST", undefined, token),
    );
    expect(refreshRes.status).toBe(200);
    const refreshJson = await refreshRes.json();
    const refreshedToken: string = refreshJson.data.token;
    expect(refreshedToken).toBeTypeOf("string");

    // 5. /account DELETE invalidates subsequent Bearer requests
    const delRes = await deleteAccount(
      jsonRequest("https://example.test/api/v1/auth/account", "DELETE", undefined, refreshedToken),
    );
    expect(delRes.status).toBe(200);
    expect((await delRes.json()).data.deleted).toBe(true);

    const afterDeleteMe = await meGet(
      jsonRequest("https://example.test/api/v1/auth/me", "GET", undefined, refreshedToken),
    );
    expect(afterDeleteMe.status).toBe(401);
  });

  it("handles Sign in with Apple onboarding, returning login, and unverified email protection", async () => {
    const verifyApple = async () => ({
      provider: "apple" as const,
      providerUserId: "apple-sub-123",
      email: "apple-player@example.com",
      emailVerified: true,
      name: null,
    });

    // First-time Apple user without signup profile → needs_profile
    const firstRes = await handleNativeOAuthPost(
      jsonRequest("https://example.test/api/v1/auth/oauth/apple", "POST", {
        idToken: "fake-apple-jwt",
        fullName: "Jordan Lee",
      }),
      verifyApple,
    );
    expect(firstRes.status).toBe(200);
    const firstJson = await firstRes.json();
    expect(firstJson.data).toEqual({
      status: "needs_profile",
      provider: "apple",
      email: "apple-player@example.com",
      suggestedName: "Jordan Lee",
      suggestedUsername: "apple_player",
    });

    // Complete signup with profile → 201 signed_in
    const createRes = await handleNativeOAuthPost(
      jsonRequest("https://example.test/api/v1/auth/oauth/apple", "POST", {
        idToken: "fake-apple-jwt",
        signup: {
          username: "jordan_apple",
          name: "Jordan Lee",
          gender: "female",
          skillLevel: "advanced",
        },
      }),
      verifyApple,
    );
    expect(createRes.status).toBe(201);
    const createJson = await createRes.json();
    expect(createJson.data.status).toBe("signed_in");
    expect(createJson.data.account.username).toBe("jordan_apple");

    // Returning Apple user → 200 signed_in without needing signup
    const returnRes = await handleNativeOAuthPost(
      jsonRequest("https://example.test/api/v1/auth/oauth/apple", "POST", {
        idToken: "fake-apple-jwt",
      }),
      verifyApple,
    );
    expect(returnRes.status).toBe(200);
    expect((await returnRes.json()).data.status).toBe("signed_in");

    // Unverified existing email cannot be taken over by OAuth
    await repo.createPlayerAccount({
      id: "usr_unverified",
      username: "unverified_user",
      name: "Unverified",
      gender: "male",
      passwordHash: "hashed:secret",
      skillLevel: "intermediate",
      initialRating: 1000,
      email: "unverified@example.com",
      emailVerified: false,
      createdAt: new Date(),
    });

    const takeoverRes = await handleNativeOAuthPost(
      jsonRequest("https://example.test/api/v1/auth/oauth/google", "POST", {
        idToken: "fake-google-jwt",
      }),
      async () => ({
        provider: "google" as const,
        providerUserId: "google-sub-999",
        email: "unverified@example.com",
        emailVerified: true,
        name: "Attacker",
      }),
    );
    expect(takeoverRes.status).toBe(409);
  });
});
