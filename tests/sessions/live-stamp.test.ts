import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { buildSessionLiveStamp } from "@/lib/sessions/live-stamp";
import { buildOpenPlaySyncStamp } from "@/lib/sessions/open-play-sync-stamp";
import { getSessionLiveStampAction } from "@/app/actions/sessions";
import { GET as getLiveStampRoute } from "@/app/api/groups/[groupId]/sessions/[sessionId]/live-stamp/route";
import { GET as getOpenPlaySyncRoute } from "@/app/api/groups/[groupId]/sessions/[sessionId]/open-play-sync/route";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import type { MatchRecord, PlayerRecord, RoundRecord, SessionRecord } from "@/lib/domain/types";
import { setTestDependencies } from "@/lib/server/dependencies";

// These tests cover stamps and payloads for a viewer who may open the session; who may is
// covered in live-sync-access.test.ts.
vi.mock("@/app/actions/session-access", () => ({ canViewGroupSession: vi.fn(async () => true) }));
vi.mock("@/app/actions/group-access", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/group-access")>();
  return {
    ...actual,
    can: vi.fn(async () => ({ allowed: true, reason: null })),
  };
});

const session: SessionRecord = {
  id: "ses-1", groupId: "grp-1", courtCount: 1, status: "active", currentRoundNumber: 1,
  startedAt: new Date("2026-11-13T10:00:00Z"), endedAt: null, version: 3,
};
const round: RoundRecord = {
  id: "rnd-1", sessionId: "ses-1", roundNumber: 1, status: "started", seed: 1,
  scoreBreakdown: {} as RoundRecord["scoreBreakdown"], createdAt: new Date(), startedAt: new Date(), completedAt: null, version: 1,
};
const match: MatchRecord = {
  id: "mat-1", roundId: "rnd-1", courtNumber: 1, status: "pending", team1Score: null, team2Score: null, completedAt: null, version: 1,
};
const player: PlayerRecord = {
  id: "pl-1", groupId: "grp-1", name: "Alex", initialRating: 1500, rating: 1500,
  ratedGamesPlayed: 0, active: true,
};

describe("buildSessionLiveStamp", () => {
  const base = buildSessionLiveStamp(session, [{ round, matches: [match] }]);

  it("is stable for the same visible state", () => {
    expect(buildSessionLiveStamp({ ...session }, [{ round: { ...round }, matches: [{ ...match }] }])).toBe(base);
  });

  it("changes when a round starts, a score is saved, or the session ends", () => {
    expect(buildSessionLiveStamp(session, [])).not.toBe(base);
    expect(buildSessionLiveStamp(session, [{ round, matches: [{ ...match, status: "completed", team1Score: 11, team2Score: 7 }] }])).not.toBe(base);
    expect(buildSessionLiveStamp({ ...session, status: "completed" }, [{ round, matches: [match] }])).not.toBe(base);
    expect(buildSessionLiveStamp({ ...session, currentRoundNumber: 2 }, [{ round, matches: [match] }])).not.toBe(base);
  });
});

describe("buildOpenPlaySyncStamp", () => {
  const base = buildOpenPlaySyncStamp(session, [player], [{ playerId: "pl-1", joinedRound: 1, leftRound: null }], [{ game: match, matchPlayers: [] }]);

  it("returns an opaque SHA-256 stamp that changes with player or attendance state", () => {
    expect(base).toMatch(/^[a-f0-9]{64}$/);
    expect(base).not.toContain("Alex");
    expect(base).not.toContain("pl-1");
    expect(buildOpenPlaySyncStamp(session, [{ ...player, name: "Alex B" }], [{ playerId: "pl-1", joinedRound: 1, leftRound: null }], [{ game: match, matchPlayers: [] }])).not.toBe(base);
    expect(buildOpenPlaySyncStamp(session, [player], [{ playerId: "pl-1", joinedRound: 1, leftRound: 1 }], [{ game: match, matchPlayers: [] }])).not.toBe(base);
  });

  it("changes when a game's score or players change", () => {
    const attendance = [{ playerId: "pl-1", joinedRound: 1, leftRound: null }];
    expect(buildOpenPlaySyncStamp(session, [player], attendance, [{ game: { ...match, team1Score: 11, team2Score: 4 }, matchPlayers: [] }])).not.toBe(base);
    expect(buildOpenPlaySyncStamp(session, [player], attendance, [{ game: match, matchPlayers: [{ matchId: match.id, team: 1, playerId: "pl-1" }] }])).not.toBe(base);
  });
});

