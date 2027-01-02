import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { POST as signupPost } from "@/app/api/v1/auth/signup/route";
import { POST as groupsPost } from "@/app/api/v1/groups/route";
import { POST as openPlayStartPost } from "@/app/api/v1/groups/[groupId]/open-play/route";
import { GET as homeGet } from "@/app/api/v1/home/route";
import { GET as recapGet, POST as recapPost } from "@/app/api/v1/recap/route";
import type { CourtPollRepository } from "@/lib/polls/repository";
import type { CourtPollDetails } from "@/lib/polls/types";
import { RECAP_YEAR } from "@/lib/recap/access";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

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

function stubPollRepository(pollsByGroup: Record<string, readonly CourtPollDetails[]>): CourtPollRepository {
  return {
    listGroupPolls: async (groupId: string) => [...(pollsByGroup[groupId] ?? [])],
  } as unknown as CourtPollRepository;
}

describe("/api/v1/home and /api/v1/recap", () => {
  let repo: InMemoryRepositories;

  beforeEach(() => {
    process.env.ORGANIZER_SESSION_SECRET = "test-session-secret-that-is-at-least-32-bytes";
    repo = new InMemoryRepositories();
    setTestDependencies({
      repository: repo,
      pollRepository: () => stubPollRepository({}),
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

  it("requires authentication on home and recap endpoints", async () => {
    const homeRes = await homeGet(req("https://example.test/api/v1/home", "GET"));
    expect(homeRes.status).toBe(401);

    const recapGetRes = await recapGet(req("https://example.test/api/v1/recap", "GET"));
    expect(recapGetRes.status).toBe(401);

    const recapPostRes = await recapPost(
      req("https://example.test/api/v1/recap", "POST", { status: "seen" }),
    );
    expect(recapPostRes.status).toBe(401);
  });

  it("returns ordered groups, open votable court polls, hero prompt, and recap flags from /api/v1/home", async () => {
    const signupRes = await signupPost(
      req("https://example.test/api/v1/auth/signup", "POST", {
        username: "harry_home",
        name: "Harry Potter",
        gender: "male",
        password: "test-password-1",
      }),
    );
    const { token, account } = (await signupRes.json()).data;

    const zRes = await groupsPost(
      req("https://example.test/api/v1/groups", "POST", { name: "Zeta Courts" }, token),
    );
    const zGroupId: string = (await zRes.json()).data.group.id;

    const aRes = await groupsPost(
      req("https://example.test/api/v1/groups", "POST", { name: "Alpha Courts" }, token),
    );
    const aGroupId: string = (await aRes.json()).data.group.id;

    // Start a live open play session in Zeta Courts so it sorts ahead of Alpha Courts.
    const liveRes = await openPlayStartPost(
      req(`https://example.test/api/v1/groups/${zGroupId}/open-play`, "POST", {}, token),
      { params: Promise.resolve({ groupId: zGroupId }) },
    );
    expect(liveRes.status).toBe(201);

    const now = Date.now();
    const playAt = new Date(now + 48 * 3_600_000);
    const votingDeadline = new Date(now + 24 * 3_600_000);
    const pollDetail: CourtPollDetails = {
      poll: {
        id: "poll-1",
        groupId: aGroupId,
        createdByAccountId: account.id,
        pollType: "vote",
        title: "Friday Dinks",
        status: "published",
        playAt,
        votingDeadline,
        confirmedOptionId: null,
        publishedAt: new Date(now - 3_600_000),
        confirmedAt: null,
        confirmedByAccountId: null,
        createdAt: new Date(now - 3_600_000),
        updatedAt: new Date(now - 3_600_000),
      },
      options: [
        {
          id: "opt-1",
          pollId: "poll-1",
          courtName: "Room of Requirement",
          address: null,
          latitude: null,
          longitude: null,
          mapUrl: null,
          playAt: null,
          sortOrder: 0,
          createdAt: new Date(now - 3_600_000),
          voteCount: 0,
          voterNames: [],
          voters: [],
        },
      ],
      audience: [
        {
          pollId: "poll-1",
          accountId: account.id,
          addedAt: new Date(now - 3_600_000),
          username: account.username,
          name: account.name,
          avatarColor: null,
        },
      ],
      responses: [],
      cantMakeItCount: 0,
      cantMakeItNames: [],
      cantMakeItVoters: [],
      timeSuggestions: [],
      totalResponded: 0,
      isVotingOpen: true,
    };

    setTestDependencies({
      repository: repo,
      pollRepository: () => stubPollRepository({ [aGroupId]: [pollDetail] }),
      passwords: {
        async hash(p) {
          return `hashed:${p}`;
        },
        async matches(p, h) {
          return h === `hashed:${p}`;
        },
      },
    });

    const homeRes = await homeGet(req("https://example.test/api/v1/home", "GET", undefined, token));
    expect(homeRes.status).toBe(200);
    const data = (await homeRes.json()).data;

    expect(data.groups.map((g: { name: string }) => g.name)).toEqual(["Zeta Courts", "Alpha Courts"]);
    expect(data.groups[0].liveSession).toMatchObject({ type: "open_play" });
    expect(data.groups[1].liveSession).toBeNull();
    expect(data.courtPolls).toHaveLength(1);
    expect(data.courtPolls[0]).toMatchObject({
      pollId: "poll-1",
      groupId: aGroupId,
      groupName: "Alpha Courts",
      title: "Friday Dinks",
      viewerVoted: false,
      slotCount: 1,
    });
    expect(["wave", "hyped"]).toContain(data.heroPrompt.pose);
    expect(typeof data.heroPrompt.text).toBe("string");
    expect(data.recap).toEqual({ year: RECAP_YEAR, seen: false, opened: false });
  });

  it("loads only the signed-in player's recap and persists seen/opened status", async () => {
    const firstSignup = await signupPost(
      req("https://example.test/api/v1/auth/signup", "POST", {
        username: "luna_recap",
        name: "Luna Lovegood",
        gender: "female",
        password: "test-password-1",
      }),
    );
    const lunaToken: string = (await firstSignup.json()).data.token;

    const secondSignup = await signupPost(
      req("https://example.test/api/v1/auth/signup", "POST", {
        username: "neville_recap",
        name: "Neville Longbottom",
        gender: "male",
        password: "test-password-1",
      }),
    );
    const nevilleToken: string = (await secondSignup.json()).data.token;

    const lunaRecapRes = await recapGet(
      req("https://example.test/api/v1/recap", "GET", undefined, lunaToken),
    );
    expect(lunaRecapRes.status).toBe(200);
    const lunaRecap = (await lunaRecapRes.json()).data.recap;
    expect(lunaRecap.year).toBe(RECAP_YEAR);
    expect(lunaRecap.playerName).toBe("Luna Lovegood");
    expect(lunaRecap.pages.length).toBeGreaterThan(0);

    // Mark seen for Luna and verify Neville is unaffected.
    const seenRes = await recapPost(
      req("https://example.test/api/v1/recap", "POST", { status: "seen" }, lunaToken),
    );
    expect(seenRes.status).toBe(200);
    expect((await seenRes.json()).data).toEqual({ year: RECAP_YEAR, status: "seen" });

    const lunaHomeSeen = (
      await (await homeGet(req("https://example.test/api/v1/home", "GET", undefined, lunaToken))).json()
    ).data;
    expect(lunaHomeSeen.recap).toEqual({ year: RECAP_YEAR, seen: true, opened: false });

    const nevilleHome = (
      await (await homeGet(req("https://example.test/api/v1/home", "GET", undefined, nevilleToken))).json()
    ).data;
    expect(nevilleHome.recap).toEqual({ year: RECAP_YEAR, seen: false, opened: false });

    // Mark opened for Luna.
    const openedRes = await recapPost(
      req("https://example.test/api/v1/recap", "POST", { status: "opened" }, lunaToken),
    );
    expect(openedRes.status).toBe(200);

    const lunaHomeOpened = (
      await (await homeGet(req("https://example.test/api/v1/home", "GET", undefined, lunaToken))).json()
    ).data;
    expect(lunaHomeOpened.recap).toEqual({ year: RECAP_YEAR, seen: true, opened: true });

    // Invalid status returns 422.
    const badRes = await recapPost(
      req("https://example.test/api/v1/recap", "POST", { status: "dismissed" }, lunaToken),
    );
    expect(badRes.status).toBe(422);
  });
});
