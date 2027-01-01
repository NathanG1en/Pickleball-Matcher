import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ApiClientError, createRellyApiClient } from "@relly/api-client";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { POST as signupPost } from "@/app/api/v1/auth/signup/route";
import { GET as profileGet, PATCH as profilePatch } from "@/app/api/v1/profile/route";
import { GET as groupsGet, POST as groupsPost } from "@/app/api/v1/groups/route";
import { GET as groupDetailGet } from "@/app/api/v1/groups/[groupId]/route";
import { GET as playersGet, POST as playersPost } from "@/app/api/v1/groups/[groupId]/players/route";
import { POST as openPlayStart } from "@/app/api/v1/groups/[groupId]/open-play/route";
import { POST as openPlayAddPlayer } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/players/route";
import { POST as openPlayGamesPost } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/games/route";
import { POST as openPlayEnd } from "@/app/api/v1/groups/[groupId]/open-play/[sessionId]/end/route";
import { GET as sessionGet } from "@/app/api/v1/groups/[groupId]/sessions/[sessionId]/route";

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

describe("/api/v1 core domain routes & @relly/api-client", () => {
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

  it("runs a full group → roster → Open Play game → end flow over Bearer JWT", async () => {
    // 1. Signup host
    const signupRes = await signupPost(
      req("https://example.test/api/v1/auth/signup", "POST", {
        username: "host_player",
        name: "Host Player",
        gender: "female",
        password: "test-password-1",
      }),
    );
    const { token } = (await signupRes.json()).data;

    // 2. Profile GET & PATCH
    const patchRes = await profilePatch(
      req("https://example.test/api/v1/profile", "PATCH", { name: "Captain Host", isPublic: false }, token),
    );
    expect(patchRes.status).toBe(200);
    expect((await patchRes.json()).data.account.name).toBe("Captain Host");

    const getProfileRes = await profileGet(req("https://example.test/api/v1/profile", "GET", undefined, token));
    expect((await getProfileRes.json()).data.account.isPublic).toBe(false);

    // 3. Create group & list groups
    const createGroupRes = await groupsPost(
      req("https://example.test/api/v1/groups", "POST", { name: "Court 4 Crew", isPublic: true }, token),
    );
    expect(createGroupRes.status).toBe(201);
    const groupId: string = (await createGroupRes.json()).data.group.id;

    const listGroupsRes = await groupsGet(req("https://example.test/api/v1/groups", "GET", undefined, token));
    expect((await listGroupsRes.json()).data.groups).toHaveLength(1);

    // 4. Add 3 guests so we have 4 players total (host + 3)
    const addedIds: string[] = [];
    for (const name of ["Guest A", "Guest B", "Guest C"]) {
      const addRes = await playersPost(
        req(`https://example.test/api/v1/groups/${groupId}/players`, "POST", { name }, token),
        { params: Promise.resolve({ groupId }) },
      );
      expect(addRes.status).toBe(201);
      addedIds.push((await addRes.json()).data.player.id);
    }

    const rosterRes = await playersGet(
      req(`https://example.test/api/v1/groups/${groupId}/players`, "GET", undefined, token),
      { params: Promise.resolve({ groupId }) },
    );
    const roster = (await rosterRes.json()).data.players as { id: string }[];
    expect(roster).toHaveLength(4);

    // 5. Group dashboard
    const dashRes = await groupDetailGet(
      req(`https://example.test/api/v1/groups/${groupId}`, "GET", undefined, token),
      { params: Promise.resolve({ groupId }) },
    );
    const dash = (await dashRes.json()).data;
    expect(dash.permissions.isHost).toBe(true);
    expect(dash.roster).toHaveLength(4);

    // 6. Start Open Play, log a game, fetch session snapshot, and end session
    const opStartRes = await openPlayStart(
      req(`https://example.test/api/v1/groups/${groupId}/open-play`, "POST", { name: "Friday Night" }, token),
      { params: Promise.resolve({ groupId }) },
    );
    expect(opStartRes.status).toBe(201);
    const sessionId: string = (await opStartRes.json()).data.session.id;

    // Check in all 4 roster players to the Open Play session
    for (const player of roster) {
      const checkInRes = await openPlayAddPlayer(
        req(
          `https://example.test/api/v1/groups/${groupId}/open-play/${sessionId}/players`,
          "POST",
          { playerId: player.id },
          token,
        ),
        { params: Promise.resolve({ groupId, sessionId }) },
      );
      expect(checkInRes.status).toBe(200);
    }

    const gameRes = await openPlayGamesPost(
      req(
        `https://example.test/api/v1/groups/${groupId}/open-play/${sessionId}/games`,
        "POST",
        {
          team1PlayerIds: [roster[0]!.id, roster[1]!.id],
          team2PlayerIds: [roster[2]!.id, roster[3]!.id],
          team1Score: 11,
          team2Score: 7,
        },
        token,
      ),
      { params: Promise.resolve({ groupId, sessionId }) },
    );
    expect(gameRes.status).toBe(201);

    const snapRes = await sessionGet(
      req(`https://example.test/api/v1/groups/${groupId}/sessions/${sessionId}`, "GET", undefined, token),
      { params: Promise.resolve({ groupId, sessionId }) },
    );
    expect(snapRes.status).toBe(200);
    const snap = (await snapRes.json()).data;
    expect(snap.games).toHaveLength(1);

    const endRes = await openPlayEnd(
      req(`https://example.test/api/v1/groups/${groupId}/open-play/${sessionId}/end`, "POST", undefined, token),
      { params: Promise.resolve({ groupId, sessionId }) },
    );
    expect(endRes.status).toBe(200);
    expect((await endRes.json()).data.session.status).toBe("completed");
  });

  it("injects Bearer tokens and throws typed ApiClientError in @relly/api-client", async () => {
    let seenAuth = "";
    let sawUnauthorized = false;

    const client = createRellyApiClient({
      baseUrl: "https://relly.example.test",
      getToken: () => "jwt-abc",
      onUnauthorized: () => {
        sawUnauthorized = true;
      },
      fetch: async (_url, init) => {
        seenAuth = (init?.headers as Record<string, string>)?.authorization ?? "";
        return new Response(
          JSON.stringify({ ok: false, error: "Sign in required.", code: "unauthorized" }),
          { status: 401, headers: { "content-type": "application/json" } },
        );
      },
    });

    await expect(client.auth.me()).rejects.toMatchObject({
      name: "ApiClientError",
      status: 401,
      code: "unauthorized",
    } satisfies Partial<ApiClientError>);
    expect(seenAuth).toBe("Bearer jwt-abc");
    expect(sawUnauthorized).toBe(true);
  });
});
