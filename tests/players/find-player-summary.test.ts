import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { eloToDupr, formatDupr } from "@/lib/domain/rating-display";
import type { PlayerAccountRecord, ProfileVisibilityLevel } from "@/lib/domain/types";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";
import {
  FIND_PLAYER_RATING_THRESHOLDS,
  toFindPlayerSummary,
} from "@/lib/players/find-player-summary";

const level = fc.constantFrom<ProfileVisibilityLevel>("everyone", "group_members", "only_you");

const account = fc.record({
  id: fc.constantFrom("a1", "a2", "a3"),
  gender: fc.option(fc.constantFrom("male" as const, "female" as const), { nil: undefined }),
  isPublic: fc.option(fc.boolean(), { nil: undefined }),
  initialRating: fc.double({ min: 100, max: 3000, noNaN: true }),
  rating: fc.option(fc.double({ min: 100, max: 3000, noNaN: true }), { nil: undefined }),
  visibility: fc.option(level, { nil: undefined }),
}).map((a): PlayerAccountRecord => ({
  id: a.id,
  username: `user_${a.id}`,
  name: `Name ${a.id}`,
  gender: a.gender,
  isPublic: a.isPublic,
  passwordHash: "secret-hash",
  email: "someone@example.test",
  skillLevel: "intermediate",
  initialRating: a.initialRating,
  rating: a.rating,
  visibilitySettings: a.visibility
    ? { profile: a.visibility, activities: a.visibility, ratingStats: a.visibility, chemistry: a.visibility, groups: a.visibility }
    : undefined,
  createdAt: new Date(0),
}));

const viewer = fc.constantFrom<string | null>("a1", "a2", null);
const genderFilter = fc.constantFrom("all", "male", "female");
const ratingFilter = fc.constantFrom("all", ...FIND_PLAYER_RATING_THRESHOLDS.map((t) => t.toFixed(1)));

/** The Find Players card and filter logic as it ran on whole account records before #216/#217. */
function legacyView(player: PlayerAccountRecord, viewerId: string | null, gender: string, minRating: string) {
  let keep = true;
  if (gender !== "all" && player.gender !== gender) keep = false;
  if (minRating !== "all" && eloToDupr(player.rating ?? player.initialRating) < Number(minRating)) keep = false;
  const isSelf = Boolean(viewerId && viewerId === player.id);
  const profileLevel = parseProfileVisibilitySettings(player.visibilitySettings, player.isPublic ?? true).profile;
  const showDetails = isSelf || profileLevel !== "only_you";
  return {
    keep,
    showDetails,
    genderLabel: showDetails ? (player.gender ?? null) : null,
    rating: showDetails ? formatDupr(player.rating ?? player.initialRating) : null,
  };
}

/** The same logic as the component now runs it on the server-built summary. */
function summaryView(player: PlayerAccountRecord, viewerId: string | null, gender: string, minRating: string) {
  const summary = toFindPlayerSummary(player, viewerId);
  let keep = true;
  if (gender !== "all" && summary.filterGender !== gender) keep = false;
  if (minRating !== "all" && summary.ratingBand < Number(minRating)) keep = false;
  return {
    keep,
    showDetails: summary.showDetails,
    genderLabel: summary.showDetails ? summary.gender : null,
    rating: summary.rating === null ? null : formatDupr(summary.rating),
  };
}

describe("Find Players summaries", () => {
  it("filter results and card details match the previous whole-record logic", () => {
    fc.assert(
      fc.property(account, viewer, genderFilter, ratingFilter, (player, viewerId, gender, minRating) => {
        expect(summaryView(player, viewerId, gender, minRating)).toEqual(
          legacyView(player, viewerId, gender, minRating),
        );
      }),
      { numRuns: 2_000 },
    );
  });

  it("never carries credentials, email, or settings", () => {
    fc.assert(
      fc.property(account, viewer, (player, viewerId) => {
        const summary = toFindPlayerSummary(player, viewerId) as unknown as Record<string, unknown>;
        expect(Object.keys(summary).sort()).toEqual(
          ["filterGender", "gender", "id", "name", "rating", "ratingBand", "showDetails", "username"],
        );
        expect(JSON.stringify(summary)).not.toContain("secret-hash");
        expect(JSON.stringify(summary)).not.toContain("example.test");
      }),
    );
  });

  it("does not send the exact rating when the viewer may not see it", () => {
    const hidden = toFindPlayerSummary(
      {
        id: "p", username: "p", name: "P", skillLevel: "advanced", initialRating: 1200, rating: 1240,
        isPublic: false, createdAt: new Date(0),
      },
      "someone-else",
    );
    expect(hidden.showDetails).toBe(false);
    expect(hidden.rating).toBeNull();
    expect(hidden.gender).toBeNull();
  });
});
