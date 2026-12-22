import type { MatchRecord, RoundRecord, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";
import {
  OPEN_PLAY_INACTIVITY_TIMEOUT_MS,
  openPlayAutoCloseEndedAt,
  openPlayShouldAutoClose,
  type OpenPlayActivity,
} from "@/lib/domain/open-play";
import { openPlayRecordedAtFromRounds, openPlayStore } from "@/lib/domain/open-play-store";
import type { DomainRepository } from "@/lib/domain/repositories";
import { replayRatingsAndSynergies } from "@/lib/domain/synergy-replay";

/** The parts of a round the inactivity rules read; a full StartedRoundRecord fits (#234). */
type ActivityRound = {
  readonly round: Pick<RoundRecord, "status" | "createdAt" | "completedAt" | "version">;
  readonly matches: readonly Pick<MatchRecord, "status" | "completedAt">[];
};

/**
 * Active Open Play sessions automatically finalize after 4 hours with no new games
 * or recent session creation activity, so hosts can leave early without cutting off
 * remaining players or leaving stale sessions dangling. The rules live on the open play
 * aggregate (#230); these helpers apply them to the round-shaped data pages still read.
 */
export { OPEN_PLAY_INACTIVITY_TIMEOUT_MS };

function activityOf(session: SessionRecord, startedRounds: readonly ActivityRound[]): OpenPlayActivity {
  return {
    session,
    recordedAt: openPlayRecordedAtFromRounds(startedRounds),
    games: startedRounds.flatMap((sr) => sr.matches),
  };
}

export function shouldAutoCloseOpenPlay(
  session: SessionRecord,
  startedRounds: readonly ActivityRound[],
  now: Date,
): boolean {
  return openPlayShouldAutoClose(activityOf(session, startedRounds), now);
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
  const endedAt = openPlayAutoCloseEndedAt(activityOf(session, startedRounds), now);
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
 * closed by the next write that touches the session (`autoCloseOpenPlaySessionIfInactive`)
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
    const store = openPlayStore(transaction);
    const fresh = await store.load(session.id);
    if (!fresh) return session;
    if (fresh.session.status !== "active" || !fresh.shouldAutoClose(now)) return fresh.session;

    const closedSession = await store.saveEnded(fresh, fresh.autoCloseEndedAt(now));
    await replayRatingsAndSynergies(fresh.session.groupId, transaction);
    closed = true;
    return closedSession;
  });

  return { session: updatedSession, closed };
}
