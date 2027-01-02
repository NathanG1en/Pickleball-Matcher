import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const neon = vi.hoisted(() => ({
  isNeonAuthConfigured: vi.fn(() => true),
  neonResetPasswordWithOtp: vi.fn(),
  neonSendPasswordResetOtp: vi.fn(),
  neonTriggerEmailVerification: vi.fn(),
  neonVerifyEmailOtp: vi.fn(),
}));
vi.mock("@/lib/auth/neon-auth", () => neon);

import { handleNativeOAuthPost } from "@/app/api/v1/auth/_lib/oauth-handler";
import { POST as resendPost } from "@/app/api/v1/auth/email/resend/route";
import { PUT as emailPut } from "@/app/api/v1/auth/email/route";
import { POST as forgotPost } from "@/app/api/v1/auth/forgot-password/route";
import { POST as loginPost } from "@/app/api/v1/auth/login/route";
import { GET as meGet } from "@/app/api/v1/auth/me/route";
import { PUT as passwordPut } from "@/app/api/v1/auth/password/route";
import { POST as resetPost } from "@/app/api/v1/auth/reset-password/route";
import { POST as signupPost } from "@/app/api/v1/auth/signup/route";
import { POST as verifyPost } from "@/app/api/v1/auth/verify-email/route";
import { GOOGLE_EMAIL_UNVERIFIED } from "@/lib/domain/player-account-service";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

type Handler = (request: Request) => Promise<Response>;

const PASSWORD = "test-password-1";
const NEW_PASSWORD = "test-password-2";
const EMAIL = "player@example.com";
const MESSAGE = "If that account has an email, we sent a code.";

let repository: InMemoryRepositories;

