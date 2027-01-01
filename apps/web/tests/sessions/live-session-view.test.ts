import { describe, expect, it } from "vitest";
import {
  buildScoreRows,
  countUnsavedScores,
  inProgressMatches,
  matchTeamNames,
  readyScores,
  sessionResultsText,
  sittingStayTogetherPlayer,
} from "@/lib/sessions/live-session-view";
import type { AttendanceRecord, RoundProposal, StartedRoundRecord } from "@/lib/domain/types";

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 23, 18, minutes));
const names = { p1: "Ana", p2: "Ben", p3: "Cy", p4: "Di" };

function round(id: string, roundNumber: number, status: "started" | "completed", matches: StartedRoundRecord["matches"]): StartedRoundRecord {
  return {
    round: { id, sessionId: "s1", roundNumber, status, seed: 1, scoreBreakdown: null, createdAt: at(0), startedAt: at(1), completedAt: null, version: 1 },
    matches,
    matchPlayers: matches.flatMap((m) => [
      { matchId: m.id, playerId: "p1", team: 1 as const, ratingBefore: null, ratingAfter: null },
      { matchId: m.id, playerId: "p2", team: 1 as const, ratingBefore: null, ratingAfter: null },
      { matchId: m.id, playerId: "p3", team: 2 as const, ratingBefore: null, ratingAfter: null },
      { matchId: m.id, playerId: "p4", team: 2 as const, ratingBefore: null, ratingAfter: null },
    ]),
    sits: [],
  } as unknown as StartedRoundRecord;
}

const match = (id: string, status: "pending" | "completed" | "cancelled", s1: number | null = null, s2: number | null = null) => ({
  id, roundId: "r", courtNumber: 1, team1Score: s1, team2Score: s2, status, completedAt: null, version: 3,
});

describe("score rows", () => {
  const live = round("r2", 2, "started", [match("m1", "pending"), match("m2", "completed", 11, 4), match("m3", "cancelled")]);
  const rows = buildScoreRows(live, names);

  it("names each team and carries the round's start", () => {
    expect(rows[0]).toMatchObject({ id: "m1", team1Names: ["Ana", "Ben"], team2Names: ["Cy", "Di"], version: 3, startedAt: at(1) });
    expect(buildScoreRows(undefined, names)).toEqual([]);
  });

  it("counts typed scores that differ from the saved ones, ignoring cancelled games", () => {
    expect(countUnsavedScores(rows, { m1: { team1: "11", team2: "" }, m2: { team1: "11", team2: "4" }, m3: { team1: "1", team2: "2" } })).toBe(1);
  });

  it("keeps only typed scores that can be saved", () => {
    expect(readyScores(rows, { m1: { team1: "11", team2: "11" }, m2: { team1: "11", team2: "6" } })).toEqual([
      { matchId: "m2", team1Score: 11, team2Score: 6, version: 3 },
    ]);
  });
});

describe("team names and games in play", () => {
  const done = round("r1", 1, "completed", [match("m0", "completed", 11, 9), match("mx", "cancelled")]);
  const live = round("r2", 2, "started", [match("m1", "pending"), match("m2", "pending")]);

  it("joins team names, or falls back when the match is unknown", () => {
    expect(matchTeamNames([done], done.matches[0], names)).toEqual({ team1: "Ana & Ben", team2: "Cy & Di" });
    expect(matchTeamNames([], done.matches[0], names)).toEqual({ team1: "Team 1", team2: "Team 2" });
  });

  it("lists pending games of started rounds that are not being saved", () => {
    expect(inProgressMatches([done, live], new Set(["m2"])).map((m) => m.id)).toEqual(["m1"]);
  });

  it("exports completed rounds as text, skipping cancelled games", () => {
    expect(sessionResultsText("Club", "Tuesday", [done, live], names)).toBe(
      "Club — Tuesday\n\nRound 1\n  Court 1: Ana & Ben (11) vs Cy & Di (9)\n",
    );
    expect(sessionResultsText(undefined, "Tuesday", [live], names)).toBe("Pickleball — Tuesday\n\nNo completed rounds yet.");
  });
});

describe("sittingStayTogetherPlayer", () => {
  const present = (ids: string[]): AttendanceRecord[] => ids.map((playerId) => ({ sessionId: "s1", playerId, joinedRound: 1, leftRound: null }));
  const proposal = (sitting: string[]) => ({ sitting } as unknown as RoundProposal);

  it("names the lone sitter whose partner is present", () => {
    expect(sittingStayTogetherPlayer(proposal(["p1"]), { stayTogetherPairs: [["p1", "p2"]] }, present(["p1", "p2"]))).toBe("p1");
  });

  it("returns null otherwise", () => {
    expect(sittingStayTogetherPlayer(proposal(["p1"]), { stayTogetherPairs: [["p1", "p2"]] }, present(["p1"]))).toBeNull();
    expect(sittingStayTogetherPlayer(proposal(["p1", "p3"]), { stayTogetherPairs: [["p1", "p2"]] }, present(["p1", "p2"]))).toBeNull();
    expect(sittingStayTogetherPlayer(null, { stayTogetherPairs: [] }, [])).toBeNull();
  });
});
