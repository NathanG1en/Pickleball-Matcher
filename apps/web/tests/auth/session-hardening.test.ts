import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import { setTestDependencies } from "@/lib/server/dependencies";

// A per-test cookie jar and request headers standing in for next/headers.
const jar = new Map<string, string>();
let requestHeaders = new Headers();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => requestHeaders,
}));

import { getActivePlayerAccountId } from "@/app/actions/action-context";
import {
  playerLoginAction,
  playerSignupAction,
  updatePlayerPasswordAction,
} from "@/app/actions/player-account";
import { PLAYER_LOGIN_MAX_FAILURES } from "@/lib/auth/login-throttle";
import { createPlayerSession, PLAYER_SESSION_COOKIE, readPlayerSession } from "@/lib/auth/player-session";
import { getPlayerSessionSigningKey } from "@/lib/auth/session-secret";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

const SECRET = "player-session-secret-for-auth-tests-32-bytes";

async function signUp(repository: InMemoryRepositories, username = "rally_player", password = "original-password-1") {
  setTestDependencies({ repository });
  const result = await playerSignupAction({
    username, name: "Rally Player", password, skillLevel: "beginner", customRating: false, initialRating: 900,
  });
  if (!result.ok) throw new Error(result.error);
  jar.clear();
  return result.data.accountId;
}

beforeEach(() => {
  vi.stubEnv("PLAYER_SESSION_SECRET", SECRET);
  jar.clear();
  requestHeaders = new Headers({ "x-nf-client-connection-ip": "203.0.113.7" });
});

afterEach(() => {
  setTestDependencies(null);
  vi.unstubAllEnvs();
});

describe("session revocation on password change (#220)", () => {
  it("accepts cookies issued before session versions existed", async () => {
    const repository = new InMemoryRepositories();
    const accountId = await signUp(repository);
    const now = Math.floor(Date.now() / 1_000);
    const legacy = await new SignJWT({ accountId })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuer("pickleball-matchmaker").setAudience("pickleball-player").setSubject(accountId)
      .setIssuedAt(now).setExpirationTime(now + 3_600)
      .sign(getPlayerSessionSigningKey());
    expect(await readPlayerSession(legacy)).toEqual({ accountId, sessionVersion: 0 });
    jar.set(PLAYER_SESSION_COOKIE, legacy);
    expect(await getActivePlayerAccountId()).toBe(accountId);
  });

  it("signs other devices out and keeps the changing device signed in", async () => {
    const repository = new InMemoryRepositories();
    const accountId = await signUp(repository);
    const otherDevice = await createPlayerSession(accountId, 0);

    jar.set(PLAYER_SESSION_COOKIE, await createPlayerSession(accountId, 0));
    const result = await updatePlayerPasswordAction({
      currentPassword: "original-password-1", newPassword: "brand-new-password-2", confirmPassword: "brand-new-password-2",
    });
    expect(result).toEqual({ ok: true, data: undefined });
    expect(await repository.getPlayerSessionVersion(accountId)).toBe(1);

    // This device got a fresh cookie at the new version.
    const thisDevice = jar.get(PLAYER_SESSION_COOKIE)!;
    expect((await readPlayerSession(thisDevice))?.sessionVersion).toBe(1);
    expect(await getActivePlayerAccountId()).toBe(accountId);

    // The other device's cookie is still validly signed, but no longer current.
    const { isCurrentPlayerSession } = await import("@/app/actions/action-context");
    const otherClaims = await readPlayerSession(otherDevice);
    expect(otherClaims).not.toBeNull();
    expect(await isCurrentPlayerSession(otherClaims!)).toBe(false);
  });

  it("issues sign-in cookies at the account's current version", async () => {
    const repository = new InMemoryRepositories();
    const accountId = await signUp(repository);
    await repository.updatePlayerAccountPassword(accountId, (await repository.getPlayerAccount(accountId))!.passwordHash!);
    expect(await playerLoginAction({ username: "rally_player", password: "original-password-1" })).toMatchObject({ ok: true });
    expect((await readPlayerSession(jar.get(PLAYER_SESSION_COOKIE)))?.sessionVersion).toBe(1);
  });
});

describe("failed sign-in throttling (#220)", () => {
  it("leaves normal wrong-password and correct sign-ins unchanged", async () => {
    const repository = new InMemoryRepositories();
    await signUp(repository);
    for (let attempt = 1; attempt < PLAYER_LOGIN_MAX_FAILURES; attempt += 1) {
      expect(await playerLoginAction({ username: "rally_player", password: "wrong-password" })).toEqual({
        ok: false, error: "Unable to sign in. Check your username or email and password.",
      });
    }
    // A success clears the count.
    expect(await playerLoginAction({ username: "rally_player", password: "original-password-1" })).toMatchObject({ ok: true });
    expect(await playerLoginAction({ username: "rally_player", password: "wrong-password" })).toMatchObject({
      error: "Unable to sign in. Check your username or email and password.",
    });
  }, 30_000);

  it("locks the identifier for this client after repeated failures, even with the right password", async () => {
    const repository = new InMemoryRepositories();
    await signUp(repository);
    for (let attempt = 1; attempt < PLAYER_LOGIN_MAX_FAILURES; attempt += 1) {
      await playerLoginAction({ username: "rally_player", password: "wrong-password" });
    }
    expect(await playerLoginAction({ username: "rally_player", password: "wrong-password" })).toEqual({
      ok: false, error: "Too many sign-in attempts. Try again in 15 minutes.",
    });
    expect(await playerLoginAction({ username: "rally_player", password: "original-password-1" })).toEqual({
      ok: false, error: "Too many sign-in attempts. Try again in 15 minutes.",
    });

    // Another client address, or another identifier, is not affected.
    requestHeaders = new Headers({ "x-nf-client-connection-ip": "198.51.100.20" });
    expect(await playerLoginAction({ username: "rally_player", password: "original-password-1" })).toMatchObject({ ok: true });
  }, 30_000);
});
