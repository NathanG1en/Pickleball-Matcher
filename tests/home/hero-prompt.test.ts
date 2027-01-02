import { describe, expect, it } from "vitest";
import {
  EVERGREEN_HERO_PROMPTS,
  getFallbackHeroPrompt,
  getHomeHeroRellyPose,
  selectHomeHeroPrompt,
} from "@/lib/home/hero-prompt";
import type {
  PlayerRecapMatch,
  PlayerSessionHistoryRecord,
} from "@/lib/domain/types";

function makeSession(
  overrides: Partial<PlayerSessionHistoryRecord> & { sessionId: string },
): PlayerSessionHistoryRecord {
  return {
    groupId: "grp-1",
    groupName: "Sunset Pickleballers",
    startedAt: new Date("2026-06-10T18:00:00Z"),
    wins: 2,
    losses: 1,
    rating: 1020,
    ...overrides,
  };
}

function makeMatch(
  overrides: Partial<PlayerRecapMatch> & { matchId: string },
): PlayerRecapMatch {
  return {
    sessionId: "ses-1",
    groupId: "grp-1",
    groupName: "Sunset Pickleballers",
    completedAt: new Date("2026-06-10T18:30:00Z"),
    rated: true,
    playerTeam: 1,
    team1Score: 11,
    team2Score: 7,
    ratingBefore: 1000,
    ratingAfter: 1010,
    participants: [
      {
        playerId: "p-self",
        accountId: "acc-1",
        name: "Player One",
        username: "player1",
        avatarColor: null,
        avatarIcon: null,
        team: 1,
        ratingBefore: 1000,
        ratingAfter: 1010,
      },
      {
        playerId: "p-partner",
        accountId: "acc-2",
        name: "Partner Two",
        username: "partner2",
        avatarColor: null,
        avatarIcon: null,
        team: 1,
        ratingBefore: 1000,
        ratingAfter: 1010,
      },
    ],
    ...overrides,
  };
}

