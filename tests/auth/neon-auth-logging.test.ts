import { afterEach, expect, it, vi } from "vitest";

import { neonSendPasswordResetOtp, neonSendVerificationOtp } from "@/lib/auth/neon-auth";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("keeps player emails out of the logs when sending codes (#313)", async () => {
  vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example.test");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({})));
  const logs = (["info", "log", "warn", "error"] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => {}));

  expect(await neonSendVerificationOtp("private@example.com")).toEqual({ success: true });
  expect(await neonSendPasswordResetOtp("private@example.com")).toEqual({ success: true });
  const logged = JSON.stringify(logs.flatMap((log) => log.mock.calls));
  expect(logged).toContain("Password reset code sent");
  expect(logged).not.toContain("private@example.com");
});
