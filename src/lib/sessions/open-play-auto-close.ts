import type { SessionRecord, StartedRoundRecord } from "@/lib/domain/types";
import type { DomainRepository } from "@/lib/domain/repositories";
import { replayRatingsAndSynergies } from "@/lib/domain/synergy-replay";

/**
 * Active Open Play sessions automatically finalize after 4 hours with no new games
 * or recent session creation activity, so hosts can leave early without cutting off
 * remaining players or leaving stale sessions dangling.
 */
export const OPEN_PLAY_INACTIVITY_TIMEOUT_MS = 4 * 60 * 60 * 1000;

/**
 * Returns the most recent activity timestamp for an Open Play session across
 * session start, round creation (wall-clock creation time for backdated sessions),
 * and non-cancelled match completions.
 */
export function getOpenPlayLastActivityAt(
  session: SessionRecord,
  startedRounds: readonly StartedRoundRecord[],
): Date {
  let latestMs = session.startedAt.getTime();
  for (const sr of startedRounds) {
    if (sr.round.createdAt.getTime() > latestMs) {
      latestMs = sr.round.createdAt.getTime();
    }
    for (const match of sr.matches) {
      if (match.status === "cancelled") continue;
      const completedMs = match.completedAt?.getTime();
      if (completedMs && completedMs > latestMs) {
        latestMs = completedMs;
      }
    }
  }
  return new Date(latestMs);
}

export function shouldAutoCloseOpenPlay(
  session: SessionRecord,
  startedRounds: readonly StartedRoundRecord[],
  now: Date,
): boolean {
  if (session.type !== "open_play" || session.status !== "active") {
    return false;
  }
  const lastActivityAt = getOpenPlayLastActivityAt(session, startedRounds);
  return now.getTime() - lastActivityAt.getTime() >= OPEN_PLAY_INACTIVITY_TIMEOUT_MS;
}

/**
 * Computes the finalized `endedAt` timestamp for an auto-closed Open Play session:
 * anchored to the last recorded game (or start + 1 minute if no games were logged),
 * clamped so it never exceeds `now`.
 */
export function computeOpenPlayAutoCloseEndedAt(
  session: SessionRecord,
  startedRounds: readonly StartedRoundRecord[],
  now: Date,
): Date {
  let latestMatchMs = 0;
  for (const sr of startedRounds) {
    for (const match of sr.matches) {
      if (match.status === "cancelled") continue;
      const completedMs = match.completedAt?.getTime() ?? 0;
      if (completedMs > latestMatchMs) {
        latestMatchMs = completedMs;
      }
    }
  }

  const minEndedMs = session.startedAt.getTime() + 60_000;
  const candidateMs = latestMatchMs > 0 ? Math.max(minEndedMs, latestMatchMs) : minEndedMs;
  return new Date(Math.min(now.getTime(), candidateMs));
}

export async function autoCloseOpenPlaySessionIfInactive(
  repository: DomainRepository,
  session: SessionRecord,
  now: Date,
  preloadedRounds?: readonly StartedRoundRecord[],
): Promise<{ session: SessionRecord; closed: boolean }> {
  if (session.type !== "open_play" || session.status !== "active") {
    return { session, closed: false };
  }

  const initialRounds = preloadedRounds ?? (await repository.listStartedRounds(session.id));
  if (!shouldAutoCloseOpenPlay(session, initialRounds, now)) {
    return { session, closed: false };
  }

  let closed = false;
  const updatedSession = await repository.transaction(async (transaction) => {
    await transaction.lockSynergyState();
    const freshSession = await transaction.getSession(session.id);
    if (!freshSession || freshSession.status !== "active" || freshSession.type !== "open_play") {
      return freshSession ?? session;
    }

    const freshRounds = await transaction.listStartedRounds(freshSession.id);
    if (!shouldAutoCloseOpenPlay(freshSession, freshRounds, now)) {
      return freshSession;
    }

    const endedAt = computeOpenPlayAutoCloseEndedAt(freshSession, freshRounds, now);

    for (const sr of freshRounds) {
      if (sr.round.status === "started") {
        await transaction.updateRound({
          ...sr.round,
          status: "completed",
          completedAt: endedAt,
          version: sr.round.version + 1,
        });
      }
    }

    const completedSession: SessionRecord = {
      ...freshSession,
      status: "completed",
      endedAt,
      version: freshSession.version + 1,
    };
    await transaction.updateSession(completedSession);
    await replayRatingsAndSynergies(freshSession.groupId, transaction);
    closed = true;
    return completedSession;
  });

  return { session: updatedSession, closed };
}
