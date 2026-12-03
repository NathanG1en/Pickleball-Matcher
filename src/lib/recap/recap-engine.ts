import { ELO_PER_DUPR, formatDupr, formatDuprDelta } from "@/lib/domain/rating-display";
import type { PlayerRecapMatch, PlayerRecapParticipant } from "@/lib/domain/types";
import type { RecapChemistryPartner } from "./recap-data";

export type RatingArcTitle =
  | "The Glow-Up"
  | "Quiet Progress"
  | "Steady as Ever"
  | "The Plot Twist"
  | "The Comeback Arc"
  | "The Rollercoaster";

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
      readonly bestWinRatePartner: {
        readonly name: string;
        readonly winRatePercent: number;
        readonly matchesTogether: number;
      } | null;
    }
  | {
      readonly kind: "rivalry";
      readonly key: "rivalry";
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
      readonly tiesAgainst: number;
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
      readonly kind: "wrap";
      readonly key: "wrap";
      readonly label: string;
      readonly headline: string;
      readonly playerName: string;
      readonly year: number;
      readonly archetype: string | null;
      readonly totalMatches: number;
      readonly winRatePercent: number;
      readonly topPartnerName: string | null;
      readonly ratingHighlight: string | null;
      readonly shareText: string;
    };

export interface PlayerRecapData {
  readonly year: number;
  readonly playerName: string;
  readonly totalMatches: number;
  readonly pages: readonly RecapPageData[];
}

