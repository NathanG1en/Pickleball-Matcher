import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import * as actionContext from "@/app/actions/action-context";
import { GET as liveStampGET } from "@/app/api/groups/[groupId]/sessions/[sessionId]/live-stamp/route";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { setTestDependencies } from "@/lib/server/dependencies";
import { buildSessionLiveStamp, liveStampDigest } from "@/lib/sessions/live-stamp";
import {
  liveSessionPollStep,
  reviveLiveSessionSnapshot,
  type LiveSessionSnapshot,
} from "@/lib/sessions/live-session-snapshot";
import type { SessionRecord, StartedRoundRecord } from "@/lib/domain/types";

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return { ...actual, getActivePlayerAccountId: vi.fn(), getActiveGuestPlayerId: vi.fn() };
});

const at = new Date("2026-12-20T18:00:00.000Z");
const session = (overrides: Partial<SessionRecord> = {}): SessionRecord => ({
  id: "ses_1", groupId: "grp_1", courtCount: 1, status: "active", currentRoundNumber: 1,
  startedAt: at, endedAt: null, version: 3, type: "regular", ...overrides,
});
const startedRound: StartedRoundRecord = {
  round: {
    id: "rnd_1", sessionId: "ses_1", roundNumber: 1, status: "started", seed: 7,
    scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
    createdAt: at, startedAt: at, completedAt: null, version: 1,
  },
  matches: [{ id: "mat_1", roundId: "rnd_1", courtNumber: 1, status: "pending", team1Score: null, team2Score: null, completedAt: null, version: 1 }],
  matchPlayers: [],
  sits: [],
};
const snapshot = (overrides: Partial<LiveSessionSnapshot> = {}): LiveSessionSnapshot => ({
  session: session(),
  players: [],
  attendance: [{ sessionId: "ses_1", playerId: "ply_member", joinedRound: 1, leftRound: null }],
  startedRounds: [startedRound],
  ...overrides,
});
/** What the browser gets back from JSON: every Date as a string. */
const overTheWire = (value: LiveSessionSnapshot): LiveSessionSnapshot => JSON.parse(JSON.stringify(value));

describe("reviveLiveSessionSnapshot", () => {
  it("turns the payload's date strings back into the Dates the page render has", () => {
    const original = snapshot({
      session: session({ endedAt: new Date("2026-12-20T20:00:00.000Z") }),
      attendance: [{ sessionId: "ses_1", playerId: "ply_member", joinedRound: 1, leftRound: 2, joinedAt: at, leftAt: null }],
      startedRounds: [{
        ...startedRound,
        round: { ...startedRound.round, status: "completed", completedAt: at },
        matches: [{ ...startedRound.matches[0], status: "completed", team1Score: 11, team2Score: 7, completedAt: at }],
      }],
    });
    expect(reviveLiveSessionSnapshot(overTheWire(original))).toEqual(original);
  });

  it("leaves optional dates absent when the server left them out", () => {
    const revived = reviveLiveSessionSnapshot(overTheWire(snapshot()));
    expect("recordedAt" in revived.session).toBe(false);
    expect("joinedAt" in revived.attendance[0]).toBe(false);
    expect(revived.session.endedAt).toBeNull();
    expect(revived.startedRounds[0].round.completedAt).toBeNull();
  });
});

describe("liveSessionPollStep", () => {
  const shown = { stamp: "same", status: "active" as const };

  it("does nothing when the stamp matches the screen", () => {
    expect(liveSessionPollStep(shown, { stamp: "same" })).toEqual({ kind: "unchanged" });
  });

  it("applies a snapshot in place while the session goes on", () => {
    const step = liveSessionPollStep(shown, { stamp: "new", snapshot: overTheWire(snapshot()) });
    expect(step).toEqual({ kind: "apply", snapshot: snapshot(), refresh: false });
  });

  it("refreshes once the session ends, for the completed view's data", () => {
    const ended = snapshot({ session: session({ status: "completed", endedAt: at }) });
    const step = liveSessionPollStep(shown, { stamp: "new", snapshot: overTheWire(ended) });
    expect(step).toMatchObject({ kind: "apply", refresh: true });
  });

  it("falls back to refreshing when a change arrives without a snapshot", () => {
    expect(liveSessionPollStep(shown, { stamp: "new" })).toEqual({ kind: "refresh" });
  });
});

describe("liveStampDigest", () => {
  it("is short, stable, and tells a changed stamp apart", () => {
    const stamp = buildSessionLiveStamp(session(), [startedRound]);
    expect(liveStampDigest(stamp)).toBe(liveStampDigest(stamp));
    expect(liveStampDigest(stamp)).not.toBe(liveStampDigest(`${stamp}x`));
    expect(liveStampDigest(stamp.repeat(200)).length).toBeLessThanOrEqual(11);
  });
});

describe("live-stamp poll sends a snapshot only for a stale stamp (#233)", () => {
  const player = (id: string, accountId: string | null, active = true) => ({
    id, groupId: "grp_1", name: id, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active, accountId,
  });
  const params = { params: Promise.resolve({ groupId: "grp_1", sessionId: "ses_1" }) };
  const poll = (stamp?: string) => liveStampGET(
    new NextRequest(`http://localhost/api/groups/grp_1/sessions/ses_1/live-stamp${stamp === undefined ? "" : `?stamp=${stamp}`}`),
    params,
  );
  let repo: InMemoryRepositories;

  beforeEach(() => {
    repo = new InMemoryRepositories({
      groups: [{ id: "grp_1", name: "Live Group", createdAt: at, ownerAccountId: "acc_host" }],
      players: [player("ply_member", "acc_member"), player("ply_left", "acc_left", false)],
      sessions: [session({ currentRoundNumber: 0 })],
      attendance: [{ sessionId: "ses_1", playerId: "ply_member", joinedRound: 1, leftRound: null }],
    });
    setTestDependencies({ repository: repo });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_member");
    vi.mocked(actionContext.getActiveGuestPlayerId).mockResolvedValue(null);
  });
  afterEach(() => setTestDependencies(null));

  it("answers with the stamp alone when none is sent, as older screens expect", async () => {
    const body = await (await poll()).json();
    expect(body).toEqual({ ok: true, data: { stamp: "active|0|3|" } });
  });

  it("answers with the stamp alone when the screen is current", async () => {
    const body = await (await poll(liveStampDigest("active|0|3|"))).json();
    expect(body).toEqual({ ok: true, data: { stamp: "active|0|3|" } });
  });

  it("sends what the page would load when the screen is behind", async () => {
    const body = await (await poll(liveStampDigest("active|0|2|"))).json();
    expect(body.data.stamp).toBe("active|0|3|");
    const sent = reviveLiveSessionSnapshot(body.data.snapshot);
    expect(sent.session).toEqual(await repo.getSession("ses_1"));
    expect(sent.players).toEqual(await repo.listPlayers("grp_1", { includeInactive: true }));
    expect(sent.players.map((p) => p.id)).toContain("ply_left");
    expect(sent.attendance).toEqual(await repo.listAttendance("ses_1"));
    expect(sent.startedRounds).toEqual([]);
  });

  it("sends nothing to someone who may not open the session, whatever stamp they send", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("acc_stranger");
    const response = await poll(liveStampDigest("stale"));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ ok: false, error: "Session not found." });
  });
});
