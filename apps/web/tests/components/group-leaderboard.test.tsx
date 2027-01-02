import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GroupLeaderboard } from "@/components/groups/group-leaderboard";
import {
  getGroupLeaderboardPlayers,
  getGroupLeaderboardRankMap,
  MIN_GROUP_LEADERBOARD_GAMES,
} from "@/lib/domain/leaderboard";
import { formatDupr } from "@/lib/domain/rating-display";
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

  it("assigns the same rank to players with the same rating and skips subsequent ranks", () => {
    const players: PlayerRecord[] = [
      makePlayer({ id: "p-1", name: "Haymitch", rating: 1500, ratedGamesPlayed: 10 }),
      makePlayer({ id: "p-2a", name: "Katniss", rating: 1210, ratedGamesPlayed: 8 }),
      makePlayer({ id: "p-2b", name: "Peeta", rating: 1210, ratedGamesPlayed: 6 }),
      makePlayer({ id: "p-4", name: "Finnick", rating: 1170, ratedGamesPlayed: 7 }),
    ];

    const rankMap = getGroupLeaderboardRankMap(players);
    expect(rankMap.get("p-1")).toBe(1);
    expect(rankMap.get("p-2a")).toBe(2);
    expect(rankMap.get("p-2b")).toBe(2);
    expect(rankMap.get("p-4")).toBe(4);
  });
});

describe("GroupLeaderboard", () => {
  it("renders roster empty state when there are no players", () => {
    const html = renderToStaticMarkup(<GroupLeaderboard groupId="grp-1" players={[]} organizers={organizers} />);
    expect(html).toContain("No players on the roster yet.");
  });

  it("renders qualification empty state when all players have fewer than 5 games", () => {
    const players: PlayerRecord[] = [
      makePlayer({ id: "p-1", name: "Newbie", rating: 1600, ratedGamesPlayed: 4 }),
      makePlayer({ id: "p-2", name: "Starter", rating: 1200, ratedGamesPlayed: 0 }),
    ];

    const html = renderToStaticMarkup(<GroupLeaderboard groupId="grp-1" players={players} organizers={organizers} />);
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

    const html = renderToStaticMarkup(<GroupLeaderboard groupId="grp-1" players={players} organizers={organizers} />);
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

    const html = renderToStaticMarkup(<GroupLeaderboard groupId="grp-1" players={players} organizers={organizers} />);
    expect(html).toContain("leaderboard-row-Alice");
    expect(html).toContain("leaderboard-row-Bob");
    expect(html).not.toContain(`Minimum ${MIN_GROUP_LEADERBOARD_GAMES} games required`);
  });

  it("still ranks private or rating-hidden players but masks their rating as — for other viewers", () => {
    const players: PlayerRecord[] = [
      makePlayer({
        id: "p-private",
        accountId: "acc-private",
        name: "Private Player",
        rating: 1600,
        ratedGamesPlayed: 8,
        isPublic: false,
        visibilitySettings: {
          profile: "only_you",
          activities: "only_you",
          ratingStats: "only_you",
          chemistry: "only_you",
          groups: "only_you",
        },
      }),
      makePlayer({
        id: "p-hidden-rating",
        accountId: "acc-hidden",
        name: "Hidden Rating Player",
        rating: 1500,
        ratedGamesPlayed: 7,
        isPublic: true,
        visibilitySettings: {
          profile: "everyone",
          activities: "everyone",
          ratingStats: "only_you",
          chemistry: "everyone",
          groups: "everyone",
        },
      }),
      makePlayer({
        id: "p-public",
        accountId: "acc-public",
        name: "Public Player",
        rating: 1400,
        ratedGamesPlayed: 6,
        isPublic: true,
      }),
    ];

    const html = renderToStaticMarkup(
      <GroupLeaderboard
        groupId="grp-1"
        players={players}
        organizers={organizers}
        currentAccountId="acc-other"
        isGroupMember={true}
      />,
    );

    expect(html).toContain("leaderboard-row-Private Player");
    expect(html).toContain("leaderboard-row-Hidden Rating Player");
    expect(html).toContain("leaderboard-row-Public Player");
    expect(html).toContain("#1");
    expect(html).toContain("#2");
    expect(html).toContain("#3");

    expect(html).not.toContain(`>${formatDupr(1600)}<`);
    expect(html).not.toContain(`>${formatDupr(1500)}<`);
    expect(html).toContain(`>${formatDupr(1400)}<`);
    expect(html).toContain(">—<");
  });

  it("respects group_members rating visibility and always shows a player's own rating", () => {
    const players: PlayerRecord[] = [
      makePlayer({
        id: "p-member-only",
        accountId: "acc-member-only",
        name: "Member Only",
        rating: 1600,
        ratedGamesPlayed: 8,
        isPublic: true,
        visibilitySettings: {
          profile: "everyone",
          activities: "everyone",
          ratingStats: "group_members",
          chemistry: "everyone",
          groups: "everyone",
        },
      }),
      makePlayer({
        id: "p-private-self",
        accountId: "acc-self",
        name: "Self Private",
        rating: 1500,
        ratedGamesPlayed: 6,
        isPublic: false,
        visibilitySettings: {
          profile: "only_you",
          activities: "only_you",
          ratingStats: "only_you",
          chemistry: "only_you",
          groups: "only_you",
        },
      }),
    ];

    const nonMemberHtml = renderToStaticMarkup(
      <GroupLeaderboard
        groupId="grp-1"
        players={players}
        organizers={organizers}
        currentAccountId="acc-outsider"
        isGroupMember={false}
      />,
    );
    expect(nonMemberHtml).not.toContain(`>${formatDupr(1600)}<`);
    expect(nonMemberHtml).not.toContain(`>${formatDupr(1500)}<`);

    const selfMemberHtml = renderToStaticMarkup(
      <GroupLeaderboard
        groupId="grp-1"
        players={players}
        organizers={organizers}
        currentAccountId="acc-self"
        isGroupMember={true}
      />,
    );
    expect(selfMemberHtml).toContain(`>${formatDupr(1600)}<`);
    expect(selfMemberHtml).toContain(`>${formatDupr(1500)}<`);
  });

  it("displays the same rank for tied ratings and skips the next rank", () => {
    const players: PlayerRecord[] = [
      makePlayer({ id: "p-1", name: "Haymitch", rating: 1500, ratedGamesPlayed: 10 }),
      makePlayer({ id: "p-2a", name: "Katniss", rating: 1210, ratedGamesPlayed: 8 }),
      makePlayer({ id: "p-2b", name: "Peeta", rating: 1210, ratedGamesPlayed: 6 }),
      makePlayer({ id: "p-4", name: "Finnick", rating: 1170, ratedGamesPlayed: 7 }),
    ];

    const html = renderToStaticMarkup(<GroupLeaderboard groupId="grp-1" players={players} organizers={organizers} />);
    expect(html).toContain("#1");
    expect(html.match(/#2/g)).toHaveLength(2);
    expect(html).not.toContain("#3");
    expect(html).toContain("#4");
  });
});

