import { describe, expect, it } from "vitest";

import type { CourtChoice } from "@/lib/matchmaking/court-rebalance";
import {
  addCourt,
  courtCapacity,
  isCourtChoiceCurrent,
  isCourtSetupChanged,
  maxCourtsFor,
  removeCourt,
  resizeCourt,
  sessionCourtSizes,
  type CourtSize,
} from "@/lib/sessions/court-config";

const choice = (courtCount: number, courts: CourtSize[]): CourtChoice => ({
  id: "doubles_rotate", title: "", badge: "", courtCount, courts, capacity: courts.reduce((a, b) => a + b, 0),
} as CourtChoice);

describe("maxCourtsFor", () => {
  it.each([[0, 1], [1, 1], [3, 1], [4, 2], [9, 4], [64, 32], [100, 32]])("%i present allows %i courts", (present, max) => {
    expect(maxCourtsFor(present)).toBe(max);
  });
});

describe("sessionCourtSizes", () => {
  it("copies the saved sizes when they match the court count", () => {
    const saved: CourtSize[] = [4, 3];
    const sizes = sessionCourtSizes({ courtCount: 2, courtPlayerCounts: saved });
    expect(sizes).toEqual([4, 3]);
    expect(sizes).not.toBe(saved);
  });

  it("uses doubles on every court when sizes are missing or don't match", () => {
    expect(sessionCourtSizes({ courtCount: 3 })).toEqual([4, 4, 4]);
    expect(sessionCourtSizes({ courtCount: 2, courtPlayerCounts: [3] })).toEqual([4, 4]);
  });
});

describe("courtCapacity", () => {
  it("counts only the active courts", () => {
    expect(courtCapacity({ courts: 2, sizes: [4, 3, 2] })).toBe(7);
    expect(courtCapacity({ courts: 0, sizes: [4] })).toBe(0);
  });
});

describe("removeCourt", () => {
  it("drops the last court and its size", () => {
    expect(removeCourt({ courts: 3, sizes: [4, 3, 2] })).toEqual({ courts: 2, sizes: [4, 3] });
  });

  it("stops at one court", () => {
    expect(removeCourt({ courts: 1, sizes: [4] })).toBeNull();
  });
});

describe("addCourt", () => {
  it("sizes the new court for the players not yet on a court", () => {
    expect(addCourt({ courts: 1, sizes: [4] }, 9)).toEqual({ courts: 2, sizes: [4, 4] });
    expect(addCourt({ courts: 1, sizes: [4] }, 7)).toEqual({ courts: 2, sizes: [4, 3] });
    expect(addCourt({ courts: 2, sizes: [4, 4] }, 10)).toEqual({ courts: 3, sizes: [4, 4, 2] });
  });

  it("drops sizes beyond the active courts before adding", () => {
    expect(addCourt({ courts: 1, sizes: [4, 3, 3] }, 12)).toEqual({ courts: 2, sizes: [4, 4] });
  });

  it("refuses a court the present players can't fill", () => {
    expect(addCourt({ courts: 2, sizes: [4, 4] }, 5)).toBeNull();
    expect(addCourt({ courts: 1, sizes: [4] }, 3)).toBeNull();
  });
});

describe("resizeCourt", () => {
  it("changes one court and leaves the setup it was given alone", () => {
    const setup = { courts: 2, sizes: [4, 4] as CourtSize[] };
    expect(resizeCourt(setup, 1, 2)).toEqual({ courts: 2, sizes: [4, 2] });
    expect(setup.sizes).toEqual([4, 4]);
  });
});

describe("isCourtChoiceCurrent", () => {
  it("matches only the same count and sizes on the active courts", () => {
    const setup = { courts: 2, sizes: [4, 3, 2] as CourtSize[] };
    expect(isCourtChoiceCurrent(choice(2, [4, 3]), setup)).toBe(true);
    expect(isCourtChoiceCurrent(choice(2, [3, 4]), setup)).toBe(false);
    expect(isCourtChoiceCurrent(choice(3, [4, 3, 2]), setup)).toBe(false);
  });
});

describe("isCourtSetupChanged", () => {
  it("compares the court count and each size, reading missing sizes as doubles", () => {
    expect(isCourtSetupChanged({ courts: 2, sizes: [4, 4] }, { courtCount: 2 })).toBe(false);
    expect(isCourtSetupChanged({ courts: 2, sizes: [4] }, { courtCount: 2 })).toBe(false);
    expect(isCourtSetupChanged({ courts: 2, sizes: [4, 3] }, { courtCount: 2, courtPlayerCounts: [4, 3] })).toBe(false);
    expect(isCourtSetupChanged({ courts: 2, sizes: [4, 4] }, { courtCount: 2, courtPlayerCounts: [4, 3] })).toBe(true);
    expect(isCourtSetupChanged({ courts: 3, sizes: [4, 4, 4] }, { courtCount: 2 })).toBe(true);
  });
});