describe("getSessionLiveStampAction", () => {
  afterEach(() => setTestDependencies(null));

  it("returns the same stamp the page computes from its own data", async () => {
    const repo = new InMemoryRepositories({ sessions: [session] });
    setTestDependencies({ repository: repo });

    const result = await getSessionLiveStampAction({ groupId: "grp-1", sessionId: "ses-1" });

    expect(result).toEqual({ ok: true, data: { stamp: buildSessionLiveStamp(session, await repo.listStartedRounds("ses-1")) } });
  });

  it("refuses a session from another group", async () => {
    setTestDependencies({ repository: new InMemoryRepositories({ sessions: [session] }) });
    const result = await getSessionLiveStampAction({ groupId: "grp-other", sessionId: "ses-1" });
    expect(result.ok).toBe(false);
  });
});

describe("GET live-stamp route handler", () => {
  afterEach(() => setTestDependencies(null));

  it("returns the live stamp with no-store headers", async () => {
    const repo = new InMemoryRepositories({ sessions: [session] });
    setTestDependencies({ repository: repo });

    const res = await getLiveStampRoute(
      new NextRequest("http://localhost/api/groups/grp-1/sessions/ses-1/live-stamp"),
      { params: Promise.resolve({ groupId: "grp-1", sessionId: "ses-1" }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(await res.json()).toEqual({
      ok: true,
      data: { stamp: buildSessionLiveStamp(session, await repo.listStartedRounds("ses-1")) },
    });
  });

  it("returns 404 for a session from another group", async () => {
    setTestDependencies({ repository: new InMemoryRepositories({ sessions: [session] }) });
    const res = await getLiveStampRoute(
      new NextRequest("http://localhost/api/groups/grp-other/sessions/ses-1/live-stamp"),
      { params: Promise.resolve({ groupId: "grp-other", sessionId: "ses-1" }) },
    );
    expect(res.status).toBe(404);
  });
});

describe("GET open-play-sync route handler", () => {
  afterEach(() => setTestDependencies(null));

  it("returns full payload when no stamp is sent and short-circuits when stamp matches", async () => {
    const repo = new InMemoryRepositories({
      sessions: [session],
      players: [player],
      attendance: [{ sessionId: "ses-1", playerId: "pl-1", joinedRound: 1, leftRound: null }],
    });
    setTestDependencies({ repository: repo });

    const first = await getOpenPlaySyncRoute(
      new NextRequest("http://localhost/api/groups/grp-1/sessions/ses-1/open-play-sync"),
      { params: Promise.resolve({ groupId: "grp-1", sessionId: "ses-1" }) },
    );
    expect(first.status).toBe(200);
    const firstBody = await first.json();
    expect(firstBody.ok).toBe(true);
    expect(firstBody.unchanged).toBe(false);
    expect(firstBody.data.players).toHaveLength(1);
    expect(firstBody.stamp).toMatch(/^[a-f0-9]{64}$/);
    expect(firstBody.stamp).not.toContain("Alex");
    expect(firstBody.stamp).not.toContain("pl-1");

    const second = await getOpenPlaySyncRoute(
      new NextRequest(`http://localhost/api/groups/grp-1/sessions/ses-1/open-play-sync?stamp=${encodeURIComponent(firstBody.stamp)}`),
      { params: Promise.resolve({ groupId: "grp-1", sessionId: "ses-1" }) },
    );
    expect(second.status).toBe(200);
    const secondBody = await second.json();
    expect(secondBody).toEqual({ ok: true, unchanged: true, stamp: firstBody.stamp });
  });

  it("returns 404 for a session from another group", async () => {
    setTestDependencies({ repository: new InMemoryRepositories({ sessions: [session] }) });
    const res = await getOpenPlaySyncRoute(
      new NextRequest("http://localhost/api/groups/grp-other/sessions/ses-1/open-play-sync"),
      { params: Promise.resolve({ groupId: "grp-other", sessionId: "ses-1" }) },
    );
    expect(res.status).toBe(404);
  });
});
