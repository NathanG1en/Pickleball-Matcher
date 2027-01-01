import { describe, expect, it } from "vitest";

import type { AttendanceRecord, PlayerRecord, SessionGame, SessionGameRecord, SessionRecord } from "@/lib/domain/types";
import {
  mergeSyncedAttendance,
  mergeSyncedGames,
  mergeSyncedPlayers,
  reviveSyncData,
  type OpenPlaySyncData,
} from "@/lib/open-play/open-play-sync";

const sessionId = "ses_1";
const iso = "2026-01-01T10:05:00.000Z";
const player = (id: string): PlayerRecord => ({ id, groupId: "g", name: id, active: true, initialRating: 1200, rating: 1200, ratedGamesPlayed: 0 });
const attend = (playerId: string): AttendanceRecord => ({ sessionId, playerId, joinedRound: 1, leftRound: null });
const game = (id: string): SessionGameRecord => ({ id, sessionId, courtNumber: 1, team1Score: 11, team2Score: 3, status: "completed", completedAt: null, version: 1 });
const played = (ids: string[]): SessionGame[] => ids.map((id) => ({
  game: game(id),
  matchPlayers: [{ matchId: id, playerId: "a", team: 1 as const, ratingBefore: null, ratingAfter: null }],
}));

describe("reviveSyncData", () => {
  it("turns JSON date strings back into Dates, and a missing start into now", () => {
    const json = JSON.parse(JSON.stringify({
      session: { id: sessionId, groupId: "g", courtCount: 1, status: "active", startedAt: iso, endedAt: null, currentRoundNumber: 1, version: 1 },
      players: [], attendance: [],
      games: [{ ...played(["m1"])[0], game: { ...game("m1"), completedAt: iso } }],
    })) as OpenPlaySyncData;
    const revived = reviveSyncData(json);
    expect(revived.session.startedAt).toEqual(new Date(iso));
    expect(revived.session.endedAt).toBeNull();
    expect(revived.games[0].game.completedAt).toEqual(new Date(iso));

    const noStart = reviveSyncData({ ...json, session: { ...json.session, startedAt: null as unknown as Date } as SessionRecord });
    expect(noStart.session.startedAt).toBeInstanceOf(Date);
  });
});

describe("merging the server's copy", () => {
  it("keeps players and check-ins added here that the server doesn't have yet", () => {
    expect(mergeSyncedPlayers([player("a")], [player("a"), player("new")]).map((p) => p.id)).toEqual(["a", "new"]);
    expect(mergeSyncedAttendance([attend("a")], [attend("b"), attend("a")]).map((a) => a.playerId)).toEqual(["a", "b"]);
  });

  it("keeps only games still being saved here, after the server's", () => {
    const merged = mergeSyncedGames(played(["m1", "m2"]), played(["m1", "opt_1", "gone"]));
    expect(merged.map((g) => g.game.id)).toEqual(["m1", "m2", "opt_1"]);
    expect(merged.flatMap((g) => g.matchPlayers.map((mp) => mp.matchId))).toEqual(["m1", "m2", "opt_1"]);
  });

  it("keeps a game still being saved when the server has none yet, and returns the server's list when nothing is pending", () => {
    expect(mergeSyncedGames([], played(["opt_1"])).map((g) => g.game.id)).toEqual(["opt_1"]);
    const server = played(["m1"]);
    expect(mergeSyncedGames(server, played(["m1", "gone"]))).toBe(server);
  });
});
