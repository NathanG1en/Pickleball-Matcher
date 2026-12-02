import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GroupLeaderboard } from "@/components/groups/group-leaderboard";
import {
  getGroupLeaderboardPlayers,
  getGroupLeaderboardRankMap,
  MIN_GROUP_LEADERBOARD_GAMES,
} from "@/lib/domain/leaderboard";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";

function makePlayer(overrides: Partial<PlayerRecord> & { id: string; name: string }): PlayerRecord {
  return {
    groupId: "g-1",
    initialRating: 1000,
    rating: 1200,
    ratedGamesPlayed: 0,
    active: true,
    ...overrides,
  };
}

const organizers: GroupOrganizerRecord[] = [];

describe("getGroupLeaderboardPlayers & getGroupLeaderboardRankMap", () => {
  it("excludes players with fewer than 5 games and includes players with 5 or more games", () => {
    const players: PlayerRecord[] = [
      makePlayer({ id: "p-4", name: "Four Games", rating: 1800, ratedGamesPlayed: 4 }),
      makePlayer({ id: "p-5", name: "Five Games", rating: 1300, ratedGamesPlayed: 5 }),
      makePlayer({ id: "p-10", name: "Ten Games", rating: 1500, ratedGamesPlayed: 10 }),
      makePlayer({ id: "p-0", name: "Zero Games", rating: 2000 }),
    ];

    const ranked = getGroupLeaderboardPlayers(players);
    expect(ranked.map((p) => p.id)).toEqual(["p-10", "p-5"]);

    const rankMap = getGroupLeaderboardRankMap(players);
    expect(rankMap.get("p-10")).toBe(1);
    expect(rankMap.get("p-5")).toBe(2);
    expect(rankMap.has("p-4")).toBe(false);
    expect(rankMap.has("p-0")).toBe(false);
  });

  it("breaks rating ties by games played descending then name ascending", () => {
    const players: PlayerRecord[] = [
      makePlayer({ id: "p-b", name: "Bob", rating: 1400, ratedGamesPlayed: 6 }),
      makePlayer({ id: "p-a", name: "Alice", rating: 1400, ratedGamesPlayed: 6 }),
      makePlayer({ id: "p-c", name: "Cara", rating: 1400, ratedGamesPlayed: 8 }),
    ];

    const ranked = getGroupLeaderboardPlayers(players);
    expect(ranked.map((p) => p.id)).toEqual(["p-c", "p-a", "p-b"]);
  });
});

describe("GroupLeaderboard", () => {
  it("renders roster empty state when there are no players", () => {
    const html = renderToStaticMarkup(<GroupLeaderboard players={[]} organizers={organizers} />);
    expect(html).toContain("No players on the roster yet.");
  });

  it("renders qualification empty state when all players have fewer than 5 games", () => {
    const players: PlayerRecord[] = [
      makePlayer({ id: "p-1", name: "Newbie", rating: 1600, ratedGamesPlayed: 4 }),
      makePlayer({ id: "p-2", name: "Starter", rating: 1200, ratedGamesPlayed: 0 }),
    ];

    const html = renderToStaticMarkup(<GroupLeaderboard players={players} organizers={organizers} />);
    expect(html).toContain("No players on the leaderboard yet.");
    expect(html).toContain(`Play at least ${MIN_GROUP_LEADERBOARD_GAMES} games to qualify for the leaderboard.`);
    expect(html).not.toContain("group-leaderboard-list");
  });

  it("renders only qualified players and shows the minimum games footer note when others are excluded", () => {
    const players: PlayerRecord[] = [
      makePlayer({ id: "p-top", name: "Top Unqualified", rating: 1900, ratedGamesPlayed: 4 }),
      makePlayer({ id: "p-1", name: "Alice", rating: 1500, ratedGamesPlayed: 8 }),
      makePlayer({ id: "p-2", name: "Bob", rating: 1400, ratedGamesPlayed: 5 }),
    ];

    const html = renderToStaticMarkup(<GroupLeaderboard players={players} organizers={organizers} />);
    expect(html).toContain("leaderboard-row-Alice");
    expect(html).toContain("leaderboard-row-Bob");
    expect(html).not.toContain("leaderboard-row-Top Unqualified");
    expect(html).toContain("#1");
    expect(html).toContain("#2");
    expect(html).toContain(`Minimum ${MIN_GROUP_LEADERBOARD_GAMES} games required to appear on the leaderboard.`);
  });

  it("omits the footer note when all roster players qualify", () => {
    const players: PlayerRecord[] = [
      makePlayer({ id: "p-1", name: "Alice", rating: 1500, ratedGamesPlayed: 5 }),
      makePlayer({ id: "p-2", name: "Bob", rating: 1400, ratedGamesPlayed: 12 }),
    ];

    const html = renderToStaticMarkup(<GroupLeaderboard players={players} organizers={organizers} />);
    expect(html).toContain("leaderboard-row-Alice");
    expect(html).toContain("leaderboard-row-Bob");
    expect(html).not.toContain(`Minimum ${MIN_GROUP_LEADERBOARD_GAMES} games required`);
  });
});