export interface BuildPlayerRecapInput {
  readonly year: number;
  readonly playerName: string;
  readonly accountId: string;
  readonly matches: readonly PlayerRecapMatch[];
  readonly chemistryPartner: RecapChemistryPartner | null;
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const FULL_MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const MIN_MATCHES_FOR_REGULAR = 3;
const MIN_MATCHES_FOR_WINNING_NUMBERS = 3;
const MIN_MATCHES_FOR_PARTNER = 2;
const MIN_MATCHES_FOR_BEST_RATE_PARTNER = 3;
const MIN_MATCHES_FOR_RIVALRY = 3;
const MIN_UPSET_GAP_ELO = 20; // 0.05 DUPR
const MIN_RATED_MATCHES_FOR_JOURNEY = 2;
const MIN_MATCHES_FOR_GROUP_IDENTITY = 3;

function participantKey(p: PlayerRecapParticipant): string {
  return p.accountId ? `acct:${p.accountId}` : `player:${p.playerId}`;
}

function getIsoWeekKey(date: Date): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${week}`;
}

function getMatchOutcome(match: PlayerRecapMatch): {
  outcome: "win" | "loss" | "tie";
  playerScore: number;
  opponentScore: number;
  diff: number;
} {
  const playerScore = match.playerTeam === 1 ? match.team1Score : match.team2Score;
  const opponentScore = match.playerTeam === 1 ? match.team2Score : match.team1Score;
  const diff = playerScore - opponentScore;
  if (diff > 0) return { outcome: "win", playerScore, opponentScore, diff };
  if (diff < 0) return { outcome: "loss", playerScore, opponentScore, diff };
  return { outcome: "tie", playerScore, opponentScore, diff: 0 };
}

export function classifyRatingArc(
  startElo: number,
  endElo: number,
  peakElo: number,
  troughElo: number,
): { arcTitle: RatingArcTitle; headline: string; subtitle: string } {
  const netElo = endElo - startElo;
  const rangeElo = peakElo - troughElo;

  if ((rangeElo >= 100 && Math.abs(netElo) < 60) || rangeElo >= 140) {
    return {
      arcTitle: "The Rollercoaster",
      headline: "The Rollercoaster",
      subtitle: "Big swings, bold rallies, and zero boring sessions all year long.",
    };
  }
  if (netElo >= 60) {
    return {
      arcTitle: "The Glow-Up",
      headline: "The Glow-Up",
      subtitle: "Your rating climbed all year — every rep on court added up.",
    };
  }
  if (netElo >= 12) {
    return {
      arcTitle: "Quiet Progress",
      headline: "Quiet Progress",
      subtitle: "No flash, just steady upward movement every time you stepped on court.",
    };
  }
  if (netElo > -12) {
    return {
      arcTitle: "Steady as Ever",
      headline: "Steady as Ever",
      subtitle: "Rock-solid consistency. You held your line against every matchup.",
    };
  }
  if (netElo >= -60) {
    return {
      arcTitle: "The Plot Twist",
      headline: "The Plot Twist",
      subtitle: "You tested yourself against tough competition and kept the games sharp.",
    };
  }
  return {
    arcTitle: "The Comeback Arc",
    headline: "The Comeback Arc",
    subtitle: "You played up against tough squads and laid the groundwork for next season's surge.",
  };
}

interface PersonAggregate {
  readonly key: string;
  readonly name: string;
  readonly username: string | null;
  readonly avatarColor: string | null;
  readonly avatarIcon: string | null;
  matches: number;
  wins: number;
  losses: number;
  ties: number;
}

function formatShortDate(date: Date): string {
  return `${MONTH_LABELS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

function formatStreakDateRange(start: Date | null, end: Date | null): string | null {
  if (!start || !end) return null;
  const startLabel = formatShortDate(start);
  const endLabel = formatShortDate(end);
  return startLabel === endLabel ? startLabel : `${startLabel} – ${endLabel}`;
}

function formatSquadLabel(names: readonly string[], fallback: string): string {
  return names.length > 0 ? names.join(" & ") : fallback;
}

export function buildPlayerRecap(input: BuildPlayerRecapInput): PlayerRecapData {
  const { year, playerName, accountId, chemistryPartner } = input;
  const matches = [...input.matches].sort(
    (a, b) => a.completedAt.getTime() - b.completedAt.getTime() || a.matchId.localeCompare(b.matchId),
  );

  const totalMatches = matches.length;
  let wins = 0;
  let losses = 0;
  let ties = 0;
  let totalDiff = 0;
  let currentWinStreak = 0;
  let currentStreakStart: Date | null = null;
  let longestWinStreak = 0;
  let longestStreakStart: Date | null = null;
  let longestStreakEnd: Date | null = null;
  let mostDominantWin: {
    scoreLine: string;
    margin: number;
    groupName: string;
    matchupLabel: string;
  } | null = null;

  const sessionIds = new Set<string>();
  const activeWeekKeys = new Set<string>();
  const monthBuckets = Array.from({ length: 12 }, () => 0);

  const partners = new Map<string, PersonAggregate>();
  const opponents = new Map<string, PersonAggregate>();
  const groups = new Map<string, { groupId: string; groupName: string; matches: number; wins: number; losses: number }>();

  const ratedElos: number[] = [];
  let firstRatedBefore: number | null = null;
  let lastRatedAfter: number | null = null;

  let biggestUpset: {
    playerAvgElo: number;
    opponentAvgElo: number;
    gapElo: number;
    scoreLine: string;
    groupName: string;
    playerSquadLabel: string;
    opponentSquadLabel: string;
  } | null = null;

  for (const match of matches) {
    sessionIds.add(match.sessionId);
    activeWeekKeys.add(getIsoWeekKey(match.completedAt));
    monthBuckets[match.completedAt.getUTCMonth()] += 1;

    const { outcome, playerScore, opponentScore, diff } = getMatchOutcome(match);
    totalDiff += diff;

    // Partners & Opponents
    const teammates = match.participants.filter(
      (p) => p.team === match.playerTeam && p.accountId !== accountId,
    );
    const foes = match.participants.filter((p) => p.team !== match.playerTeam);

    if (outcome === "win") {
      wins += 1;
      if (currentWinStreak === 0) currentStreakStart = match.completedAt;
      currentWinStreak += 1;
      if (currentWinStreak > longestWinStreak) {
        longestWinStreak = currentWinStreak;
        longestStreakStart = currentStreakStart;
        longestStreakEnd = match.completedAt;
      }
      if (!mostDominantWin || diff > mostDominantWin.margin) {
        const mateNames = teammates.map((t) => t.name);
        const foeNames = foes.map((f) => f.name);
        const withPart = mateNames.length > 0 ? `w/ ${mateNames.join(" & ")} ` : "";
        const vsPart = foeNames.length > 0 ? `vs. ${foeNames.join(" & ")}` : "";
        mostDominantWin = {
          scoreLine: `${playerScore}–${opponentScore}`,
          margin: diff,
          groupName: match.groupName,
          matchupLabel: `${withPart}${vsPart}`.trim() || match.groupName,
        };
      }
    } else {
      currentWinStreak = 0;
      currentStreakStart = null;
      if (outcome === "loss") losses += 1;
      else ties += 1;
    }

    // Group tally
    const groupEntry = groups.get(match.groupId) ?? {
      groupId: match.groupId,
      groupName: match.groupName,
      matches: 0,
      wins: 0,
      losses: 0,
    };
    groupEntry.matches += 1;
    if (outcome === "win") groupEntry.wins += 1;
    else if (outcome === "loss") groupEntry.losses += 1;
    groups.set(match.groupId, groupEntry);

    // Rating tracking
    if (match.rated && match.ratingBefore !== null && match.ratingAfter !== null) {
      if (firstRatedBefore === null) {
        firstRatedBefore = match.ratingBefore;
        ratedElos.push(match.ratingBefore);
      }
      ratedElos.push(match.ratingAfter);
      lastRatedAfter = match.ratingAfter;
    }

    for (const mate of teammates) {
      const key = participantKey(mate);
      const agg = partners.get(key) ?? {
        key,
        name: mate.name,
        username: mate.username,
        avatarColor: mate.avatarColor,
        avatarIcon: mate.avatarIcon,
        matches: 0,
        wins: 0,
        losses: 0,
        ties: 0,
      };
      agg.matches += 1;
      if (outcome === "win") agg.wins += 1;
      else if (outcome === "loss") agg.losses += 1;
      else agg.ties += 1;
      partners.set(key, agg);
    }

    for (const foe of foes) {
      const key = participantKey(foe);
      const agg = opponents.get(key) ?? {
        key,
        name: foe.name,
        username: foe.username,
        avatarColor: foe.avatarColor,
        avatarIcon: foe.avatarIcon,
        matches: 0,
        wins: 0,
        losses: 0,
        ties: 0,
      };
      agg.matches += 1;
      if (outcome === "win") agg.wins += 1;
      else if (outcome === "loss") agg.losses += 1;
      else agg.ties += 1;
      opponents.set(key, agg);
    }

    // Giant Slayer check (on wins with valid ratings on both teams)
    if (outcome === "win" && match.rated) {
      const myTeamRatings = match.participants
        .filter((p) => p.team === match.playerTeam && p.ratingBefore !== null)
        .map((p) => p.ratingBefore as number);
      const oppTeamRatings = foes
        .filter((p) => p.ratingBefore !== null)
        .map((p) => p.ratingBefore as number);
      if (myTeamRatings.length > 0 && oppTeamRatings.length > 0) {
        const playerAvgElo = myTeamRatings.reduce((a, b) => a + b, 0) / myTeamRatings.length;
        const opponentAvgElo = oppTeamRatings.reduce((a, b) => a + b, 0) / oppTeamRatings.length;
        const gapElo = opponentAvgElo - playerAvgElo;
        if (gapElo >= MIN_UPSET_GAP_ELO && (!biggestUpset || gapElo > biggestUpset.gapElo)) {
          biggestUpset = {
            playerAvgElo,
            opponentAvgElo,
            gapElo,
            scoreLine: `${playerScore}–${opponentScore}`,
            groupName: match.groupName,
            playerSquadLabel: formatSquadLabel(["You", ...teammates.map((t) => t.name)], "You"),
            opponentSquadLabel: formatSquadLabel(foes.map((f) => f.name), "Opponents"),
          };
        }
      }
    }
  }

  const decidedMatches = wins + losses;
  const winRatePercent = decidedMatches > 0 ? Math.round((wins / decidedMatches) * 100) : 0;
  const ratingDeltaElo =
    firstRatedBefore !== null && lastRatedAfter !== null ? lastRatedAfter - firstRatedBefore : null;
  const ratingDeltaDupr = ratingDeltaElo !== null ? formatDuprDelta(ratingDeltaElo) : null;

  // 1. Year Intro (always included as Page 1)
  const introHeadline =
    totalMatches === 0
      ? `Ready for ${year} on court`
      : totalMatches >= 30
        ? `You lived on the court in ${year}`
        : totalMatches >= 12
          ? `A solid ${year} of rallies`
          : `Your ${year} highlight reel`;

  const introSubtitle =
    totalMatches === 0
      ? `No completed matches logged in ${year} yet. Step into a session to start building next year's story.`
      : winRatePercent >= 60
        ? `${totalMatches} matches, ${winRatePercent}% wins — you brought serious heat this season.`
        : `${totalMatches} matches across ${sessionIds.size} ${sessionIds.size === 1 ? "session" : "sessions"} — every point counted.`;

  const yearIntroPage: RecapPageData = {
    kind: "year-intro",
    key: "year-intro",
    label: "Your Year",
    headline: introHeadline,
    subtitle: introSubtitle,
    totalMatches,
    wins,
    losses,
    ties,
    winRatePercent,
    totalSessions: sessionIds.size,
    ratingDeltaDupr,
    hasMatches: totalMatches > 0,
  };

  // Candidate middle pages with priority scores
  const candidates: { priority: number; page: RecapPageData }[] = [];

  // 2. You Were a Regular
  if (totalMatches >= MIN_MATCHES_FOR_REGULAR && activeWeekKeys.size > 0) {
    let peakMonthIdx = 0;
    for (let i = 1; i < 12; i += 1) {
      if (monthBuckets[i] > monthBuckets[peakMonthIdx]) peakMonthIdx = i;
    }
    const peakCount = monthBuckets[peakMonthIdx];
    const avgMatchesPerWeek = Number((totalMatches / activeWeekKeys.size).toFixed(1));
    candidates.push({
      priority: totalMatches >= 15 ? 85 : 65,
      page: {
        kind: "regular",
        key: "regular",
        label: "Regular",
        headline: `${FULL_MONTH_LABELS[peakMonthIdx]} was your month`,
        subtitle: `You logged ${peakCount} ${peakCount === 1 ? "match" : "matches"} in ${FULL_MONTH_LABELS[peakMonthIdx]} and stayed active across ${activeWeekKeys.size} ${activeWeekKeys.size === 1 ? "week" : "weeks"}.`,
        mostActiveMonthLabel: FULL_MONTH_LABELS[peakMonthIdx],
        mostActiveMonthMatches: peakCount,
        activeWeeks: activeWeekKeys.size,
        avgMatchesPerWeek,
        uniquePartners: partners.size,
        monthlyCounts: MONTH_LABELS.map((month, idx) => ({
          month,
          count: monthBuckets[idx],
          isPeak: idx === peakMonthIdx && peakCount > 0,
        })),
      },
    });
  }

  // 3. Personality
  let archetype: string | null = null;
  if (totalMatches >= 1) {
    const partnerList = [...partners.values()].sort((a, b) => b.matches - a.matches);
    const topPartner = partnerList[0] ?? null;
    const topPartnerShare = topPartner && totalMatches > 0 ? topPartner.matches / totalMatches : 0;

    let personalityHeadline = "";
    let description = "";
    let traits: string[] = [];

    if (winRatePercent >= 65 && totalMatches >= 10) {
      archetype = "The Winning Machine";
      personalityHeadline = "You came to win";
      description = `With a ${winRatePercent}% win rate across ${totalMatches} matches, opponents knew they were in for a long night.`;
      traits = [`${winRatePercent}% Win Rate`, `${longestWinStreak}-Game Streak`];
    } else if (biggestUpset && biggestUpset.gapElo >= 60) {
      archetype = "The Giant Slayer";
      personalityHeadline = "Fearless under pressure";
      description = "Higher ratings didn't faze you — you thrived when the odds tilted the other way.";
      traits = [`+${formatDuprDelta(biggestUpset.gapElo).replace("+", "")} Upset`, "Clutch Underdog"];
    } else if (topPartner && topPartner.matches >= 5 && topPartnerShare >= 0.4) {
      archetype = "The Dynamic Duo";
      personalityHeadline = "Better together";
      description = `You and ${topPartner.name} locked in on the same side of the net, building real court chemistry.`;
      traits = [`${topPartner.matches} Games w/ ${topPartner.name}`, "Telepathic Stacking"];
    } else if (partners.size >= 8 || groups.size >= 3) {
      archetype = "The Social Butterfly";
      personalityHeadline = "Everyone's favorite partner";
      description = `You teamed up with ${partners.size} different partners this year. No court was a stranger.`;
      traits = [`${partners.size} Unique Partners`, `${groups.size} ${groups.size === 1 ? "Group" : "Groups"}`];
    } else if (totalMatches >= 25 || activeWeekKeys.size >= 10) {
      archetype = "The Gym Rat";
      personalityHeadline = "Always on the court";
      description = "Rain, shine, or late-night open play — if paddles were up, you were there.";
      traits = [`${totalMatches} Matches`, `${activeWeekKeys.size} Active Weeks`];
    } else if (ratingDeltaElo !== null && ratingDeltaElo >= 30) {
      archetype = "The Comeback Kid";
      personalityHeadline = "Trending up all year";
      description = "You kept sharpening your game and finished stronger than you started.";
      traits = [`${ratingDeltaDupr ?? "+0"} Rating`, "Relentless Learner"];
    } else if (totalMatches < 8) {
      archetype = "The Rising Challenger";
      personalityHeadline = "Just getting warmed up";
      description = "Every session this year set the tone for bigger runs ahead.";
      traits = [`${totalMatches} ${totalMatches === 1 ? "Match" : "Matches"}`, "Fresh Momentum"];
    } else {
      archetype = "The Steady Hand";
      personalityHeadline = "Calm at the kitchen line";
      description = "Consistent, adaptable, and always ready for one more game.";
      traits = [`${totalMatches} Matches`, `${partners.size} Partners`];
    }

    candidates.push({
      priority: 90,
      page: {
        kind: "personality",
        key: "personality",
        label: "Personality",
        archetype,
        headline: personalityHeadline,
        description,
        traits,
      },
    });
  }

  // 4. The Winning Numbers
  if (totalMatches >= MIN_MATCHES_FOR_WINNING_NUMBERS && wins >= 1) {
    const avgPointDiff = Number((totalDiff / totalMatches).toFixed(1));
    candidates.push({
      priority: longestWinStreak >= 4 || winRatePercent >= 55 ? 88 : 72,
      page: {
        kind: "winning-numbers",
        key: "winning-numbers",
        label: "Winning Numbers",
        headline:
          longestWinStreak >= 5
            ? `${longestWinStreak} straight wins`
            : `${winRatePercent}% in the win column`,
        subtitle:
          avgPointDiff > 0
            ? `You outscored opponents by +${avgPointDiff} points per match on average.`
            : "Tight rallies and hard-fought finishes defined your scorecard.",
        winRatePercent,
        longestWinStreak,
        streakDateRange: longestWinStreak >= 2 ? formatStreakDateRange(longestStreakStart, longestStreakEnd) : null,
        avgPointDiff,
        mostDominantWin,
      },
    });
  }

  // 5. Partner in Crime (preserves chemistry pop-up)
  const sortedPartners = [...partners.values()].sort((a, b) => b.matches - a.matches || b.wins - a.wins);
  const mostPlayedPartner = sortedPartners.find((p) => p.matches >= MIN_MATCHES_FOR_PARTNER) ?? null;
  const bestRatePartner =
    [...partners.values()]
      .filter((p) => p.matches >= MIN_MATCHES_FOR_BEST_RATE_PARTNER && p.wins + p.losses > 0)
      .sort((a, b) => b.wins / (b.wins + b.losses) - a.wins / (a.wins + a.losses) || b.matches - a.matches)[0] ??
    null;

  let topPartnerNameForWrap: string | null = null;
  if (mostPlayedPartner || chemistryPartner) {
    const useChemFallback = !mostPlayedPartner && chemistryPartner !== null;
    const partnerName = mostPlayedPartner?.name ?? chemistryPartner!.name;
    const partnerUsername = mostPlayedPartner ? mostPlayedPartner.username : chemistryPartner!.username;
    const avatarColor = mostPlayedPartner?.avatarColor ?? chemistryPartner?.avatarColor ?? null;
    const avatarIcon = mostPlayedPartner?.avatarIcon ?? chemistryPartner?.avatarIcon ?? null;
    const matchesTogether = mostPlayedPartner?.matches ?? chemistryPartner!.matchesPlayed;
    const partnerDecided = mostPlayedPartner ? mostPlayedPartner.wins + mostPlayedPartner.losses : 0;
    const winRateTogether =
      partnerDecided > 0 ? Math.round((mostPlayedPartner!.wins / partnerDecided) * 100) : null;
    const matchesChemPartner =
      chemistryPartner &&
      ((mostPlayedPartner?.username && mostPlayedPartner.username === chemistryPartner.username) ||
        useChemFallback);
    const synergyPercent = matchesChemPartner ? chemistryPartner!.synergyPercent : null;

    const showBestRateCallout =
      bestRatePartner &&
      mostPlayedPartner &&
      bestRatePartner.key !== mostPlayedPartner.key &&
      bestRatePartner.wins / (bestRatePartner.wins + bestRatePartner.losses) >
        (mostPlayedPartner.wins / Math.max(1, mostPlayedPartner.wins + mostPlayedPartner.losses));

    topPartnerNameForWrap = partnerName;
    candidates.push({
      priority: 95,
      page: {
        kind: "partner",
        key: "partner",
        label: "Partner",
        headline: useChemFallback ? "Your highest chemistry partner" : "Your partner in crime",
        subtitle:
          winRateTogether !== null
            ? `You won ${winRateTogether}% of your ${matchesTogether} games together.`
            : "Your go-to teammate on the court.",
        partnerName,
        partnerUsername,
        avatarColor,
        avatarIcon,
        matchesTogether,
        winRateTogether,
        synergyPercent,
        bestWinRatePartner: showBestRateCallout
          ? {
              name: bestRatePartner.name,
              winRatePercent: Math.round(
                (bestRatePartner.wins / (bestRatePartner.wins + bestRatePartner.losses)) * 100,
              ),
              matchesTogether: bestRatePartner.matches,
            }
          : null,
      },
    });
  } else if (totalMatches === 0) {
    // Keep empty-state chemistry page when player has no matches and no chemistry partner
    candidates.push({
      priority: 50,
      page: {
        kind: "partner",
        key: "partner",
        label: "Partner",
        headline: "Your highest chemistry partner",
        subtitle: "No chemistry partner yet. Play doubles with partners who have player accounts to find who you click with.",
        partnerName: "",
        partnerUsername: null,
        avatarColor: null,
        avatarIcon: null,
        matchesTogether: 0,
        winRateTogether: null,
        synergyPercent: null,
        bestWinRatePartner: null,
      },
    });
  }

  // 6. Biggest Rivalry
  const sortedOpponents = [...opponents.values()].sort((a, b) => b.matches - a.matches);
  const topRival = sortedOpponents.find((o) => o.matches >= MIN_MATCHES_FOR_RIVALRY) ?? null;
  if (topRival) {
    const rivalSubtitle =
      topRival.wins > topRival.losses
        ? `You held the upper hand with ${topRival.wins} wins in ${topRival.matches} battles.`
        : topRival.wins === topRival.losses
          ? `Dead even at ${topRival.wins}–${topRival.losses}. Next match breaks the tie.`
          : `They edged the series ${topRival.losses}–${topRival.wins} — time to run it back.`;

    candidates.push({
      priority: topRival.matches >= 5 ? 84 : 68,
      page: {
        kind: "rivalry",
        key: "rivalry",
        label: "Rivalry",
        headline: `You vs. ${topRival.name}`,
        subtitle: rivalSubtitle,
        opponentName: topRival.name,
        opponentUsername: topRival.username,
        avatarColor: topRival.avatarColor,
        avatarIcon: topRival.avatarIcon,
        matchesAgainst: topRival.matches,
        winsAgainst: topRival.wins,
        lossesAgainst: topRival.losses,
        tiesAgainst: topRival.ties,
      },
    });
  }

  // 7. Giant Slayer
  if (biggestUpset) {
    candidates.push({
      priority: biggestUpset.gapElo >= 60 ? 92 : 76,
      page: {
        kind: "giant-slayer",
        key: "giant-slayer",
        label: "Giant Slayer",
        headline: "The biggest upset",
        subtitle: `Outrated on paper in ${biggestUpset.groupName}, your squad still took the game ${biggestUpset.scoreLine}.`,
        playerDupr: formatDupr(biggestUpset.playerAvgElo),
        opponentDupr: formatDupr(biggestUpset.opponentAvgElo),
        gapDupr: `+${Number((biggestUpset.gapElo / ELO_PER_DUPR).toFixed(2))}`,
        scoreLine: biggestUpset.scoreLine,
        groupName: biggestUpset.groupName,
        playerSquadLabel: biggestUpset.playerSquadLabel,
        opponentSquadLabel: biggestUpset.opponentSquadLabel,
      },
    });
  }

  // 8. Rating Journey
  let ratingHighlightForWrap: string | null = null;
  if (ratedElos.length >= MIN_RATED_MATCHES_FOR_JOURNEY + 1 && firstRatedBefore !== null && lastRatedAfter !== null) {
    const peakElo = Math.max(...ratedElos);
    const troughElo = Math.min(...ratedElos);
    const arc = classifyRatingArc(firstRatedBefore, lastRatedAfter, peakElo, troughElo);
    const deltaStr = formatDuprDelta(lastRatedAfter - firstRatedBefore);
    ratingHighlightForWrap = `${formatDupr(firstRatedBefore)} → ${formatDupr(lastRatedAfter)} (${deltaStr})`;

    candidates.push({
      priority: 91,
      page: {
        kind: "rating-journey",
        key: "rating-journey",
        label: "Rating Journey",
        arcTitle: arc.arcTitle,
        headline: arc.headline,
        subtitle: arc.subtitle,
        startDupr: formatDupr(firstRatedBefore),
        endDupr: formatDupr(lastRatedAfter),
        peakDupr: formatDupr(peakElo),
        deltaDupr: deltaStr,
        points: ratedElos,
      },
    });
  }

  // 9. Group Identity
  const sortedGroups = [...groups.values()].sort((a, b) => b.matches - a.matches);
  const topGroup = sortedGroups[0] ?? null;
  if (topGroup && topGroup.matches >= MIN_MATCHES_FOR_GROUP_IDENTITY) {
    const groupDecided = topGroup.wins + topGroup.losses;
    const topGroupWinRate = groupDecided > 0 ? Math.round((topGroup.wins / groupDecided) * 100) : 0;
    const share = totalMatches > 0 ? topGroup.matches / totalMatches : 1;
    const milestone =
      groups.size >= 3
        ? `Club Hopper · ${groups.size} Groups`
        : share >= 0.8
          ? "Home Court Hero"
          : `${topGroup.matches} Group Matches`;

    candidates.push({
      priority: groups.size >= 2 ? 78 : 60,
      page: {
        kind: "group-identity",
        key: "group-identity",
        label: "Group Identity",
        headline: topGroup.groupName,
        subtitle:
          groups.size > 1
            ? `Your home base for ${topGroup.matches} matches out of ${groups.size} groups you played in.`
            : `All ${topGroup.matches} of your matches this year went down with this crew.`,
        topGroupName: topGroup.groupName,
        topGroupMatches: topGroup.matches,
        topGroupWinRate,
        groupCount: groups.size,
        milestone,
      },
    });
  }

  // Order curated pages naturally (not just raw priority) while capping to at most 7 middle pages
  const MAX_MIDDLE_PAGES = 7;
  const selectedKeys = new Set(
    candidates
      .sort((a, b) => b.priority - a.priority)
      .slice(0, MAX_MIDDLE_PAGES)
      .map((c) => c.page.key),
  );

  const naturalOrder: RecapPageData["kind"][] = [
    "regular",
    "personality",
    "winning-numbers",
    "partner",
    "rivalry",
    "giant-slayer",
    "rating-journey",
    "group-identity",
  ];
  const orderedMiddlePages = naturalOrder
    .map((kind) => candidates.find((c) => c.page.kind === kind && selectedKeys.has(c.page.key))?.page)
    .filter((page): page is RecapPageData => page !== undefined);

  const pages: RecapPageData[] = [yearIntroPage, ...orderedMiddlePages];

  // 10. That's a Wrap (shown whenever player has >= 1 match)
  if (totalMatches >= 1) {
    const shareLines = [
      `My ${year} Pickleball Recap`,
      archetype ? `Archetype: ${archetype}` : null,
      `${totalMatches} matches · ${winRatePercent}% win rate`,
      topPartnerNameForWrap ? `Top partner: ${topPartnerNameForWrap}` : null,
      ratingHighlightForWrap ? `Rating: ${ratingHighlightForWrap}` : null,
    ].filter(Boolean);

    pages.push({
      kind: "wrap",
      key: "wrap",
      label: "That's a Wrap",
      headline: "That's a wrap",
      playerName,
      year,
      archetype,
      totalMatches,
      winRatePercent,
      topPartnerName: topPartnerNameForWrap,
      ratingHighlight: ratingHighlightForWrap,
      shareText: shareLines.join("\n"),
    });
  }

  return {
    year,
    playerName,
    totalMatches,
    pages,
  };
}

