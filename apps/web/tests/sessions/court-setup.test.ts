import { describe, expect, it } from "vitest";

import { fitCourtsToPlayers, removeSetupCourt, spreadPlayers } from "@/lib/sessions/court-config";

describe("court setup before a session starts", () => {
  it("adds courts when two or more players have no spot", () => {
    expect(fitCourtsToPlayers({ courts: 1, sizes: [4] }, 5)).toEqual({ courts: 1, sizes: [4] });
    expect(fitCourtsToPlayers({ courts: 1, sizes: [4] }, 6)).toEqual({ courts: 2, sizes: [4, 2] });
    expect(fitCourtsToPlayers({ courts: 1, sizes: [4] }, 12)).toEqual({ courts: 3, sizes: [4, 4, 4] });
  });

  it("drops courts the players can no longer fill, and keeps at least one", () => {
    expect(fitCourtsToPlayers({ courts: 3, sizes: [4, 4, 4] }, 5)).toEqual({ courts: 2, sizes: [4, 4] });
    expect(fitCourtsToPlayers({ courts: 2, sizes: [4, 2] }, 0)).toEqual({ courts: 1, sizes: [4] });
  });

  it("leaves at least two players for every later court", () => {
    expect(spreadPlayers(7, 3)).toEqual([3, 2, 2]);
    expect(spreadPlayers(9, 2)).toEqual([4, 4]);
  });

  it("turns the remaining courts into doubles when the players fill them", () => {
    expect(removeSetupCourt({ courts: 3, sizes: [4, 3, 2] }, 9)).toEqual({ courts: 2, sizes: [4, 4] });
    expect(removeSetupCourt({ courts: 2, sizes: [3, 2] }, 3)).toEqual({ courts: 1, sizes: [3] });
    expect(removeSetupCourt({ courts: 1, sizes: [3] }, 3)).toEqual({ courts: 1, sizes: [3] });
  });
});
