import { describe, expect, it } from "vitest";

import {
  benchLineupPlayer,
  copyLineup,
  countLineupChanges,
  lineupDiffers,
  lineupErrors,
  moveLineupPlayerToTeam,
  swapLineupPlayers,
  type Lineup,
} from "@/lib/rounds/lineup-editing";

const proposal: Lineup = {
  courts: [
    { courtNumber: 1, team1: ["a", "b"], team2: ["c", "d"] },
    { courtNumber: 2, team1: ["e"], team2: ["f"] },
  ],
  sitting: ["g", "h"],
};

describe("lineup editing (#291)", () => {
  it("copies the proposal without sharing arrays", () => {
    const copy = copyLineup(proposal.courts, proposal.sitting);
    expect(copy).toEqual(proposal);
    expect(copy.courts[0].team1).not.toBe(proposal.courts[0].team1);
    expect(copy.sitting).not.toBe(proposal.sitting);
  });

  it("swaps two players on courts, across courts and teams", () => {
    expect(swapLineupPlayers(proposal, "a", "f").courts).toEqual([
      { courtNumber: 1, team1: ["f", "b"], team2: ["c", "d"] },
      { courtNumber: 2, team1: ["e"], team2: ["a"] },
    ]);
    expect(swapLineupPlayers(proposal, "b", "c").courts[0]).toEqual({ courtNumber: 1, team1: ["a", "c"], team2: ["b", "d"] });
  });

  it("swaps a court player with a sitting player in either order", () => {
    const courtFirst = swapLineupPlayers(proposal, "d", "h");
    expect(courtFirst.courts[0].team2).toEqual(["c", "h"]);
    expect(courtFirst.sitting).toEqual(["g", "d"]);
    const sittingFirst = swapLineupPlayers(proposal, "g", "e");
    expect(sittingFirst.courts[1].team1).toEqual(["g"]);
    expect(sittingFirst.sitting).toEqual(["e", "h"]);
  });

  it("swaps two sitting players' places and ignores a swap with oneself or a stranger", () => {
    expect(swapLineupPlayers(proposal, "g", "h").sitting).toEqual(["h", "g"]);
    expect(swapLineupPlayers(proposal, "a", "a")).toBe(proposal);
    expect(swapLineupPlayers(proposal, "a", "zz")).toBe(proposal);
  });

  it("benches a court player at the end of the sitting pool, once", () => {
    const benched = benchLineupPlayer(proposal, "b");
    expect(benched.courts[0].team1).toEqual(["a"]);
    expect(benched.sitting).toEqual(["g", "h", "b"]);
    expect(benchLineupPlayer(proposal, "g")).toBe(proposal);
  });

  it("moves a player into an open team slot and leaves a full team alone", () => {
    const moved = moveLineupPlayerToTeam(proposal, "g", 2, 1);
    expect(moved.courts[1]).toEqual({ courtNumber: 2, team1: ["e", "g"], team2: ["f"] });
    expect(moved.sitting).toEqual(["h"]);
    const fromCourt = moveLineupPlayerToTeam(proposal, "a", 2, 2);
    expect(fromCourt.courts[0].team1).toEqual(["b"]);
    expect(fromCourt.courts[1].team2).toEqual(["f", "a"]);
    // A full team takes no one; the player still leaves where they were.
    const full = moveLineupPlayerToTeam(proposal, "g", 1, 1);
    expect(full.courts[0].team1).toEqual(["a", "b"]);
    expect(full.sitting).toEqual(["h"]);
  });

  it("tells whether the lineup changed, ignoring the sitting order", () => {
    expect(lineupDiffers(proposal, copyLineup(proposal.courts, proposal.sitting))).toBe(false);
    expect(lineupDiffers(proposal, { ...proposal, sitting: ["h", "g"] })).toBe(false);
    expect(lineupDiffers(proposal, swapLineupPlayers(proposal, "a", "b"))).toBe(true);
    expect(lineupDiffers(proposal, { ...proposal, courts: proposal.courts.slice(0, 1) })).toBe(true);
  });

  it("counts players standing somewhere new", () => {
    expect(countLineupChanges(proposal, proposal)).toBe(0);
    expect(countLineupChanges(proposal, swapLineupPlayers(proposal, "a", "h"))).toBe(2);
    expect(countLineupChanges(proposal, swapLineupPlayers(proposal, "b", "c"))).toBe(2);
    expect(countLineupChanges(proposal, { ...proposal, courts: [...proposal.courts, { courtNumber: 3, team1: ["x"], team2: ["y"] }] })).toBe(2);
  });

  it("flags courts that are not 1v1, 2v2 or 2v1, skipping empty ones", () => {
    expect(lineupErrors([
      { courtNumber: 1, team1: [], team2: [] },
      { courtNumber: 2, team1: ["a", "b"], team2: ["c"] },
      { courtNumber: 3, team1: ["a"], team2: [] },
      { courtNumber: 4, team1: ["a", "b"], team2: ["c", "d", "e"] },
    ])).toEqual(["Court 3 must be 1v1, 2v2, or 2v1.", "Court 4 must be 1v1, 2v2, or 2v1."]);
  });
});
