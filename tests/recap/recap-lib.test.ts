import { describe, expect, it } from "vitest";
import { canViewRecap } from "@/lib/recap/access";
import {
  clampRecapPage,
  createRecapActiveFlip,
  getRecapLeafState,
  getRecapSegmentFill,
  getRecapTapDirection,
  isRecapHoldGesture,
  isRecapLeafVisible,
  RECAP_HOLD_THRESHOLD_MS,
  RECAP_PAGE_DURATION_MS,
} from "@/lib/recap/book";
import { loadRecapChemistryPartner, loadPlayerRecap } from "@/lib/recap/recap-data";
import { buildPlayerRecap, classifyRatingArc } from "@/lib/recap/recap-engine";
import type { PlayerRecapMatch } from "@/lib/domain/types";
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
  it("allows any signed-in player username", () => {
    expect(canViewRecap("lemmax48")).toBe(true);
    expect(canViewRecap("LEMMAX48")).toBe(true);
    expect(canViewRecap("dink_dynamo_42")).toBe(true);
  });

  it("rejects missing or blank usernames", () => {
    expect(canViewRecap("")).toBe(false);
    expect(canViewRecap("   ")).toBe(false);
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

  it("navigates backward on the left half and forward on the right half", () => {
    expect(getRecapTapDirection(149, 100, 200)).toBe("back");
    expect(getRecapTapDirection(200, 100, 200)).toBe("next");
    expect(getRecapTapDirection(250, 100, 200)).toBe("next");
  });

  it("keeps only the current leaf and actively turning leaves visible", () => {
    // At rest on cover: only index 0 is visible.
    expect(isRecapLeafVisible(0, 0, [])).toBe(true);
    expect(isRecapLeafVisible(1, 0, [])).toBe(false);
    expect(isRecapLeafVisible(2, 0, [])).toBe(false);

    // Forward flip 0 -> 1: leaf 0 turns over leaf 1; leaf 2 stays hidden.
    const forwardFlip = createRecapActiveFlip(0, 1);
    expect(forwardFlip).toEqual({ keepIndex: 0, watchIndex: 0 });
    expect(isRecapLeafVisible(0, 1, [forwardFlip])).toBe(true);
    expect(isRecapLeafVisible(1, 1, [forwardFlip])).toBe(true);
    expect(isRecapLeafVisible(2, 1, [forwardFlip])).toBe(false);

    // Backward flip 2 -> 1: leaf 1 turns back over leaf 2; leaf 0 and leaf 3 stay hidden.
    const backwardFlip = createRecapActiveFlip(2, 1);
    expect(backwardFlip).toEqual({ keepIndex: 2, watchIndex: 1 });
    expect(isRecapLeafVisible(0, 1, [backwardFlip])).toBe(false);
    expect(isRecapLeafVisible(1, 1, [backwardFlip])).toBe(true);
    expect(isRecapLeafVisible(2, 1, [backwardFlip])).toBe(true);
    expect(isRecapLeafVisible(3, 1, [backwardFlip])).toBe(false);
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

describe("classifyRatingArc", () => {
  it("classifies all six rating storytelling arcs without framing declines as failure", () => {
    expect(classifyRatingArc(1000, 1080, 1080, 1000).arcTitle).toBe("The Glow-Up");
    expect(classifyRatingArc(1000, 1025, 1030, 995).arcTitle).toBe("Quiet Progress");
    expect(classifyRatingArc(1000, 1005, 1015, 990).arcTitle).toBe("Steady as Ever");
    expect(classifyRatingArc(1000, 975, 1010, 970).arcTitle).toBe("The Plot Twist");
    expect(classifyRatingArc(1000, 920, 1000, 915).arcTitle).toBe("The Comeback Arc");
    expect(classifyRatingArc(1000, 1010, 1090, 960).arcTitle).toBe("The Rollercoaster");
  });
});

describe("buildPlayerRecap", () => {
  const makeMatch = (
    id: string,
    dateStr: string,
    team1Score: number,
    team2Score: number,
    opts?: {
      rated?: boolean;
      ratingBefore?: number | null;
      ratingAfter?: number | null;
      oppRating?: number | null;
      partnerName?: string;
      partnerAccountId?: string | null;
      oppName?: string;
      groupId?: string;
      groupName?: string;
    },
  ): PlayerRecapMatch => ({
    matchId: id,
    sessionId: `ses_${dateStr.slice(0, 10)}`,
    groupId: opts?.groupId ?? "grp_1",
    groupName: opts?.groupName ?? "Sunday Dinkers",
    completedAt: new Date(dateStr),
    rated: opts?.rated ?? true,
    playerTeam: 1,
    team1Score,
    team2Score,
    ratingBefore: opts?.ratingBefore === undefined ? 1000 : opts.ratingBefore,
    ratingAfter: opts?.ratingAfter === undefined ? 1020 : opts.ratingAfter,
    participants: [
      {
        playerId: "p_self",
        accountId: "usr_a",
        name: "Robin",
        username: "kitchen_queen",
        avatarColor: null,
        avatarIcon: null,
        team: 1,
        ratingBefore: opts?.ratingBefore === undefined ? 1000 : opts.ratingBefore,
        ratingAfter: opts?.ratingAfter === undefined ? 1020 : opts.ratingAfter,
      },
      {
        playerId: "p_partner",
        accountId: opts?.partnerAccountId === undefined ? "usr_b" : opts.partnerAccountId,
        name: opts?.partnerName ?? "Jordan",
        username: opts?.partnerAccountId === null ? null : "lob_wizard",
        avatarColor: "sky",
        avatarIcon: "zap",
        team: 1,
        ratingBefore: 1000,
        ratingAfter: 1020,
      },
      {
        playerId: "p_opp1",
        accountId: "usr_rival",
        name: opts?.oppName ?? "Taylor",
        username: "baseline_bandit",
        avatarColor: "rose",
        avatarIcon: null,
        team: 2,
        ratingBefore: opts?.oppRating === undefined ? 1010 : opts.oppRating,
        ratingAfter: 990,
      },
      {
        playerId: "p_opp2",
        accountId: null,
        name: "Guest Sam",
        username: null,
        avatarColor: null,
        avatarIcon: null,
        team: 2,
        ratingBefore: opts?.oppRating === undefined ? 1010 : opts.oppRating,
        ratingAfter: 990,
      },
    ],
  });

  it("curates personalized chapters from rich match history", () => {
    const matches: PlayerRecapMatch[] = [
      makeMatch("m1", "2026-03-05T18:00:00Z", 11, 4, { ratingBefore: 1000, ratingAfter: 1025 }),
      makeMatch("m2", "2026-07-02T18:00:00Z", 11, 2, { ratingBefore: 1025, ratingAfter: 1055, oppRating: 1120 }),
      makeMatch("m3", "2026-07-10T18:00:00Z", 11, 8, { ratingBefore: 1055, ratingAfter: 1075 }),
      makeMatch("m4", "2026-07-18T18:00:00Z", 8, 11, { ratingBefore: 1075, ratingAfter: 1065 }),
      makeMatch("m5", "2026-08-01T18:00:00Z", 11, 6, { ratingBefore: 1065, ratingAfter: 1085 }),
    ];

    const recap = buildPlayerRecap({
      year: 2026,
      playerName: "Robin",
      accountId: "usr_a",
      matches,
      chemistryPartner: {
        name: "Jordan",
        username: "lob_wizard",
        avatarColor: "sky",
        avatarIcon: "zap",
        synergyPercent: 21,
        matchesPlayed: 5,
      },
    });

    const kinds = recap.pages.map((p) => p.kind);
    expect(kinds[0]).toBe("year-intro");
    expect(kinds[kinds.length - 1]).toBe("wrap");
    expect(recap.pages.length).toBeLessThanOrEqual(14);
    expect(recap.pages.length - 2).toBeLessThanOrEqual(12);
    expect(kinds).toContain("partner");
    expect(kinds).toContain("power-couple");
    expect(kinds).toContain("giant-slayer");
    expect(kinds).toContain("glow-up");
    expect(kinds).not.toContain("comeback-arc");

    const partnerPage = recap.pages.find((p) => p.kind === "partner");
    expect(partnerPage?.kind === "partner" && partnerPage.subtitle).toContain("most matches");

    const glowUp = recap.pages.find((p) => p.kind === "glow-up");
    expect(glowUp?.kind === "glow-up" && glowUp.startDupr).toBe("3.5");
    expect(glowUp?.kind === "glow-up" && glowUp.endDupr).toBe("3.712");

    const upset = recap.pages.find((p) => p.kind === "giant-slayer");
    expect(upset?.kind === "giant-slayer" && upset.playerSquadLabel).toBe("You & Jordan");
    expect(upset?.kind === "giant-slayer" && upset.opponentSquadLabel).toBe("Taylor & Guest Sam");

    const wrap = recap.pages.find((p) => p.kind === "wrap");
    expect(wrap?.kind).toBe("wrap");
    if (wrap?.kind === "wrap") {
      expect(wrap.totalSessions).toBeGreaterThan(0);
      expect(wrap.activeDays).toBeGreaterThan(0);
      expect(wrap.bestDuoName).toBe("Jordan");
      expect(wrap.bestDuoWinRatePercent).toBeGreaterThanOrEqual(55);
      expect(wrap.standoutStat?.label).toBe("Biggest Upset");
      expect(wrap.shareText).not.toContain("win rate");
      expect(wrap.shareText).toContain("Best duo: Jordan");
    }
  });

  it("selects Comeback Arc for rating declines, enforces anti-duplication, and caps total pages at 14", () => {
    const matches: PlayerRecapMatch[] = [
      // 6 matches with same partner Jordan & same opponent Taylor -> triggers Power Couple / Loyalty / Nemesis / Unfinished Business / Plot Armor / Chronically Booked
      makeMatch("m1", "2026-10-05T18:00:00Z", 9, 11, { ratingBefore: 1100, ratingAfter: 1080, oppRating: 1000 }),
      makeMatch("m2", "2026-10-06T18:00:00Z", 10, 12, { ratingBefore: 1080, ratingAfter: 1060, oppRating: 1000 }),
      makeMatch("m3", "2026-10-07T18:00:00Z", 11, 9, { ratingBefore: 1060, ratingAfter: 1065, oppRating: 1020 }),
      makeMatch("m4", "2026-10-08T18:00:00Z", 11, 9, { ratingBefore: 1065, ratingAfter: 1070, oppRating: 1020 }),
      makeMatch("m5", "2026-10-09T18:00:00Z", 11, 8, { ratingBefore: 1070, ratingAfter: 1075, oppRating: 1020 }),
      makeMatch("m6", "2026-10-10T18:00:00Z", 11, 7, { ratingBefore: 1075, ratingAfter: 1080, oppRating: 1020 }),
    ];

    const recap = buildPlayerRecap({
      year: 2026,
      playerName: "Robin",
      accountId: "usr_a",
      matches,
      chemistryPartner: null,
      groupMemberCount: 10,
      groupMatches: matches.map((m) => ({
        matchId: m.matchId,
        groupId: m.groupId,
        completedAt: m.completedAt,
        rated: m.rated,
        team1Score: m.team1Score,
        team2Score: m.team2Score,
        participants: m.participants,
      })),
    });

    const kinds = recap.pages.map((p) => p.kind);
    expect(recap.pages.length - 2).toBeGreaterThanOrEqual(8);
    expect(recap.pages.length - 2).toBeLessThanOrEqual(12);
    expect(recap.pages.length).toBeLessThanOrEqual(14);
    expect(kinds).toContain("partner");
    expect(kinds).toContain("power-couple");
    expect(kinds).toContain("chronically-booked");
    expect(kinds).toContain("comeback-arc");
    expect(kinds).not.toContain("glow-up");
    // Power Couple & Loyalty Award / It's Complicated must not co-exist for the same partner
    const hasPowerCouple = kinds.includes("power-couple");
    const hasLoyaltyOrComplicated = kinds.includes("loyalty-award") || kinds.includes("its-complicated");
    expect(hasPowerCouple && hasLoyaltyOrComplicated).toBe(false);
    // Nemesis & Serial Rematcher must not co-exist for the same opponent
    expect(kinds.includes("nemesis") && kinds.includes("serial-rematcher")).toBe(false);
    // Giant Slayer & Upset of the Season must not co-exist
    expect(kinds.includes("giant-slayer") && kinds.includes("upset-of-the-season")).toBe(false);
  });

  it("omits unreliable chapters for limited or unrated match history and handles ties/guests", () => {
    const matches: PlayerRecapMatch[] = [
      makeMatch("m1", "2026-04-01T18:00:00Z", 10, 10, {
        rated: false,
        ratingBefore: null,
        ratingAfter: null,
        partnerName: "Guest Lee",
        partnerAccountId: null,
      }),
    ];

    const recap = buildPlayerRecap({
      year: 2026,
      playerName: "Robin",
      accountId: "usr_a",
      matches,
      chemistryPartner: null,
    });

    const kinds = recap.pages.map((p) => p.kind);
    expect(kinds).toEqual(["year-intro", "personality", "partner", "wrap"]);
    expect(recap.pages[0].kind === "year-intro" && recap.pages[0].ties).toBe(1);
  });

  it("always includes year-intro, partner, and power-couple for doubles players even with fewer than 5 games per partner", () => {
    const matches: PlayerRecapMatch[] = [
      makeMatch("m1", "2026-10-05T18:00:00Z", 11, 7, { partnerName: "Jordan", partnerAccountId: "usr_b" }),
      makeMatch("m2", "2026-10-12T18:00:00Z", 7, 11, { partnerName: "Jordan", partnerAccountId: "usr_b" }),
      makeMatch("m3", "2026-10-19T18:00:00Z", 11, 5, { partnerName: "Casey", partnerAccountId: "usr_c" }),
    ];

    const recap = buildPlayerRecap({
      year: 2026,
      playerName: "Robin",
      accountId: "usr_a",
      matches,
      chemistryPartner: null,
    });

    const kinds = recap.pages.map((p) => p.kind);
    expect(kinds).toContain("year-intro");
    expect(kinds).toContain("partner");
    expect(kinds).toContain("power-couple");

    const partner = recap.pages.find((p) => p.kind === "partner");
    expect(partner?.kind === "partner" && partner.partnerName).toBe("Jordan");
    expect(partner?.kind === "partner" && partner.subtitle).toBe(
      "The teammate you played the most matches with this season.",
    );

    const powerCouple = recap.pages.find((p) => p.kind === "power-couple");
    expect(powerCouple?.kind === "power-couple" && powerCouple.partnerName).toBe("Jordan");
    expect(powerCouple?.kind === "power-couple" && powerCouple.winRatePercent).toBe(50);
  });

  it("prioritizes Chronically Booked over Regular for players who played regularly across multiple weeks", () => {
    const matches: PlayerRecapMatch[] = [
      makeMatch("m1", "2026-10-04T18:00:00Z", 11, 6),
      makeMatch("m2", "2026-10-04T19:00:00Z", 11, 8),
      makeMatch("m3", "2026-10-11T18:00:00Z", 11, 7),
      makeMatch("m4", "2026-10-18T18:00:00Z", 11, 5),
      makeMatch("m5", "2026-10-25T18:00:00Z", 11, 9),
    ];

    const recap = buildPlayerRecap({
      year: 2026,
      playerName: "Robin",
      accountId: "usr_a",
      matches,
      chemistryPartner: null,
    });

    const kinds = recap.pages.map((p) => p.kind);
    expect(kinds).toContain("chronically-booked");
    expect(kinds).not.toContain("regular");
  });

  it("picks the strongest personality archetype instead of letting a routine upset force Giant Slayer", () => {
    // 14 unique partners with a ~50% win rate and one modest 70 Elo upset -> Social Butterfly
    const socialMatches: PlayerRecapMatch[] = Array.from({ length: 14 }, (_, i) =>
      makeMatch(`s${i}`, `2026-10-${String(i + 1).padStart(2, "0")}T18:00:00Z`, i % 2 === 0 ? 11 : 7, i % 2 === 0 ? 7 : 11, {
        partnerName: `Partner ${i + 1}`,
        partnerAccountId: `usr_p${i + 1}`,
        ratingBefore: 1000,
        ratingAfter: 1000,
        oppRating: i === 0 ? 1070 : 1000,
      }),
    );
    const socialRecap = buildPlayerRecap({
      year: 2026,
      playerName: "Robin",
      accountId: "usr_a",
      matches: socialMatches,
      chemistryPartner: null,
    });
    const socialWrap = socialRecap.pages.find((p) => p.kind === "wrap");
    expect(socialWrap?.kind === "wrap" && socialWrap.archetype).toBe("The Social Butterfly");

    // Strong close-game specialist -> The Clutch Closer
    const clutchMatches: PlayerRecapMatch[] = Array.from({ length: 10 }, (_, i) =>
      makeMatch(`c${i}`, `2026-10-${String(i + 1).padStart(2, "0")}T18:00:00Z`, i < 5 ? 11 : 7, i < 5 ? 9 : 11, {
        partnerName: `Partner ${(i % 5) + 1}`,
        partnerAccountId: `usr_c${(i % 5) + 1}`,
        ratingBefore: 1000,
        ratingAfter: 1000,
        oppRating: 1000,
      }),
    );
    const clutchRecap = buildPlayerRecap({
      year: 2026,
      playerName: "Robin",
      accountId: "usr_a",
      matches: clutchMatches,
      chemistryPartner: null,
    });
    const clutchWrap = clutchRecap.pages.find((p) => p.kind === "wrap");
    expect(clutchWrap?.kind === "wrap" && clutchWrap.archetype).toBe("The Clutch Closer");

    // Genuine 220 Elo upset -> The Giant Slayer
    const giantMatches: PlayerRecapMatch[] = Array.from({ length: 10 }, (_, i) =>
      makeMatch(`g${i}`, `2026-10-${String(i + 1).padStart(2, "0")}T18:00:00Z`, i % 2 === 0 ? 11 : 7, i % 2 === 0 ? 7 : 11, {
        partnerName: `Partner ${(i % 5) + 1}`,
        partnerAccountId: `usr_g${(i % 5) + 1}`,
        ratingBefore: 1000,
        ratingAfter: 1000,
        oppRating: i === 0 ? 1220 : 1000,
      }),
    );
    const giantRecap = buildPlayerRecap({
      year: 2026,
      playerName: "Robin",
      accountId: "usr_a",
      matches: giantMatches,
      chemistryPartner: null,
    });
    const giantWrap = giantRecap.pages.find((p) => p.kind === "wrap");
    expect(giantWrap?.kind === "wrap" && giantWrap.archetype).toBe("The Giant Slayer");
  });
});

describe("InMemoryRepositories.listPlayerRecapMatches & loadPlayerRecap", () => {
  it("loads completed matches for the requested year and ignores other years or pending matches", async () => {
    const repository = new InMemoryRepositories({
      playerAccounts: [
        account("usr_a", "kitchen_queen", "Robin"),
        account("usr_b", "lob_wizard", "Jordan"),
      ],
      groups: [
        { id: "grp_1", name: "Sunday Dinkers", organizerPinHash: "h", createdAt: new Date("2026-01-01T00:00:00Z") },
      ],
      players: [
        { id: "p_a", groupId: "grp_1", name: "Robin", initialRating: 1000, rating: 1020, ratedGamesPlayed: 1, active: true, accountId: "usr_a" },
        { id: "p_b", groupId: "grp_1", name: "Jordan", initialRating: 1000, rating: 1020, ratedGamesPlayed: 1, active: true, accountId: "usr_b" },
      ],
      sessions: [
        { id: "ses_2026", groupId: "grp_1", courtCount: 1, status: "completed", currentRoundNumber: 1, startedAt: new Date("2026-06-15T18:00:00Z"), endedAt: new Date("2026-06-15T20:00:00Z"), version: 1 },
        { id: "ses_2025", groupId: "grp_1", courtCount: 1, status: "completed", currentRoundNumber: 1, startedAt: new Date("2025-06-15T18:00:00Z"), endedAt: new Date("2025-06-15T20:00:00Z"), version: 1 },
      ],
      rounds: [
        { id: "rnd_2026", sessionId: "ses_2026", roundNumber: 1, status: "completed", seed: 1, scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 }, createdAt: new Date("2026-06-15T18:00:00Z"), startedAt: new Date("2026-06-15T18:00:00Z"), completedAt: new Date("2026-06-15T18:30:00Z"), version: 1 },
        { id: "rnd_2025", sessionId: "ses_2025", roundNumber: 1, status: "completed", seed: 1, scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 }, createdAt: new Date("2025-06-15T18:00:00Z"), startedAt: new Date("2025-06-15T18:00:00Z"), completedAt: new Date("2025-06-15T18:30:00Z"), version: 1 },
      ],
      matches: [
        { id: "m_2026", roundId: "rnd_2026", courtNumber: 1, status: "completed", team1Score: 11, team2Score: 7, completedAt: new Date("2026-06-15T18:30:00Z"), version: 1, rated: true },
        { id: "m_pending", roundId: "rnd_2026", courtNumber: 2, status: "pending", team1Score: null, team2Score: null, completedAt: null, version: 1, rated: true },
        { id: "m_2025", roundId: "rnd_2025", courtNumber: 1, status: "completed", team1Score: 11, team2Score: 5, completedAt: new Date("2025-06-15T18:30:00Z"), version: 1, rated: true },
      ],
      matchPlayers: [
        { matchId: "m_2026", playerId: "p_a", team: 1, ratingBefore: 1000, ratingAfter: 1020 },
        { matchId: "m_2026", playerId: "p_b", team: 2, ratingBefore: 1000, ratingAfter: 980 },
        { matchId: "m_pending", playerId: "p_a", team: 1, ratingBefore: null, ratingAfter: null },
        { matchId: "m_2025", playerId: "p_a", team: 1, ratingBefore: 1000, ratingAfter: 1020 },
      ],
    });

    const matches = await repository.listPlayerRecapMatches("usr_a", 2026);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.matchId).toBe("m_2026");

    const recap = await loadPlayerRecap(repository, { id: "usr_a", name: "Robin" }, 2026);
    expect(recap.totalMatches).toBe(1);
  });
});
