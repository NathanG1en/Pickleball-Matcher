import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { eloToDupr } from "@/lib/domain/rating-display";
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
const groupMates = fc.subarray(["a1", "a2", "a3"]).map((ids) => new Set(ids));

describe("Find Players summaries", () => {
  it("carry a player's gender and rating exactly when their privacy settings allow this viewer", () => {
    fc.assert(
      fc.property(account, viewer, groupMates, (player, viewerId, mates) => {
        const summary = toFindPlayerSummary(player, viewerId, mates);
        const settings = parseProfileVisibilitySettings(player.visibilitySettings, player.isPublic ?? true);
        const allowed = (level: ProfileVisibilityLevel) =>
          viewerId === player.id ||
          (player.isPublic !== false && (level === "everyone" || (level === "group_members" && mates.has(player.id))));
        const rating = player.rating ?? player.initialRating;

        expect(summary.gender).toBe(allowed(settings.profile) ? (player.gender ?? null) : null);
        expect(summary.rating).toBe(allowed(settings.ratingStats) ? rating : null);
        // The rating filter finds a player exactly when the viewer may see the rating and it is high enough.
        for (const min of FIND_PLAYER_RATING_THRESHOLDS) {
          expect(summary.ratingBand >= min).toBe(allowed(settings.ratingStats) && eloToDupr(rating) >= min);
        }
      }),
      { numRuns: 2_000 },
    );
  });

  it("never carries credentials, email, or settings", () => {
    fc.assert(
      fc.property(account, viewer, groupMates, (player, viewerId, mates) => {
        const summary = toFindPlayerSummary(player, viewerId, mates);
        expect(Object.keys(summary).sort()).toEqual(["gender", "id", "name", "rating", "ratingBand", "username"]);
        expect(JSON.stringify(summary)).not.toContain("secret-hash");
        expect(JSON.stringify(summary)).not.toContain("example.test");
      }),
    );
  });

  it("gives nothing about a private player's gender or rating, even through the filters", () => {
    const hidden = toFindPlayerSummary(
      {
        id: "p", username: "p", name: "P", gender: "male", skillLevel: "advanced", initialRating: 1200, rating: 1240,
        isPublic: false, createdAt: new Date(0),
      },
      "someone-else",
      new Set(["p"]),
    );
    expect(hidden).toEqual({ id: "p", username: "p", name: "P", gender: null, rating: null, ratingBand: 0 });
  });
});
