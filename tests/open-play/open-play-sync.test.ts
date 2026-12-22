import { describe, expect, it } from "vitest";

import type { AttendanceRecord, MatchRecord, PlayerRecord, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";
import {
  mergeSyncedAttendance,
  mergeSyncedGames,
  mergeSyncedPlayers,
  reviveSyncData,
  type OpenPlaySyncData,
} from "@/lib/open-play/open-play-sync";

const sessionId = "ses_1";
const iso = "2026-01-01T10:05:00.000Z";
const breakdown = { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 };
const player = (id: string): PlayerRecord => ({ id, groupId: "g", name: id, active: true, initialRating: 1200, rating: 1200, ratedGamesPlayed: 0 });
const attend = (playerId: string): AttendanceRecord => ({ sessionId, playerId, joinedRound: 1, leftRound: null });
const game = (id: string): MatchRecord => ({ id, roundId: "r1", courtNumber: 1, team1Score: 11, team2Score: 3, status: "completed", completedAt: null, version: 1 });
const round = (id: string, matchIds: string[]): StartedRoundRecord => ({
  round: { id, sessionId, roundNumber: 1, status: "started", seed: 1, scoreBreakdown: breakdown, createdAt: new Date(iso), startedAt: new Date(iso), completedAt: null, version: 1 },
  matches: matchIds.map(game),
  matchPlayers: matchIds.map((matchId) => ({ matchId, playerId: "a", team: 1 as const, ratingBefore: null, ratingAfter: null })),
  sits: [],
});

describe("reviveSyncData", () => {
  it("turns JSON date strings back into Dates, and a missing start into now", () => {
    const json = JSON.parse(JSON.stringify({
      session: { id: sessionId, groupId: "g", courtCount: 1, status: "active", startedAt: iso, endedAt: null, currentRoundNumber: 1, version: 1 },
      players: [], attendance: [],
      startedRounds: [{ ...round("r1", ["m1"]), matches: [{ ...game("m1"), completedAt: iso }] }],
    })) as OpenPlaySyncData;
    const revived = reviveSyncData(json);
    expect(revived.session.startedAt).toEqual(new Date(iso));
    expect(revived.session.endedAt).toBeNull();
    expect(revived.startedRounds[0].round.startedAt).toEqual(new Date(iso));
    expect(revived.startedRounds[0].round.completedAt).toBeNull();
    expect(revived.startedRounds[0].matches[0].completedAt).toEqual(new Date(iso));

    const noStart = reviveSyncData({ ...json, session: { ...json.session, startedAt: null as unknown as Date } as SessionRecord });
    expect(noStart.session.startedAt).toBeInstanceOf(Date);
  });
});

describe("merging the server's copy", () => {
  it("keeps players and check-ins added here that the server doesn't have yet", () => {
    expect(mergeSyncedPlayers([player("a")], [player("a"), player("new")]).map((p) => p.id)).toEqual(["a", "new"]);
    expect(mergeSyncedAttendance([attend("a")], [attend("b"), attend("a")]).map((a) => a.playerId)).toEqual(["a", "b"]);
  });

  it("keeps only games still being saved here, in the first round", () => {
    const local = [round("r1", ["m1", "opt_1", "gone"])];
    const server = [round("r1", ["m1"]), round("r2", ["m2"])];
    const merged = mergeSyncedGames(server, local);
    expect(merged[0].matches.map((m) => m.id)).toEqual(["m1", "opt_1"]);
    expect(merged[0].matchPlayers.map((mp) => mp.matchId)).toEqual(["m1", "opt_1"]);
    expect(merged[1]).toBe(server[1]);
  });

  it("takes the server's empty rounds even with games still being saved here", () => {
    const server: StartedRoundRecord[] = [];
    expect(mergeSyncedGames(server, [round("r1", ["opt_1"])])).toBe(server);
  });
});
