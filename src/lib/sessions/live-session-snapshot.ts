import type {
  AttendanceRecord,
  PlayerRecord,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";

/**
 * What a regular session's watchers need when the live stamp changes (#233): the same
 * session, roster, attendance and started rounds the session page loads. The live-stamp poll
 * sends it so the screen can apply it in place instead of re-rendering the whole page.
 */
export interface LiveSessionSnapshot {
  readonly session: SessionRecord;
  readonly players: readonly PlayerRecord[];
  readonly attendance: readonly AttendanceRecord[];
  readonly startedRounds: readonly StartedRoundRecord[];
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function toDateOrNull(value: Date | string | null): Date | null {
  return value === null ? null : toDate(value);
}

/** Revives the date fields that are present, leaving absent optional ones absent. */
function reviveOptionalDates<T extends object, K extends keyof T>(record: T, keys: readonly K[]): T {
  const revived = { ...record };
  for (const key of keys) {
    const value = record[key] as unknown;
    if (value === undefined) continue;
    (revived as Record<K, unknown>)[key] = value === null ? null : toDate(value as Date | string);
  }
  return revived;
}

/**
 * Turns the poll's date strings back into Dates, as the page's server render provides them.
 * Takes the parsed JSON, whose dates are strings typed as Dates.
 */
export function reviveLiveSessionSnapshot(payload: LiveSessionSnapshot): LiveSessionSnapshot {
  return {
    session: reviveOptionalDates(
      { ...payload.session, startedAt: toDate(payload.session.startedAt), endedAt: toDateOrNull(payload.session.endedAt) },
      ["recordedAt"],
    ),
    players: payload.players,
    attendance: payload.attendance.map((record) => reviveOptionalDates(record, ["joinedAt", "leftAt"])),
    startedRounds: payload.startedRounds.map((started) => ({
      ...started,
      round: {
        ...started.round,
        createdAt: toDate(started.round.createdAt),
        startedAt: toDate(started.round.startedAt),
        completedAt: toDateOrNull(started.round.completedAt),
      },
      matches: started.matches.map((match) => ({ ...match, completedAt: toDateOrNull(match.completedAt) })),
    })),
  };
}

/** The live-stamp poll's answer. `snapshot` comes only when the client sent a stale stamp. */
export interface LiveStampPollResult {
  readonly stamp: string;
  readonly snapshot?: LiveSessionSnapshot;
}

export type LiveSessionPollStep =
  | { readonly kind: "unchanged" }
  /** Show the snapshot; `refresh` when the session just ended, for the completed view's data. */
  | { readonly kind: "apply"; readonly snapshot: LiveSessionSnapshot; readonly refresh: boolean }
  /** The server changed but sent no snapshot: fall back to refreshing the page. */
  | { readonly kind: "refresh" };

/** What a watcher's screen does with one poll answer, given the stamp and status it shows. */
export function liveSessionPollStep(
  shown: { readonly stamp: string; readonly status: LiveSessionSnapshot["session"]["status"] },
  result: LiveStampPollResult,
): LiveSessionPollStep {
  if (result.stamp === shown.stamp) return { kind: "unchanged" };
  if (!result.snapshot) return { kind: "refresh" };
  const snapshot = reviveLiveSessionSnapshot(result.snapshot);
  return { kind: "apply", snapshot, refresh: shown.status === "active" && snapshot.session.status === "completed" };
}