async function call(handler: Handler, body?: unknown, { token, address = "203.0.113.7" }: { token?: string; address?: string } = {}) {
  const response = await handler(new Request("https://example.test/api/v1/auth", {
    method: "POST",
    headers: { "x-nf-client-connection-ip": address, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }));
  return { status: response.status, json: await response.json() };
}

async function signUp(username = "rally_player", email: string | null = EMAIL): Promise<string> {
  const { json } = await call(signupPost, { username, name: "Rally Player", gender: "female", password: PASSWORD, email });
  return json.data.token;
}

const login = (password: string) => call(loginPost, { identifier: "rally_player", password });
const account = () => repository.getPlayerAccountByUsername("rally_player");
const tooMany = (minutes: number) => ({
  status: 429,
  json: { ok: false, code: "RATE_LIMITED", error: `Too many attempts. Try again in ${minutes} minutes.` },
});

beforeEach(() => {
  vi.stubEnv("PLAYER_SESSION_SECRET", "player-session-secret-for-auth-tests-32-bytes");
  repository = new InMemoryRepositories();
  setTestDependencies({
    repository,
    passwords: {
      hash: async (password) => `hashed:${password}`,
      matches: async (password, hash) => hash === `hashed:${password}`,
    },
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  neon.isNeonAuthConfigured.mockReturnValue(true);
  neon.neonSendPasswordResetOtp.mockReset().mockResolvedValue({ success: true });
  neon.neonTriggerEmailVerification.mockReset().mockResolvedValue({ success: true });
  neon.neonResetPasswordWithOtp.mockReset().mockResolvedValue({ success: false, error: "Invalid code." });
  neon.neonVerifyEmailOtp.mockReset().mockResolvedValue({ success: false });
});

afterEach(() => {
  setTestDependencies(null);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("/api/v1/auth password reset", () => {
  it("answers the same with or without an account, and never returns the reset token", async () => {
    await signUp();
    const known = await call(forgotPost, { identifier: "rally_player" });
    const unknown = await call(forgotPost, { identifier: "nobody" });
    expect(known).toEqual({ status: 200, json: { ok: true, data: { message: MESSAGE } } });
    expect(unknown).toEqual(known);
    expect(neon.neonSendPasswordResetOtp).toHaveBeenCalledExactlyOnceWith(EMAIL);
  });

  it("answers the same when the email can't be sent", async () => {
    await signUp();
    neon.neonSendPasswordResetOtp.mockRejectedValue(new Error("mailer down"));
    expect(await call(forgotPost, { identifier: EMAIL })).toMatchObject({ status: 200, json: { data: { message: MESSAGE } } });
  });

  it("limits requests for one person the same way for unknown accounts", async () => {
    await signUp();
    for (const identifier of ["rally_player", "nobody"]) {
      for (let index = 0; index < 5; index += 1) {
        expect((await call(forgotPost, { identifier }, { address: `198.51.100.${index}` })).status).toBe(200);
      }
      expect(await call(forgotPost, { identifier })).toEqual(tooMany(60));
    }
  });

  it("resets with an emailed code, signing out other devices", async () => {
    const token = await signUp();
    neon.neonResetPasswordWithOtp.mockResolvedValue({ success: true });
    expect(await call(resetPost, { token: "123456", email: " Player@Example.com ", password: NEW_PASSWORD }))
      .toEqual({ status: 200, json: { ok: true, data: { session: null } } });
    expect((await login(PASSWORD)).status).toBe(401);
    expect((await login(NEW_PASSWORD)).status).toBe(200);
    expect((await call(meGet as Handler, undefined, { token })).status).toBe(401);
  });

  it("gives the signed-in device a new session", async () => {
    const token = await signUp();
    neon.neonResetPasswordWithOtp.mockResolvedValue({ success: true });
    const { json } = await call(resetPost, { token: "123456", password: NEW_PASSWORD }, { token });
    expect(json.data.session.account).toMatchObject({ username: "rally_player", email: EMAIL });
    expect((await call(meGet as Handler, undefined, { token })).status).toBe(401);
    expect((await call(meGet as Handler, undefined, { token: json.data.session.token })).status).toBe(200);
  });

  it("spends a reset link once, without Neon Auth", async () => {
    neon.isNeonAuthConfigured.mockReturnValue(false);
    await signUp();
    await repository.createPasswordResetToken({
      id: "rst_1", accountId: (await account())!.id, tokenHash: createHash("sha256").update("made-up-link").digest("hex"),
      expiresAt: new Date(Date.now() + 60_000), createdAt: new Date(),
    });
    expect((await call(resetPost, { token: "made-up-link", password: NEW_PASSWORD })).status).toBe(200);
    expect(await call(resetPost, { token: "made-up-link", password: NEW_PASSWORD })).toMatchObject({
      status: 400, json: { error: "This reset code or link is invalid or has expired. Please request a new one." },
    });
  });

  it("refuses wrong codes, short passwords and too many guesses", async () => {
    await signUp();
    const guess = () => call(resetPost, { token: "000000", email: EMAIL, password: NEW_PASSWORD });
    expect(await call(resetPost, { token: "000000", email: EMAIL, password: "short" }))
      .toMatchObject({ status: 422, json: { error: "Password must be at least 10 characters.", field: "password" } });
    for (let index = 0; index < 10; index += 1) {
      expect(await guess()).toMatchObject({ status: 400, json: { error: "Invalid code." } });
    }
    expect(await guess()).toEqual(tooMany(15));
    expect((await login(PASSWORD)).status).toBe(200);
  });
});

describe("/api/v1/auth/password", () => {
  const change = (currentPassword: string, token?: string, confirmPassword = NEW_PASSWORD) =>
    call(passwordPut, { currentPassword, newPassword: NEW_PASSWORD, confirmPassword }, { token });

  it("changes the password, keeping this device signed in and signing out the others", async () => {
    const token = await signUp();
    const { status, json } = await change(PASSWORD, token);
    expect(status).toBe(200);
    expect(json.data.account).toMatchObject({ username: "rally_player", hasPassword: true });
    expect((await call(meGet as Handler, undefined, { token })).status).toBe(401);
    expect((await call(meGet as Handler, undefined, { token: json.data.token })).status).toBe(200);
    expect((await login(PASSWORD)).status).toBe(401);
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });

  it("refuses a wrong or missing current password without signing the player out", async () => {
    const token = await signUp();
    for (const [current, error] of [["not-my-password", "Current password is incorrect."], ["", "Current password is required."]]) {
      const { status, json } = await change(current, token);
      expect(status).not.toBe(401);
      expect(json).toMatchObject({ ok: false, error, field: "currentPassword" });
    }
    expect((await call(meGet as Handler, undefined, { token })).status).toBe(200);
  });

  it("needs a signed-in player and matching passwords", async () => {
    expect((await change(PASSWORD)).status).toBe(401);
    expect((await change(PASSWORD, await signUp(), "something-else-1")).status).toBe(422);
    expect((await login(PASSWORD)).status).toBe(200);
  });

  it("sets a first password for an account that has none", async () => {
    const token = await signUp();
    const withoutPassword = { ...(await account())!, passwordHash: null };
    const lookup = vi.spyOn(repository, "getPlayerAccount").mockResolvedValue(withoutPassword);
    expect((await change("", token)).status).toBe(200);
    lookup.mockRestore();
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });
});

describe("/api/v1/auth recovery email", () => {
  it("emails a code to a new account that gave an email", async () => {
    await signUp();
    expect(neon.neonTriggerEmailVerification).toHaveBeenCalledExactlyOnceWith({ email: EMAIL, password: PASSWORD, name: "Rally Player" });
    neon.neonTriggerEmailVerification.mockClear();
    await signUp("no_email", null);
    expect(neon.neonTriggerEmailVerification).not.toHaveBeenCalled();
  });

  it("adds an email, resends its code and verifies it", async () => {
    const token = await signUp("rally_player", null);
    expect(await call(emailPut, { email: "New@Example.com" }, { token })).toEqual({ status: 200, json: { ok: true, data: { email: "new@example.com" } } });
    expect(await account()).toMatchObject({ email: "new@example.com", emailVerified: false });
    expect(await call(resendPost, undefined, { token })).toEqual({ status: 200, json: { ok: true, data: { email: "new@example.com" } } });
    expect(neon.neonTriggerEmailVerification).toHaveBeenCalledTimes(2);

    expect(await call(verifyPost, { token: "000000", email: "new@example.com" })).toMatchObject({
      status: 400, json: { error: "This email verification link is invalid or has expired." },
    });
    neon.neonVerifyEmailOtp.mockResolvedValue({ success: true });
    // Signed in, the account's own email is used.
    expect(await call(verifyPost, { token: "123456" }, { token })).toEqual({ status: 200, json: { ok: true, data: { email: "new@example.com" } } });
    expect((await account())?.emailVerified).toBe(true);
  });

  it("refuses a bad, unchanged or taken email beside the field", async () => {
    const token = await signUp();
    await signUp("other_player", "taken@example.com");
    for (const [email, status, error] of [
      ["nonsense", 422, "Enter a valid email address."],
      [EMAIL, 400, "New email address must be different from current email address."],
      ["taken@example.com", 409, "That email is already registered to another account."],
    ] as const) {
      expect(await call(emailPut, { email }, { token })).toMatchObject({ status, json: { error, field: "email" } });
    }
    expect((await account())?.email).toBe(EMAIL);
  });

  it("needs a signed-in player to change or resend", async () => {
    expect((await call(emailPut, { email: EMAIL })).status).toBe(401);
    expect((await call(resendPost)).status).toBe(401);
  });

  it("limits emails per account and guesses per email", async () => {
    const token = await signUp();
    await call(resendPost, undefined, { token });
    for (let index = 0; index < 4; index += 1) await call(emailPut, { email: `new${index}@example.com` }, { token });
    expect(await call(resendPost, undefined, { token })).toEqual(tooMany(60));
    const guess = () => call(verifyPost, { token: "000000", email: "new3@example.com" });
    for (let index = 0; index < 10; index += 1) await guess();
    expect(await guess()).toEqual(tooMany(15));
  });
});

describe("/api/v1/auth/oauth/google", () => {
  const google = (overrides: object = {}) => async () => ({
    provider: "google" as const, providerUserId: "made-up-google-id", email: EMAIL, emailVerified: true, name: "Rally Player", ...overrides,
  });
  const exchange = (verify: ReturnType<typeof google>, body: object = {}) =>
    call((request) => handleNativeOAuthPost(request, verify), { idToken: "made-up-token", ...body });

  it("suggests a free username to a first-time player", async () => {
    await signUp("player", null);
    expect(await exchange(google())).toMatchObject({
      status: 200,
      json: { data: { status: "needs_profile", email: EMAIL, suggestedName: "Rally Player", suggestedUsername: "player_1" } },
    });
  });

  it("opens an account only once it has verified the email", async () => {
    await signUp();
    expect(await exchange(google())).toMatchObject({ status: 409, json: { error: GOOGLE_EMAIL_UNVERIFIED } });
    await repository.updatePlayerAccountEmail((await account())!.id, EMAIL, true);
    expect(await exchange(google())).toMatchObject({ status: 200, json: { data: { status: "signed_in" } } });
  });

  it("refuses an email Google hasn't confirmed, even with a finished profile", async () => {
    const signup = { username: "new_player", name: "New Player", gender: "male" };
    expect(await exchange(google({ emailVerified: false }), { signup })).toMatchObject({ status: 403 });
    expect(await repository.getPlayerAccountByUsername("new_player")).toBeNull();
  });
});
