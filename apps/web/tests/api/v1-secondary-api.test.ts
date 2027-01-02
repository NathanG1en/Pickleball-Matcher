import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { POST as signupPost } from "@/app/api/v1/auth/signup/route";
import { POST as groupsPost } from "@/app/api/v1/groups/route";
import { GET as tournamentsGet } from "@/app/api/v1/groups/[groupId]/tournaments/route";
import { GET as trainingGet } from "@/app/api/v1/training/route";
import { GET as discoverGet } from "@/app/api/v1/players/discover/route";
import { GET as publicProfileGet } from "@/app/api/v1/players/[username]/route";
import { PATCH as profilePatch } from "@/app/api/v1/profile/route";

function req(url: string, method: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("/api/v1 secondary routes (tournaments, training, player discovery)", () => {
  let repo: InMemoryRepositories;

  beforeEach(() => {
    process.env.ORGANIZER_SESSION_SECRET = "test-session-secret-that-is-at-least-32-bytes";
    repo = new InMemoryRepositories();
    setTestDependencies({
      repository: repo,
      passwords: {
        async hash(p) {
          return `hashed:${p}`;
        },
        async matches(p, h) {
          return h === `hashed:${p}`;
        },
      },
    });
  });

  afterEach(() => {
    setTestDependencies(null);
  });

  it("serves group tournaments, personal training summary, and public player discovery", async () => {
    const signupRes = await signupPost(
      req("https://example.test/api/v1/auth/signup", "POST", {
        username: "paddle_pro",
        name: "Sam Rivera",
        gender: "female",
        password: "test-password-1",
      }),
    );
    const { token } = (await signupRes.json()).data;

    const groupRes = await groupsPost(
      req("https://example.test/api/v1/groups", "POST", { name: "Sunday Ladder" }, token),
    );
    const groupId: string = (await groupRes.json()).data.group.id;

    const tournRes = await tournamentsGet(
      req(`https://example.test/api/v1/groups/${groupId}/tournaments`, "GET", undefined, token),
      { params: Promise.resolve({ groupId }) },
    );
    expect(tournRes.status).toBe(200);
    expect((await tournRes.json()).data.tournaments).toEqual([]);

    const trainRes = await trainingGet(
      req("https://example.test/api/v1/training", "GET", undefined, token),
    );
    expect(trainRes.status).toBe(200);
    const trainData = (await trainRes.json()).data;
    expect(Array.isArray(trainData.plans)).toBe(true);
    expect(Array.isArray(trainData.drills)).toBe(true);

    const discRes = await discoverGet(
      req("https://example.test/api/v1/players/discover?q=sam", "GET", undefined, token),
    );
    expect(discRes.status).toBe(200);
    const discData = (await discRes.json()).data;
    expect(discData.players).toHaveLength(1);
    expect(discData.players[0].username).toBe("paddle_pro");
  });

  it("includes private players in discovery without leaking rating/gender and blocks private profile details", async () => {
    const privateSignup = await signupPost(
      req("https://example.test/api/v1/auth/signup", "POST", {
        username: "secret_dinker",
        name: "Casey Private",
        gender: "male",
        password: "test-password-1",
      }),
    );
    const privateToken: string = (await privateSignup.json()).data.token;

    await profilePatch(
      req("https://example.test/api/v1/profile", "PATCH", { isPublic: false }, privateToken),
    );

    const viewerSignup = await signupPost(
      req("https://example.test/api/v1/auth/signup", "POST", {
        username: "viewer_one",
        name: "Jordan Viewer",
        gender: "female",
        password: "test-password-1",
      }),
    );
    const viewerToken: string = (await viewerSignup.json()).data.token;

    const discRes = await discoverGet(
      req("https://example.test/api/v1/players/discover?q=secret", "GET", undefined, viewerToken),
    );
    expect(discRes.status).toBe(200);
    const found = (await discRes.json()).data.players;
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      username: "secret_dinker",
      name: "Casey Private",
      gender: null,
      dupr: null,
      ratingBand: 0,
    });

    const profileRes = await publicProfileGet(
      req("https://example.test/api/v1/players/secret_dinker", "GET", undefined, viewerToken),
      { params: Promise.resolve({ username: "secret_dinker" }) },
    );
    expect(profileRes.status).toBe(200);
    const profileData = (await profileRes.json()).data;
    expect(profileData.canViewProfile).toBe(false);
    expect(profileData.player.username).toBe("secret_dinker");
    expect(profileData.stats).toBeUndefined();
    expect(profileData.player.dupr).toBeUndefined();
  });
});
