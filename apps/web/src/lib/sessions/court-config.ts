import type { SessionRecord } from "@/lib/domain/types";
import type { CourtChoice } from "@/lib/matchmaking/court-rebalance";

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
