import type {
  PlayerRecapMatch,
  PlayerSessionHistoryRecord,
} from "@/lib/domain/types";

export type HeroPromptKind =
  | "milestone"
  | "partners"
  | "streak"
  | "momentum"
  | "comeback"
  | "starter"
  | "evergreen";

export interface HeroPrompt {
  readonly kind: HeroPromptKind;
  readonly text: string;
  readonly prefix?: string;
}

export interface HeroPromptInput {
  readonly accountId: string;
  readonly history: readonly PlayerSessionHistoryRecord[];
  readonly matches: readonly PlayerRecapMatch[];
  readonly now?: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const GAME_MILESTONES = [
  10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000,
] as const;

export const EVERGREEN_HERO_PROMPTS: readonly HeroPrompt[] = [
  { kind: "evergreen", text: "Ready to dink?" },
  { kind: "evergreen", text: "Don't forget to hydrate between rounds." },
  { kind: "evergreen", text: "Stay out of the kitchen — unless you're dinking." },
  { kind: "evergreen", text: "Good games start with a quick warm-up." },
  { kind: "evergreen", text: "Third-shot drop kind of day?" },
  { kind: "evergreen", text: "Paddle up. Courts are calling." },
];

const STARTER_HERO_PROMPTS: readonly HeroPrompt[] = [
  { kind: "starter", text: "Ready for your first game? Let's dink!" },
  { kind: "starter", text: "Join a group and play your first round." },
];

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function dayKeyUtc(now: Date): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function ordinal(value: number): string {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  switch (value % 10) {
    case 1:
      return `${value}st`;
    case 2:
      return `${value}nd`;
    case 3:
      return `${value}rd`;
    default:
      return `${value}th`;
  }
}

function nextMilestoneAfter(games: number): number {
  for (const milestone of GAME_MILESTONES) {
    if (games < milestone) return milestone;
  }
  return Math.floor(games / 250 + 1) * 250;
}

function isExactMilestone(games: number): boolean {
  if (games <= 0) return false;
  if ((GAME_MILESTONES as readonly number[]).includes(games)) return true;
  return games > 1000 && games % 250 === 0;
}

function didPlayerWin(match: PlayerRecapMatch): boolean {
  if (match.playerTeam === 1) return match.team1Score > match.team2Score;
  return match.team2Score > match.team1Score;
}

function computeTotalGames(
  history: readonly PlayerSessionHistoryRecord[],
  matches: readonly PlayerRecapMatch[],
): number {
  const historyGames = history.reduce((sum, session) => sum + session.wins + session.losses, 0);
  const currentYearUnrated = matches.filter((match) => !match.rated).length;
  return Math.max(historyGames + currentYearUnrated, matches.length);
}

function findLatestActivityDate(
  history: readonly PlayerSessionHistoryRecord[],
  matches: readonly PlayerRecapMatch[],
): Date | null {
  let latestMs = -Infinity;
  for (const session of history) {
    if (session.wins + session.losses === 0) continue;
    const ms = session.startedAt.getTime();
    if (ms > latestMs) latestMs = ms;
  }
  for (const match of matches) {
    const ms = match.completedAt.getTime();
    if (ms > latestMs) latestMs = ms;
  }
  return Number.isFinite(latestMs) ? new Date(latestMs) : null;
}

function computeMonthlyPartnersPrompt(
  accountId: string,
  matches: readonly PlayerRecapMatch[],
  now: Date,
): HeroPrompt | null {
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth();
  const monthStartMs = Date.UTC(currentYear, currentMonth, 1);

  const priorPartners = new Set<string>();
  const thisMonthPartners = new Set<string>();

  for (const match of matches) {
    const completedMs = match.completedAt.getTime();
    const isCurrentMonth =
      match.completedAt.getUTCFullYear() === currentYear &&
      match.completedAt.getUTCMonth() === currentMonth;
    const isEarlier = completedMs < monthStartMs;
    if (!isCurrentMonth && !isEarlier) continue;

    for (const participant of match.participants) {
      if (participant.team !== match.playerTeam) continue;
      if (participant.accountId === accountId) continue;
      const partnerKey = participant.accountId
        ? `acc:${participant.accountId}`
        : `ply:${participant.playerId}`;
      if (isCurrentMonth) {
        thisMonthPartners.add(partnerKey);
      } else {
        priorPartners.add(partnerKey);
      }
    }
  }

  if (thisMonthPartners.size < 3) return null;

  if (priorPartners.size > 0) {
    let newCount = 0;
    for (const partnerKey of thisMonthPartners) {
      if (!priorPartners.has(partnerKey)) newCount += 1;
    }
    if (newCount >= 3) {
      return {
        kind: "partners",
        text: `You've partnered with ${newCount} new players this month!`,
      };
    }
  }

  return {
    kind: "partners",
    text: `You've partnered with ${thisMonthPartners.size} players this month!`,
  };
}

function computeWinStreakPrompt(
  matches: readonly PlayerRecapMatch[],
  now: Date,
): HeroPrompt | null {
  if (matches.length < 3) return null;
  const sorted = [...matches].sort(
    (a, b) =>
      b.completedAt.getTime() - a.completedAt.getTime() ||
      b.matchId.localeCompare(a.matchId),
  );
  const mostRecent = sorted[0];
  if (!mostRecent || now.getTime() - mostRecent.completedAt.getTime() > 14 * DAY_MS) {
    return null;
  }

  let streak = 0;
  for (const match of sorted) {
    if (!didPlayerWin(match)) break;
    streak += 1;
  }

  if (streak < 3) return null;
  return {
    kind: "streak",
    text: `${streak} wins in a row. Keep the streak going!`,
  };
}

function computeWeeklyMomentumPrompt(
  matches: readonly PlayerRecapMatch[],
  now: Date,
): HeroPrompt | null {
  const cutoffMs = now.getTime() - 7 * DAY_MS;
  let gamesThisWeek = 0;
  for (const match of matches) {
    if (match.completedAt.getTime() >= cutoffMs && match.completedAt.getTime() <= now.getTime()) {
      gamesThisWeek += 1;
    }
  }
  if (gamesThisWeek < 4) return null;
  return {
    kind: "momentum",
    text: `${gamesThisWeek} games this week. Keep the rally going!`,
  };
}

export function getFallbackHeroPrompt(accountId: string, now: Date = new Date()): HeroPrompt {
  const hash = hashSeed(`${accountId}:${dayKeyUtc(now)}`);
  return EVERGREEN_HERO_PROMPTS[hash % EVERGREEN_HERO_PROMPTS.length];
}

export function getHomeHeroRellyPose(prompt: Pick<HeroPrompt, "kind">): "hyped" | "wave" {
  return prompt.kind === "milestone" ? "hyped" : "wave";
}

/**
 * Picks a meaningful, encouraging line for the signed-in home hero card.
 * Pure and deterministic for a given `(accountId, history, matches, now)`.
 */
export function selectHomeHeroPrompt({
  accountId,
  history,
  matches,
  now = new Date(),
}: HeroPromptInput): HeroPrompt {
  const hash = hashSeed(`${accountId}:${dayKeyUtc(now)}`);
  const totalGames = computeTotalGames(history, matches);
  const latestActivity = findLatestActivityDate(history, matches);
  const daysSinceLastPlayed = latestActivity
    ? Math.floor((now.getTime() - latestActivity.getTime()) / DAY_MS)
    : null;

  // 1. Approaching a game milestone (1-3 matches away) always takes priority.
  if (totalGames > 0) {
    const target = nextMilestoneAfter(totalGames);
    const remaining = target - totalGames;
    if (remaining >= 1 && remaining <= 3) {
      const noun = remaining === 1 ? "match" : "matches";
      return {
        kind: "milestone",
        prefix: "Milestone:",
        text: `${remaining} ${noun} away from your ${ordinal(target)} game!`,
      };
    }

    // Just hit a milestone within the last 7 days.
    if (isExactMilestone(totalGames) && daysSinceLastPlayed !== null && daysSinceLastPlayed <= 7) {
      return {
        kind: "milestone",
        prefix: "Milestone:",
        text: `${totalGames} games played! Ready for #${totalGames + 1}?`,
      };
    }
  }

  // 2. Gather applicable personal prompts from recent activity.
  const personalPrompts: HeroPrompt[] = [];

  const partnersPrompt = computeMonthlyPartnersPrompt(accountId, matches, now);
  if (partnersPrompt) personalPrompts.push(partnersPrompt);

  const streakPrompt = computeWinStreakPrompt(matches, now);
  if (streakPrompt) personalPrompts.push(streakPrompt);

  const momentumPrompt = computeWeeklyMomentumPrompt(matches, now);
  if (momentumPrompt) personalPrompts.push(momentumPrompt);

  if (totalGames > 0 && daysSinceLastPlayed !== null && daysSinceLastPlayed >= 7) {
    personalPrompts.push({
      kind: "comeback",
      text:
        daysSinceLastPlayed >= 21
          ? "Courts miss you. Ready for a comeback round?"
          : `It's been ${daysSinceLastPlayed} days — courts are waiting!`,
    });
  }

  if (personalPrompts.length > 0) {
    // Mix in evergreen prompts on ~1/3 of days so the hero stays fresh and playful.
    if (hash % 3 === 0) {
      return EVERGREEN_HERO_PROMPTS[Math.floor(hash / 3) % EVERGREEN_HERO_PROMPTS.length];
    }
    return personalPrompts[hash % personalPrompts.length];
  }

  if (totalGames === 0) {
    const pool = [...STARTER_HERO_PROMPTS, ...EVERGREEN_HERO_PROMPTS];
    return pool[hash % pool.length];
  }

  return EVERGREEN_HERO_PROMPTS[hash % EVERGREEN_HERO_PROMPTS.length];
}
