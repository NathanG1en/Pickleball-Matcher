import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
let requestHeaders = new Headers();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => { jar.set(name, value); },
    delete: (name: string) => { jar.delete(name); },
  }),
  headers: async () => requestHeaders,
}));

const neon = vi.hoisted(() => ({
  isNeonAuthConfigured: () => true,
  neonResetPasswordWithOtp: vi.fn(),
  neonSendPasswordResetOtp: vi.fn(),
  neonTriggerEmailVerification: vi.fn(),
  neonVerifyEmailOtp: vi.fn(),
}));
vi.mock("@/lib/auth/neon-auth", () => neon);

import {
  playerLoginAction,
  playerSignupAction,
  requestPasswordResetAction,
  resendVerificationEmailAction,
  resetPasswordAction,
  updatePlayerEmailAction,
  verifyEmailAction,
} from "@/app/actions/player-account";
import { InMemoryLoginThrottle, limitableAddress } from "@/lib/auth/login-throttle";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

const from = (address: string) => { requestHeaders = new Headers({ "x-nf-client-connection-ip": address }); };
const tooMany = (minutes: number) => ({ ok: false, error: `Too many attempts. Try again in ${minutes} minutes.` });
const times = async (count: number, run: (index: number) => Promise<unknown>) => {
  for (let index = 0; index < count; index += 1) await run(index);
};
const signUp = (username: string, email?: string) => playerSignupAction({
  username, name: "Rally Player", email, password: "original-password-1",
  skillLevel: "beginner", customRating: false, initialRating: 900,
});

let repository: InMemoryRepositories;

beforeEach(() => {
  vi.stubEnv("PLAYER_SESSION_SECRET", "player-session-secret-for-auth-tests-32-bytes");
  jar.clear();
  from("203.0.113.7");
  repository = new InMemoryRepositories();
  setTestDependencies({ repository });
  for (const mock of [neon.neonSendPasswordResetOtp, neon.neonTriggerEmailVerification]) {
    mock.mockReset().mockResolvedValue({ success: true });
  }
  for (const mock of [neon.neonResetPasswordWithOtp, neon.neonVerifyEmailOtp]) {
    mock.mockReset().mockResolvedValue({ success: false, error: "Invalid code." });
  }
});

afterEach(() => {
  setTestDependencies(null);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("attempt limits outside sign-in (#310)", () => {
  it("stops one address checking emails through signup, and leaves other addresses alone", async () => {
    await signUp("first_player", "taken@example.com");
    await times(19, () => signUp("first_player", "taken@example.com"));
    const refused = await signUp("other_player", "taken@example.com");
    expect(refused).toEqual(tooMany(15));
    from("198.51.100.20");
    expect(await signUp("other_player")).toMatchObject({ ok: true });
  });

  it("counts parallel requests, so they can't slip past together", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => requestPasswordResetAction({ identifier: "a@example.com" })));
    expect(results.filter((result) => result.ok)).toHaveLength(5);
    expect(neon.neonSendPasswordResetOtp).toHaveBeenCalledTimes(5);
  });

  it("limits reset emails to one person from anywhere, the same with or without an account", async () => {
    await signUp("rally_player", "rally@example.com");
    for (const identifier of ["Rally@example.com", "nobody@example.com", "rally_player", "nobody"]) {
      await times(5, async (index) => {
        from(`198.51.100.${index}`);
        expect(await requestPasswordResetAction({ identifier })).toMatchObject({ ok: true });
      });
      expect(await requestPasswordResetAction({ identifier: identifier.toLowerCase() })).toEqual(tooMany(60));
    }
  });

  it("limits reset requests from one address across many people", async () => {
    await times(20, (index) => requestPasswordResetAction({ identifier: `p${index}@example.com` }));
    expect(await requestPasswordResetAction({ identifier: "one-more@example.com" })).toEqual(tooMany(15));
  });

  it("limits verification emails per account, whether resent or sent by changing the email", async () => {
    await signUp("rally_player", "rally@example.com");
    neon.neonTriggerEmailVerification.mockClear();
    await times(2, () => resendVerificationEmailAction());
    await times(3, (index) => updatePlayerEmailAction({ email: `new${index}@example.com` }));
    expect(await resendVerificationEmailAction()).toEqual(tooMany(60));
    expect(await updatePlayerEmailAction({ email: "another@example.com" })).toEqual(tooMany(60));
    expect(neon.neonTriggerEmailVerification).toHaveBeenCalledTimes(5);
    expect((await repository.getPlayerAccountByUsername("rally_player"))?.email).toBe("new2@example.com");
  });

  it("limits verification emails to one address across accounts, but still creates the account", async () => {
    const victim = "victim@example.com";
    await times(5, async (index) => {
      await signUp(`player_${index}`, victim);
      await updatePlayerEmailAction({ email: `moved${index}@example.com` });
    });
    neon.neonTriggerEmailVerification.mockClear();
    expect(await signUp("player_last", victim)).toMatchObject({ ok: true });
    expect(neon.neonTriggerEmailVerification).not.toHaveBeenCalled();
  });

  it.each([
    ["reset", () => resetPasswordAction({ email: "rally@example.com", token: "000000", password: "brand-new-password-2" }), neon.neonResetPasswordWithOtp],
    ["verification", () => verifyEmailAction({ email: "rally@example.com", token: "000000" }), neon.neonVerifyEmailOtp],
  ] as const)("limits guesses at a %s code, by address and then from anywhere", async (_kind, guess, check) => {
    await signUp("rally_player", "rally@example.com");
    await times(10, guess);
    expect(await guess()).toEqual(tooMany(15));
    expect(check).toHaveBeenCalledTimes(10);

    // Another address may still try, until the email's own limit.
    await times(40, (index) => { from(`198.51.100.${Math.floor(index / 8)}`); return guess(); });
    expect(check).toHaveBeenCalledTimes(50);
    from("192.0.2.1");
    expect(await guess()).toEqual(tooMany(60));
  });

  it("forgets wrong codes after a right one", async () => {
    await signUp("rally_player", "rally@example.com");
    const enter = () => verifyEmailAction({ email: "rally@example.com", token: "123456" });
    await times(9, enter);
    neon.neonVerifyEmailOtp.mockResolvedValueOnce({ success: true });
    expect(await enter()).toMatchObject({ ok: true });
    await times(9, enter);
    expect(await enter()).not.toEqual(tooMany(15));
  });

  it("keeps each limit separate from sign-in", async () => {
    await signUp("rally_player", "rally@example.com");
    await times(6, () => requestPasswordResetAction({ identifier: "rally_player" }));
    expect(await playerLoginAction({ username: "rally_player", password: "original-password-1" })).toMatchObject({ ok: true });
  });

  it("lets people through when the store is unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = new InMemoryLoginThrottle();
    broken.record = async () => { throw new Error("store down"); };
    setTestDependencies({ repository, loginThrottle: () => broken });
    expect(await signUp("rally_player", "rally@example.com")).toMatchObject({ ok: true });
    expect(await requestPasswordResetAction({ identifier: "rally_player" })).toMatchObject({ ok: true });
  });

  it("doesn't count a whole address when it can't tell clients apart", () => {
    for (const address of ["unknown", "::1", "127.0.0.1", "::ffff:127.0.0.1"]) expect(limitableAddress(address)).toBeNull();
    expect(limitableAddress("203.0.113.7")).toBe("203.0.113.7");
  });
});
