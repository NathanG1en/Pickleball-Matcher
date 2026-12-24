import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/auth/google/complete/route";
import { GOOGLE_EMAIL_UNVERIFIED } from "@/lib/domain/player-account-service";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

vi.mock("@/lib/auth/neon-server", () => ({
  getNeonAuth: () => ({
    getSession: async () => ({ data: { user: { email: "Player@example.test", name: "Player", emailVerified: true } } }),
  }),
}));

describe("GET /auth/google/complete", () => {
  let repository: InMemoryRepositories;
  const open = () => GET(new NextRequest("http://localhost:3000/auth/google/complete?next=%2Fplayers"));
  const register = (emailVerified: boolean) =>
    repository.createPlayerAccount({
      id: "usr_1", username: "player", name: "Player", skillLevel: "intermediate", initialRating: 1000,
      email: "player@example.test", emailVerified, createdAt: new Date(),
    });

  beforeEach(() => {
    vi.stubEnv("PLAYER_SESSION_SECRET", "player-session-secret-for-auth-tests-32-bytes");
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
});