describe("selectHomeHeroPrompt", () => {
  const now = new Date("2026-06-15T16:00:00Z");

  it("prioritizes approaching a game milestone (1 match away from 50th game)", () => {
    const prompt = selectHomeHeroPrompt({
      accountId: "acc-1",
      history: [makeSession({ sessionId: "s1", wins: 30, losses: 19 })],
      matches: [],
      now,
    });

    expect(prompt).toEqual({
      kind: "milestone",
      prefix: "Milestone:",
      text: "1 match away from your 50th game!",
    });
  });

  it("uses plural 'matches' when 2 or 3 games away from a milestone", () => {
    const prompt = selectHomeHeroPrompt({
      accountId: "acc-1",
      history: [makeSession({ sessionId: "s1", wins: 52, losses: 45 })],
      matches: [],
      now,
    });

    expect(prompt).toEqual({
      kind: "milestone",
      prefix: "Milestone:",
      text: "3 matches away from your 100th game!",
    });
  });

  it("celebrates an exact milestone reached within the last 7 days", () => {
    const prompt = selectHomeHeroPrompt({
      accountId: "acc-1",
      history: [
        makeSession({
          sessionId: "s1",
          wins: 25,
          losses: 25,
          startedAt: new Date("2026-06-12T18:00:00Z"),
        }),
      ],
      matches: [],
      now,
    });

    expect(prompt).toEqual({
      kind: "milestone",
      prefix: "Milestone:",
      text: "50 games played! Ready for #51?",
    });
  });

  it("highlights new partners played with this month when prior partners exist", () => {
    const priorMatch = makeMatch({
      matchId: "m-prior",
      completedAt: new Date("2026-05-10T18:00:00Z"),
      participants: [
        { playerId: "p-self", accountId: "acc-1", name: "Me", username: "me", avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 1000, ratingAfter: 1005 },
        { playerId: "p-old", accountId: "acc-old", name: "Old Partner", username: "old", avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 1000, ratingAfter: 1005 },
      ],
    });

    const newPartnerIds = ["acc-n1", "acc-n2", "acc-n3", "acc-n4"];
    const juneMatches = newPartnerIds.map((partnerId, idx) =>
      makeMatch({
        matchId: `m-jun-${idx}`,
        completedAt: new Date(`2026-06-0${idx + 1}T18:00:00Z`),
        // Alternate wins and losses so win streak does not trigger
        team1Score: idx % 2 === 0 ? 11 : 7,
        team2Score: idx % 2 === 0 ? 7 : 11,
        participants: [
          { playerId: "p-self", accountId: "acc-1", name: "Me", username: "me", avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 1000, ratingAfter: 1005 },
          { playerId: `p-${idx}`, accountId: partnerId, name: `Partner ${idx}`, username: `p${idx}`, avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 1000, ratingAfter: 1005 },
        ],
      }),
    );

    const history = [
      makeSession({ sessionId: "s-hist", wins: 12, losses: 8, startedAt: new Date("2026-06-04T18:00:00Z") }),
    ];

    // Check across several consecutive days so we verify the partners prompt appears
    const prompts = [0, 1, 2].map((dayOffset) =>
      selectHomeHeroPrompt({
        accountId: "acc-1",
        history,
        matches: [priorMatch, ...juneMatches],
        now: new Date(now.getTime() + dayOffset * 24 * 60 * 60 * 1000),
      }),
    );

    expect(prompts).toContainEqual({
      kind: "partners",
      text: "You've partnered with 4 new players this month!",
    });
  });

  it("highlights an active 3+ game win streak when recent", () => {
    const matches = [0, 1, 2].map((idx) =>
      makeMatch({
        matchId: `m-win-${idx}`,
        completedAt: new Date(`2026-06-1${idx + 1}T18:00:00Z`),
        team1Score: 11,
        team2Score: 6,
      }),
    );
    const history = [
      makeSession({ sessionId: "s-hist", wins: 10, losses: 6, startedAt: new Date("2026-06-13T18:00:00Z") }),
    ];

    const prompts = [0, 1, 2].map((dayOffset) =>
      selectHomeHeroPrompt({
        accountId: "acc-1",
        history,
        matches,
        now: new Date(now.getTime() + dayOffset * 24 * 60 * 60 * 1000),
      }),
    );

    expect(prompts).toContainEqual({
      kind: "streak",
      text: "3 wins in a row. Keep the streak going!",
    });
  });

  it("nudges players who haven't played in a week or more", () => {
    const history = [
      makeSession({
        sessionId: "s-old",
        wins: 10,
        losses: 5,
        startedAt: new Date("2026-06-01T18:00:00Z"),
      }),
    ];

    const prompts = [0, 1, 2].map((dayOffset) =>
      selectHomeHeroPrompt({
        accountId: "acc-1",
        history,
        matches: [],
        now: new Date(now.getTime() + dayOffset * 24 * 60 * 60 * 1000),
      }),
    );

    expect(prompts.some((p) => p.kind === "comeback")).toBe(true);
  });

  it("returns a starter or evergreen prompt for brand-new accounts with 0 games", () => {
    const prompt = selectHomeHeroPrompt({
      accountId: "acc-new",
      history: [],
      matches: [],
      now,
    });

    expect(["starter", "evergreen"]).toContain(prompt.kind);
    expect(prompt.text.length).toBeGreaterThan(0);
  });

  it("is deterministic for the same account and UTC day", () => {
    const first = selectHomeHeroPrompt({
      accountId: "acc-1",
      history: [],
      matches: [],
      now: new Date("2026-06-15T08:00:00Z"),
    });
    const second = selectHomeHeroPrompt({
      accountId: "acc-1",
      history: [],
      matches: [],
      now: new Date("2026-06-15T22:30:00Z"),
    });

    expect(first).toEqual(second);
  });

  it("returns a valid evergreen fallback prompt", () => {
    const fallback = getFallbackHeroPrompt("acc-1", now);
    expect(EVERGREEN_HERO_PROMPTS).toContainEqual(fallback);
  });

  it("uses hyped Relly for milestone prompts and waving Relly otherwise", () => {
    expect(getHomeHeroRellyPose({ kind: "milestone" })).toBe("hyped");
    expect(getHomeHeroRellyPose({ kind: "partners" })).toBe("wave");
    expect(getHomeHeroRellyPose({ kind: "streak" })).toBe("wave");
    expect(getHomeHeroRellyPose({ kind: "momentum" })).toBe("wave");
    expect(getHomeHeroRellyPose({ kind: "comeback" })).toBe("wave");
    expect(getHomeHeroRellyPose({ kind: "starter" })).toBe("wave");
    expect(getHomeHeroRellyPose({ kind: "evergreen" })).toBe("wave");
  });
});
