import type { MatchRecord, RoundRecord, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";

/** The parts of a round the inactivity rules read; a full StartedRoundRecord fits (#234). */
type ActivityRound = {
  readonly round: Pick<RoundRecord, "status" | "createdAt" | "completedAt" | "version">;
  readonly matches: readonly Pick<MatchRecord, "status" | "completedAt">[];
};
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
  startedRounds: readonly ActivityRound[],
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
  startedRounds: readonly ActivityRound[],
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
  startedRounds: readonly ActivityRound[],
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

/**
 * What an inactive Open Play session looks like once it is closed: the session
 * completed at `endedAt`, and every started round completed with it. Pure; the
 * persisted close below writes exactly this.
 */
function closedOpenPlayState<R extends ActivityRound>(
  session: SessionRecord,
  startedRounds: readonly R[],
  now: Date,
): { session: SessionRecord; startedRounds: R[] } {
  const endedAt = computeOpenPlayAutoCloseEndedAt(session, startedRounds, now);
  return {
    session: { ...session, status: "completed", endedAt, version: session.version + 1 },
    startedRounds: startedRounds.map(sr =>
      sr.round.status === "started"
        ? { ...sr, round: { ...sr.round, status: "completed", completedAt: endedAt, version: sr.round.version + 1 } }
        : sr),
  };
}

/**
 * Read-side view of an Open Play session (#231): pages and polling show a session
 * past the inactivity window as closed without writing anything. The row itself is
 * closed by the next write that touches the session (see `loadOpenPlaySessionForWrite`)
 * or the group's next session start.
 */
export function viewOpenPlaySession<R extends ActivityRound>(
  session: SessionRecord,
  startedRounds: readonly R[],
  now: Date,
): { session: SessionRecord; startedRounds: readonly R[] } {
  if (!shouldAutoCloseOpenPlay(session, startedRounds, now)) {
    return { session, startedRounds };
  }
  return closedOpenPlayState(session, startedRounds, now);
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

    const closedState = closedOpenPlayState(freshSession, freshRounds, now);
    for (let index = 0; index < freshRounds.length; index++) {
      if (freshRounds[index].round.status === "started") {
        await transaction.updateRound(closedState.startedRounds[index].round, freshRounds[index].round.version);
      }
    }
    await transaction.updateSession(closedState.session, freshSession.version);
    await replayRatingsAndSynergies(freshSession.groupId, transaction);
    closed = true;
    return closedState.session;
  });

  return { session: updatedSession, closed };
}

/**
 * Loads a session for an action that is about to change it, first closing it if it
 * has passed the Open Play inactivity window, so writes see the same closed session
 * that pages show.
 */
export async function loadOpenPlaySessionForWrite(
  repository: DomainRepository,
  sessionId: string,
  now: Date,
): Promise<SessionRecord | null> {
  const session = await repository.getSession(sessionId);
  if (!session) return null;
  return (await autoCloseOpenPlaySessionIfInactive(repository, session, now)).session;
}
