import { describe, expect, it } from "vitest";

import type { CourtPollDetails } from "@/lib/polls/types";
import type { SessionGame, SessionRecord } from "@/lib/domain/types";
import {
  endedWithinHours,
  latestCompletedSession,
  liveSessionWarning,
  openPlayGamesAsOneGroup,
  pollsVisibleTo,
  summarizePastSession,
  teamNames,
  viewerCourtNumber,
} from "@/lib/groups/dashboard-view";

const at = (hour: number) => new Date(Date.UTC(2026, 9, 10, hour));
const session = (id: string, overrides: Partial<SessionRecord> = {}): SessionRecord => ({
  id, groupId: "g", courtCount: 2, status: "completed", currentRoundNumber: 2, startedAt: at(1), endedAt: at(3), version: 1, ...overrides,
});
const games: SessionGame[] = [
  { game: { id: "m1", sessionId: "op", courtNumber: 1, team1Score: 11, team2Score: 4, status: "completed", completedAt: at(2), version: 1 }, matchPlayers: [
    { matchId: "m1", playerId: "p1", team: 1, ratingBefore: null, ratingAfter: null },
    { matchId: "m1", playerId: "p2", team: 2, ratingBefore: null, ratingAfter: null },
  ] },
  { game: { id: "m2", sessionId: "op", courtNumber: 2, team1Score: null, team2Score: null, status: "cancelled", completedAt: null, version: 1 }, matchPlayers: [] },
];
const names = { p1: "Alice" };

describe("group dashboard view (#291)", () => {
  it("shows open play games as one group without sits", () => {
    const [group] = openPlayGamesAsOneGroup(session("op", { type: "open_play" }), games);
    expect(group.round).toEqual({ id: "op", roundNumber: 1, status: "completed", startedAt: at(1), completedAt: at(3) });
    expect(group.matches.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(group.sits).toEqual([]);
    expect(openPlayGamesAsOneGroup(session("op", { status: "active" }), [])[0].round.status).toBe("started");
  });

  it("summarizes a past session, dropping cancelled games and naming players", () => {
    const summary = summarizePastSession(session("op", { type: "open_play", name: "Drop-in" }), openPlayGamesAsOneGroup(session("op", { type: "open_play" }), games), names);
    expect(summary).toMatchObject({ id: "op", type: "open_play", name: "Drop-in", totalGames: 1, startedAt: at(1).toISOString(), endedAt: at(3).toISOString() });
    expect(summary.rounds[0].matches).toEqual([{
      id: "m1", courtNumber: 1, team1Names: ["Alice"], team2Names: ["p2"], team1PlayerIds: ["p1"], team2PlayerIds: ["p2"],
      team1Score: 11, team2Score: 4, status: "completed", completedAt: at(2).toISOString(),
    }]);
    expect(summarizePastSession(session("r", { endedAt: null }), [], names)).toMatchObject({ type: "regular", name: null, endedAt: null, totalGames: 0 });
  });

  it("finds the latest completed session and whether it ended recently", () => {
    const sessions = [session("a", { endedAt: at(3) }), session("b", { endedAt: at(5) }), session("c", { status: "active", endedAt: null })];
    expect(latestCompletedSession(sessions)?.id).toBe("b");
    expect(endedWithinHours(at(5), 12, at(16).getTime())).toBe(true);
    expect(endedWithinHours(at(5), 12, at(17).getTime())).toBe(false);
    expect(endedWithinHours(null, 12, at(5).getTime())).toBe(false);
  });

  it("names teams and the viewer's court, and warns about a running session", () => {
    const players = games[0].matchPlayers;
    expect(teamNames(players, "m1", 2, names)).toEqual(["p2"]);
    expect(viewerCourtNumber([games[0].game], players, "p2")).toBe(1);
    expect(viewerCourtNumber([games[0].game], players, null)).toBeUndefined();
    expect(liveSessionWarning(true, 1)).toBe("A session is running and you're playing on Court 1 right now.");
    expect(liveSessionWarning(true, undefined)).toBe("A session is running right now.");
    expect(liveSessionWarning(false, 1)).toBeNull();
  });

  it("shows organizers every poll and others their drafts and polls they are asked in", () => {
    const poll = (id: string, status: string, createdBy: string, audience: string[]) =>
      ({ poll: { id, status, createdByAccountId: createdBy }, audience: audience.map((accountId) => ({ accountId })) }) as unknown as CourtPollDetails;
    const polls = [poll("d1", "draft", "acc_me", []), poll("d2", "draft", "acc_x", []), poll("o1", "open", "acc_x", ["acc_me"]), poll("o2", "open", "acc_x", [])];
    expect(pollsVisibleTo(polls, { isOrganizer: true, accountId: null }).map((p) => p.poll.id)).toEqual(["d1", "d2", "o1", "o2"]);
    expect(pollsVisibleTo(polls, { isOrganizer: false, accountId: "acc_me" }).map((p) => p.poll.id)).toEqual(["d1", "o1"]);
    expect(pollsVisibleTo(polls, { isOrganizer: false, accountId: null })).toEqual([]);
  });
});
