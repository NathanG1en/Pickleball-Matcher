import { describe, expect, it } from "vitest";
import { canViewRecap, RECAP_PREVIEW_USERNAMES } from "@/lib/recap/access";
import {
  clampRecapPage,
  getRecapLeafState,
  getRecapSegmentFill,
  isRecapHoldGesture,
  RECAP_HOLD_THRESHOLD_MS,
  RECAP_PAGE_DURATION_MS,
} from "@/lib/recap/book";
import { loadRecapChemistryPartner } from "@/lib/recap/recap-data";
import { formatSynergyPercent, toSynergyPercent } from "@/lib/synergy/display";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

const account = (id: string, username: string, name: string) => ({
  id,
  username,
  name,
  isPublic: true,
  passwordHash: "hash",
  skillLevel: "intermediate" as const,
  initialRating: 1000,
  createdAt: new Date(),
});

describe("recap access gate", () => {
  it("allows every preview username, case-insensitively", () => {
    for (const username of RECAP_PREVIEW_USERNAMES) {
      expect(canViewRecap(username)).toBe(true);
      expect(canViewRecap(username.toUpperCase())).toBe(true);
    }
  });

  it("rejects anyone else and missing usernames", () => {
    expect(canViewRecap("dink_dynamo_42")).toBe(false);
    expect(canViewRecap("")).toBe(false);
    expect(canViewRecap(null)).toBe(false);
    expect(canViewRecap(undefined)).toBe(false);
  });
});

describe("recap book leaves", () => {
  it("flips leaves before the current page and keeps the newest turned leaf on top", () => {
    expect(getRecapLeafState(0, 0, 3)).toEqual({ flipped: false, zIndex: 3 });
    expect(getRecapLeafState(1, 0, 3)).toEqual({ flipped: false, zIndex: 2 });
    expect(getRecapLeafState(0, 2, 3)).toEqual({ flipped: true, zIndex: 3 });
    expect(getRecapLeafState(1, 2, 3)).toEqual({ flipped: true, zIndex: 4 });
    expect(getRecapLeafState(2, 2, 3)).toEqual({ flipped: false, zIndex: 1 });
  });

  it("keeps the page inside the book", () => {
    expect(clampRecapPage(-1, 3)).toBe(0);
    expect(clampRecapPage(1, 3)).toBe(1);
    expect(clampRecapPage(5, 3)).toBe(2);
  });

  it("computes story-style segment fill across past, current, and upcoming pages", () => {
    expect(RECAP_PAGE_DURATION_MS).toBeGreaterThan(0);
    expect(getRecapSegmentFill(0, 1, 0.4)).toBe(1);
    expect(getRecapSegmentFill(1, 1, 0.4)).toBe(0.4);
    expect(getRecapSegmentFill(2, 1, 0.4)).toBe(0);
    expect(getRecapSegmentFill(1, 1, -0.5)).toBe(0);
    expect(getRecapSegmentFill(1, 1, 1.5)).toBe(1);
  });

  it("distinguishes a quick tap/click from a press-and-hold", () => {
    expect(isRecapHoldGesture(null)).toBe(false);
    expect(isRecapHoldGesture(50)).toBe(false);
    expect(isRecapHoldGesture(RECAP_HOLD_THRESHOLD_MS)).toBe(true);
    expect(isRecapHoldGesture(RECAP_HOLD_THRESHOLD_MS + 250)).toBe(true);
  });
});

describe("synergy display", () => {
  it("matches the profile's percent formatting for legacy fractions and current indexes", () => {
    expect(toSynergyPercent(0.8)).toBe(80);
    expect(toSynergyPercent(12)).toBe(12);
    expect(toSynergyPercent(-0.25)).toBe(-25);
    expect(toSynergyPercent(0)).toBe(0);
    expect(formatSynergyPercent(12)).toBe("+12%");
    expect(formatSynergyPercent(-4)).toBe("-4%");
    expect(formatSynergyPercent(0)).toBe("0%");
  });
});

describe("loadRecapChemistryPartner", () => {
  it("returns the highest-chemistry partner with their profile details", async () => {
    const repository = new InMemoryRepositories({
      playerAccounts: [
        account("usr_a", "kitchen_queen", "Robin"),
        { ...account("usr_b", "lob_wizard", "Jordan"), avatarColor: "sky", avatarIcon: "zap" },
        account("usr_c", "drop_shot_dan", "Casey"),
      ],
      synergies: [
        { accountId1: "usr_a", accountId2: "usr_b", matchesPlayed: 9, wins: 7, synergyScore: 21, updatedAt: new Date() },
        { accountId1: "usr_a", accountId2: "usr_c", matchesPlayed: 4, wins: 1, synergyScore: -6, updatedAt: new Date() },
      ],
    });

    await expect(loadRecapChemistryPartner(repository, "usr_a")).resolves.toEqual({
      name: "Jordan",
      username: "lob_wizard",
      avatarColor: "sky",
      avatarIcon: "zap",
      synergyPercent: 21,
      matchesPlayed: 9,
    });
  });

  it("returns null when the player has no chemistry yet", async () => {
    const repository = new InMemoryRepositories({ playerAccounts: [account("usr_a", "kitchen_queen", "Robin")] });
    await expect(loadRecapChemistryPartner(repository, "usr_a")).resolves.toBeNull();
  });
});
