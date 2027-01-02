/** The recap book's page data, built on the server and drawn by both apps. */

export type RatingArcTitle =
  | "The Glow-Up"
  | "Quiet Progress"
  | "Steady as Ever"
  | "The Plot Twist"
  | "The Comeback Arc"
  | "The Rollercoaster";

export type RecapCategory = "personal" | "competitive" | "social" | "humorous" | "group";

export type RecapPageData =
  | {
      readonly kind: "year-intro";
      readonly key: "year-intro";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly totalMatches: number;
      readonly wins: number;
      readonly losses: number;
      readonly ties: number;
      readonly winRatePercent: number;
      readonly totalSessions: number;
      readonly ratingDeltaDupr: string | null;
      readonly hasMatches: boolean;
    }
  | {
      readonly kind: "regular";
      readonly key: "regular";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly mostActiveMonthLabel: string;
      readonly mostActiveMonthMatches: number;
      readonly activeWeeks: number;
      readonly avgMatchesPerWeek: number;
      readonly uniquePartners: number;
      readonly monthlyCounts: readonly { readonly month: string; readonly count: number; readonly isPeak: boolean }[];
    }
  | {
      readonly kind: "personality";
      readonly key: "personality";
      readonly label: string;
      readonly archetype: string;
      readonly headline: string;
      readonly description: string;
      readonly traits: readonly string[];
    }
  | {
      readonly kind: "winning-numbers";
      readonly key: "winning-numbers";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly winRatePercent: number;
      readonly longestWinStreak: number;
      readonly streakDateRange: string | null;
      readonly avgPointDiff: number;
      readonly mostDominantWin: {
        readonly scoreLine: string;
        readonly margin: number;
        readonly groupName: string;
        readonly matchupLabel: string;
      } | null;
    }
  | {
      readonly kind: "partner";
      readonly key: "partner";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly partnerName: string;
      readonly partnerUsername: string | null;
      readonly avatarColor: string | null;
      readonly avatarIcon: string | null;
      readonly matchesTogether: number;
      readonly winRateTogether: number | null;
      readonly synergyPercent: number | null;
    }
  | {
      readonly kind: "giant-slayer";
      readonly key: "giant-slayer";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly playerDupr: string;
      readonly opponentDupr: string;
      readonly gapDupr: string;
      readonly scoreLine: string;
      readonly margin: number;
      readonly groupName: string;
      readonly playerSquadLabel: string;
      readonly opponentSquadLabel: string;
    }
  | {
      readonly kind: "rating-journey";
      readonly key: "rating-journey";
      readonly label: string;
      readonly arcTitle: RatingArcTitle;
      readonly headline: string;
      readonly subtitle: string;
      readonly startDupr: string;
      readonly endDupr: string;
      readonly peakDupr: string;
      readonly deltaDupr: string;
      readonly points: readonly number[];
    }
  | {
      readonly kind: "group-identity";
      readonly key: "group-identity";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly topGroupName: string;
      readonly topGroupMatches: number;
      readonly topGroupWinRate: number;
      readonly groupCount: number;
      readonly milestone: string;
    }
  | {
      readonly kind: "nemesis";
      readonly key: "nemesis";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly opponentName: string;
      readonly opponentUsername: string | null;
      readonly avatarColor: string | null;
      readonly avatarIcon: string | null;
      readonly matchesAgainst: number;
      readonly winsAgainst: number;
      readonly lossesAgainst: number;
      readonly recordStatus: "winning" | "losing" | "even";
    }
  | {
      readonly kind: "its-complicated";
      readonly key: "its-complicated";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly partnerName: string;
      readonly gamesTogether: number;
      readonly winRatePercent: number;
      readonly sharePercent: number;
    }
  | {
      readonly kind: "unfinished-business";
      readonly key: "unfinished-business";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly opponentName: string;
      readonly attempts: number;
      readonly closestScoreLine: string;
    }
  | {
      readonly kind: "revenge-tour";
      readonly key: "revenge-tour";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly revengeWinsCount: number;
      readonly topOpponentName: string;
      readonly rematchScoreLine: string;
    }
  | {
      readonly kind: "power-couple";
      readonly key: "power-couple";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly partnerName: string;
      readonly gamesTogether: number;
      readonly winRatePercent: number;
    }
  | {
      readonly kind: "peoples-champion";
      readonly key: "peoples-champion";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly uniquePartners: number;
      readonly uniqueOpponents: number;
      readonly groupCoveragePercent: number;
    }
  | {
      readonly kind: "chronically-booked";
      readonly key: "chronically-booked";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly maxGamesInWeek: number;
      readonly maxGamesInDay: number;
      readonly activeDays: number;
      readonly calendarYear?: number;
      readonly dailyCounts?: readonly { readonly day: string; readonly count: number }[];
    }
  | {
      readonly kind: "plot-armor";
      readonly key: "plot-armor";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly closeWins: number;
      readonly closeWinRatePercent: number;
      readonly closestVictoryScore: string;
    }
  | {
      readonly kind: "almost-there";
      readonly key: "almost-there";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly narrowLosses: number;
      readonly closestLossScore: string;
      readonly closestLossOpponent: string;
    }
  | {
      readonly kind: "group-menace";
      readonly key: "group-menace";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly uniqueOpponentsDefeated: number;
      readonly totalWins: number;
    }
  | {
      readonly kind: "serial-rematcher";
      readonly key: "serial-rematcher";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly opponentName: string;
      readonly matchesCount: number;
      readonly recordLabel: string;
    }
  | {
      readonly kind: "loyalty-award";
      readonly key: "loyalty-award";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly partnerName: string;
      readonly sharePercent: number;
      readonly gamesTogether: number;
    }
  | {
      readonly kind: "glow-up";
      readonly key: "glow-up";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly startDupr: string;
      readonly endDupr: string;
      readonly netDeltaDupr: string;
      readonly peakDupr: string;
      readonly points: readonly number[];
    }
  | {
      readonly kind: "comeback-arc";
      readonly key: "comeback-arc";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly startDupr: string;
      readonly endDupr: string;
      readonly deltaDupr: string;
      readonly detailNote: string;
      readonly points: readonly number[];
    }
  | {
      readonly kind: "group-celebrity";
      readonly key: "group-celebrity";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly uniquePartners: number;
      readonly uniqueOpponents: number;
      readonly topPersonName: string;
      readonly topPersonMatches: number;
    }
  | {
      readonly kind: "dynamic-duo";
      readonly key: "dynamic-duo";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly pairLabel: string;
      readonly gamesTogether: number;
      readonly winRatePercent: number;
    }
  | {
      readonly kind: "upset-of-the-season";
      readonly key: "upset-of-the-season";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly winnersLabel: string;
      readonly opponentsLabel: string;
      readonly gapDupr: string;
      readonly scoreLine: string;
    }
  | {
      readonly kind: "group-villain";
      readonly key: "group-villain";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly playerName: string;
      readonly uniquePlayersDefeated: number;
      readonly totalWins: number;
    }
  | {
      readonly kind: "plot-twist";
      readonly key: "plot-twist";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly opponentLabel: string;
      readonly gapDupr: string;
      readonly scoreLine: string;
    }
  | {
      readonly kind: "wrap";
      readonly key: "wrap";
      readonly label: string;
      readonly headline: string;
      readonly playerName: string;
      readonly year: number;
      readonly archetype: string | null;
      readonly totalMatches: number;
      readonly totalSessions: number;
      readonly activeDays: number;
      readonly bestDuoName: string | null;
      readonly bestDuoWinRatePercent: number | null;
      readonly ratingHighlight: string | null;
      readonly standoutStat: { readonly label: string; readonly value: string } | null;
      readonly shareText: string;
    };

export interface PlayerRecapData {
  readonly year: number;
  readonly playerName: string;
  readonly totalMatches: number;
  readonly pages: readonly RecapPageData[];
}

/** The labelled rows on the closing poster and its share image. */
export function getWrapSummaryRows(
  page: Extract<RecapPageData, { kind: "wrap" }>,
): readonly { readonly label: string; readonly value: string }[] {
  const sessionsValue =
    page.activeDays > 0 && page.activeDays !== page.totalSessions
      ? `${page.totalSessions} (${page.activeDays} ${page.activeDays === 1 ? "day" : "days"})`
      : String(page.totalSessions);

  const bestDuoValue = page.bestDuoName
    ? page.bestDuoWinRatePercent !== null
      ? `${page.bestDuoName} (${page.bestDuoWinRatePercent}%)`
      : page.bestDuoName
    : "Solo / Open";

  const rows: { readonly label: string; readonly value: string }[] = [
    { label: "Sessions", value: sessionsValue },
    { label: "Best Duo", value: bestDuoValue },
    { label: "Rating", value: page.ratingHighlight ?? "Unrated" },
  ];

  if (page.standoutStat) {
    rows.push({ label: page.standoutStat.label, value: page.standoutStat.value });
  }

  return rows;
}
