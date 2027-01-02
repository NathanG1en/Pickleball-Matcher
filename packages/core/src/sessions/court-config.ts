import type { SessionRecord } from "../domain/types";
import type { CourtChoice } from "../matchmaking/court-rebalance";

/** Players on one court: doubles, 2v1 or singles. */
export type CourtSize = 2 | 3 | 4;

/** A court setup being edited: how many courts are active and each court's size. */
export interface CourtSetup {
  readonly courts: number;
  /** One size per court; may run longer than `courts` while editing. */
  readonly sizes: CourtSize[];
}

/** The most courts the present players can fill: two each, at least one, at most 32. */
export function maxCourtsFor(presentCount: number): number {
  return Math.min(32, Math.max(1, Math.floor(presentCount / 2)));
}

/** The session's saved sizes, or doubles on every court when they don't match its court count. */
export function sessionCourtSizes(session: Pick<SessionRecord, "courtCount" | "courtPlayerCounts">): CourtSize[] {
  return session.courtPlayerCounts && session.courtPlayerCounts.length === session.courtCount
    ? [...session.courtPlayerCounts]
    : Array.from({ length: session.courtCount }, () => 4 as const);
}

/** Spots on the active courts. */
export function courtCapacity({ courts, sizes }: CourtSetup): number {
  return sizes.slice(0, courts).reduce((sum, s) => sum + s, 0);
}

/** One court fewer, dropping the last court's size; null at one court. */
export function removeCourt({ courts, sizes }: CourtSetup): CourtSetup | null {
  if (courts <= 1) return null;
  const nextCourts = courts - 1;
  return { courts: nextCourts, sizes: sizes.slice(0, nextCourts) };
}

/**
 * One court more, sized for the players the active courts don't already hold (doubles when four
 * or more remain, else 2v1, else singles); null when the present players can't fill another.
 */
export function addCourt({ courts, sizes }: CourtSetup, presentCount: number): CourtSetup | null {
  if (courts >= maxCourtsFor(presentCount)) return null;
  const remainingPlayers = presentCount - sizes.slice(0, courts).reduce((sum, s) => sum + s, 0);
  const nextSize: CourtSize = remainingPlayers >= 4 ? 4 : remainingPlayers >= 3 ? 3 : 2;
  return { courts: courts + 1, sizes: [...sizes.slice(0, courts), nextSize] };
}

/** The same setup with one court's size changed. */
export function resizeCourt({ courts, sizes }: CourtSetup, index: number, size: CourtSize): CourtSetup {
  const next = [...sizes];
  next[index] = size;
  return { courts, sizes: next };
}

/** Whether a suggested preset is exactly the active setup. */
export function isCourtChoiceCurrent(choice: CourtChoice, { courts, sizes }: CourtSetup): boolean {
  const current = sizes.slice(0, courts);
  return (
    choice.courtCount === courts &&
    choice.courts.length === current.length &&
    choice.courts.every((s, i) => s === current[i])
  );
}

/** Whether the setup differs from the session's saved one, reading a missing size as doubles. */
export function isCourtSetupChanged(
  { courts, sizes }: CourtSetup,
  session: Pick<SessionRecord, "courtCount" | "courtPlayerCounts">,
): boolean {
  if (courts !== session.courtCount) return true;
  const savedSizes = Array.from({ length: session.courtCount }, (_, i) => session.courtPlayerCounts?.[i] ?? 4);
  return savedSizes.some((size, i) => (sizes[i] ?? 4) !== size);
}

/** Courts for a first guess: one per four players, plus one when two or more are left over. */
export function idealCourtCount(playerCount: number): number {
  return Math.floor(playerCount / 4) + (playerCount % 4 >= 2 ? 1 : 0);
}

/** Spreads the players over the courts, filling doubles first and leaving at least two per court. */
export function spreadPlayers(playerCount: number, courts: number): CourtSize[] {
  let remaining = playerCount;
  return Array.from({ length: courts }, (_, index) => {
    const courtsLeft = courts - index - 1;
    const minThis = Math.max(2, remaining - courtsLeft * 4);
    const maxThis = Math.min(4, remaining - courtsLeft * 2);
    const size = Math.min(4, Math.max(2, Math.max(minThis, Math.min(4, maxThis)))) as CourtSize;
    remaining -= size;
    return size;
  });
}

/**
 * The setup after the number of selected players changes before a session starts. It adds courts
 * once two or more players have no spot, and drops courts the players can no longer fill.
 */
export function fitCourtsToPlayers(setup: CourtSetup, playerCount: number, maxCourts = 32): CourtSetup {
  const { courts, sizes } = setup;
  const fillable = Math.min(maxCourts, Math.floor(playerCount / 2));
  if (playerCount >= courts * 4 + 2 && courts < fillable) {
    const target = Math.min(fillable, Math.max(courts + 1, idealCourtCount(playerCount)));
    return { courts: target, sizes: spreadPlayers(playerCount, target) };
  }
  const most = Math.max(1, Math.floor(playerCount / 2));
  return courts > most ? { courts: most, sizes: sizes.slice(0, most) } : setup;
}

/** One court fewer before a session starts; the rest become doubles when the players fill them. */
export function removeSetupCourt({ courts, sizes }: CourtSetup, playerCount: number): CourtSetup {
  if (courts <= 1) return { courts, sizes };
  const next = courts - 1;
  return {
    courts: next,
    sizes: next * 4 <= playerCount ? Array.from({ length: next }, () => 4 as const) : sizes.slice(0, next),
  };
}
