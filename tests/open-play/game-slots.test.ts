import { describe, expect, it } from "vitest";

import type { PlayerRecord } from "@/lib/domain/types";
import {
  EMPTY_SLOTS,
  assignSlot,
  canRotatePartners,
  editFormatSlots,
  editValuesFor,
  editablePlayers,
  formatSlots,
  isSelectedElsewhere,
  pickWinnerScores,
  rotatePartners,
  scoreWinners,
  slotOptions,
  withoutPlayer,
  type GameSlots,
} from "@/lib/open-play/game-slots";

const player = (id: string, name: string): PlayerRecord => ({ id, groupId: "g", name, active: true, initialRating: 1200, rating: 1200, ratedGamesPlayed: 0 });
const full: GameSlots = { t1p1: "a", t1p2: "b", t2p1: "c", t2p2: "d" };

describe("slot picking", () => {
  it("counts a hidden second slot only while that side has two players", () => {
    expect(isSelectedElsewhere(full, true, true, "d", "t1p1")).toBe(true);
    expect(isSelectedElsewhere(full, true, false, "d", "t1p1")).toBe(false);
    expect(isSelectedElsewhere(full, true, true, "a", "t1p1")).toBe(false);
    expect(isSelectedElsewhere(full, true, true, "", "t1p1")).toBe(false);
  });

  it("moves a player into a slot, emptying any other slot they held", () => {
    expect(assignSlot(full, "t2p2", "a")).toEqual({ t1p1: "", t1p2: "b", t2p1: "c", t2p2: "a" });
    expect(assignSlot(full, "t1p2", "")).toEqual({ ...full, t1p2: "" });
    expect(withoutPlayer({ ...full, t2p2: "a" }, "a")).toEqual({ t1p1: "", t1p2: "b", t2p1: "c", t2p2: "" });
  });

  it("lists every player for a slot, marking those picked elsewhere", () => {
    const options = slotOptions([player("a", "Ann"), player("z", "Zed")], full, true, true, "t2p1");
    expect(options).toEqual([
      { id: "a", name: "Ann", selectedElsewhere: true },
      { id: "z", name: "Zed", selectedElsewhere: false },
    ]);
  });

  it("uses the right slots for each format", () => {
    expect(formatSlots("doubles")).toEqual({ hasT1P2: true, hasT2P2: true });
    expect(formatSlots("singles")).toEqual({ hasT1P2: false, hasT2P2: false });
    expect(formatSlots("2v1")).toEqual({ hasT1P2: true, hasT2P2: false });
    expect(editFormatSlots("2v1", 1)).toEqual({ hasT1P2: false, hasT2P2: true });
    expect(editFormatSlots("2v1", 2)).toEqual({ hasT1P2: true, hasT2P2: false });
  });
});

describe("scores", () => {
  it("calls the winner from one score of 11 or more, or the higher of two", () => {
    expect(scoreWinners("11", "")).toEqual({ isT1Winner: true, isT2Winner: false });
    expect(scoreWinners("9", "")).toEqual({ isT1Winner: false, isT2Winner: false });
    expect(scoreWinners("7", "11")).toEqual({ isT1Winner: false, isT2Winner: true });
    expect(scoreWinners("8", "8")).toEqual({ isT1Winner: false, isT2Winner: false });
    expect(scoreWinners("", "")).toEqual({ isT1Winner: false, isT2Winner: false });
  });

  it("gives the winner 11 and clears the other side only if it also had 11 or more", () => {
    expect(pickWinnerScores(1, "", "13")).toEqual({ t1Score: "11", t2Score: "" });
    expect(pickWinnerScores(1, "", "6")).toEqual({ t1Score: "11", t2Score: "6" });
    expect(pickWinnerScores(2, "11", "")).toEqual({ t1Score: "", t2Score: "11" });
    expect(pickWinnerScores(2, "4", "")).toEqual({ t1Score: "4", t2Score: "11" });
  });
});

describe("rotatePartners", () => {
  const lastDoubles = { matchType: "doubles" as const, team1PlayerIds: ["a", "b"], team2PlayerIds: ["c", "d"] };

  it("cycles the first player's partner through the other three and back", () => {
    const first = rotatePartners(full, null, null, null)!;
    expect(first.slots).toEqual({ t1p1: "a", t1p2: "c", t2p1: "b", t2p2: "d" });
    expect(first.base).toEqual(["a", "b", "c", "d"]);
    const second = rotatePartners(first.slots, first.base, null, null)!;
    expect(second.slots).toEqual({ t1p1: "a", t1p2: "d", t2p1: "b", t2p2: "c" });
    expect(second.base).toBe(first.base);
    expect(rotatePartners(second.slots, second.base, null, null)!.slots).toEqual(full);
  });

  it("keeps the viewer first when they're one of the four", () => {
    const rotated = rotatePartners(full, null, null, "c")!;
    expect(rotated.base).toEqual(["c", "a", "b", "d"]);
    // c's current partner is d, the fourth player, so the cycle wraps back to c with a.
    expect(rotated.slots).toEqual({ t1p1: "c", t1p2: "a", t2p1: "b", t2p2: "d" });
  });

  it("starts a new cycle when the four players change", () => {
    const rotated = rotatePartners({ ...full, t2p2: "e" }, ["a", "b", "c", "d"], null, null)!;
    expect(rotated.base).toEqual(["a", "b", "c", "e"]);
  });

  it("falls back to the last doubles game recorded here, and needs four players", () => {
    expect(canRotatePartners(EMPTY_SLOTS, lastDoubles)).toBe(true);
    expect(rotatePartners(EMPTY_SLOTS, null, lastDoubles, null)!.slots).toEqual({ t1p1: "a", t1p2: "c", t2p1: "b", t2p2: "d" });
    const singles = { matchType: "singles" as const, team1PlayerIds: ["a"], team2PlayerIds: ["b"] };
    expect(canRotatePartners({ ...full, t2p2: "" }, singles)).toBe(false);
    expect(rotatePartners({ ...full, t2p2: "" }, null, singles, null)).toBeNull();
  });
});

describe("editing a recorded game", () => {
  it("reads the format from the side sizes", () => {
    const scores = { team1Score: 11, team2Score: 4 };
    expect(editValuesFor({ team1PlayerIds: ["a"], team2PlayerIds: ["b"], ...scores })).toMatchObject({ matchType: "singles", soloTeam: 2 });
    expect(editValuesFor({ team1PlayerIds: ["a"], team2PlayerIds: ["b", "c"], ...scores })).toMatchObject({ matchType: "2v1", soloTeam: 1 });
    expect(editValuesFor({ team1PlayerIds: ["a", "b"], team2PlayerIds: ["c"], ...scores })).toMatchObject({ matchType: "2v1", soloTeam: 2 });
    expect(editValuesFor({ team1PlayerIds: ["a", "b"], team2PlayerIds: ["c", "d"], team1Score: null, team2Score: 3 })).toEqual({
      matchType: "doubles", soloTeam: 2, slots: full, t1Score: "", t2Score: "3",
    });
  });

  it("offers players who have left but are in the game, sorted by name", () => {
    const ann = player("a", "ann"); const bea = player("b", "Bea"); const cal = player("c", "Cal");
    const map = new Map([ann, bea, cal].map((p) => [p.id, p]));
    const checkedIn = [cal, ann];
    expect(editablePlayers(checkedIn, undefined, map)).toBe(checkedIn);
    expect(editablePlayers(checkedIn, { team1PlayerIds: ["a", "b"], team2PlayerIds: ["c", "gone"] }, map).map((p) => p.id)).toEqual(["a", "b", "c"]);
  });
});
