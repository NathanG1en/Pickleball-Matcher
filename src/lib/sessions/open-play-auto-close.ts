import {
  OPEN_PLAY_INACTIVITY_TIMEOUT_MS,
  openPlayAutoCloseEndedAt,
  openPlayShouldAutoClose,
  type OpenPlayActivity,
} from "@/lib/domain/open-play";
import { openPlayStore, type OpenPlayStoreRepository } from "@/lib/domain/open-play-store";
import type { PlayRepository, ReplayRepository, Transactional } from "@/lib/domain/repositories";
import { replayRatingsAndSynergies } from "@/lib/domain/synergy-replay";
import type { SessionGameRecord, SessionRecord } from "@/lib/domain/types";

/**
 * Active Open Play sessions automatically finalize after 4 hours with no new games
 * or recent session creation activity, so hosts can leave early without cutting off
 * remaining players or leaving stale sessions dangling. The rules live on the open play
 * aggregate (#230); these helpers apply them to what pages and polling read.
 */
export { OPEN_PLAY_INACTIVITY_TIMEOUT_MS };

/** The parts of a game the inactivity rules read; a SessionGame fits (#234). */
type ActivityGame = { readonly game: Pick<SessionGameRecord, "status" | "completedAt"> };

function activityOf(session: SessionRecord, games: readonly ActivityGame[]): OpenPlayActivity {
  return { session, recordedAt: session.recordedAt ?? null, games: games.map((g) => g.game) };
}

export function shouldAutoCloseOpenPlay(session: SessionRecord, games: readonly ActivityGame[], now: Date): boolean {
  return openPlayShouldAutoClose(activityOf(session, games), now);
}

/**
 * Read-side view of an Open Play session (#231): pages and polling show a session
 * past the inactivity window as closed, at its last game, without writing anything. The
 * row itself is closed by the next write that touches the session
 * (`autoCloseOpenPlaySessionIfInactive`) or the group's next session start.
 */
export function viewOpenPlaySession(session: SessionRecord, games: readonly ActivityGame[], now: Date): SessionRecord {
  if (!shouldAutoCloseOpenPlay(session, games, now)) return session;
  const endedAt = openPlayAutoCloseEndedAt(activityOf(session, games), now);
  return { ...session, status: "completed", endedAt, version: session.version + 1 };
}

/** What closing an inactive session needs: the open play store, its sync read and a replay (#290). */
export type OpenPlayAutoCloseSteps = OpenPlayStoreRepository &
  Pick<PlayRepository, "listOpenPlaySyncGames"> &
  ReplayRepository;
export type OpenPlayAutoCloseRepository = Transactional<OpenPlayAutoCloseSteps>;

export async function autoCloseOpenPlaySessionIfInactive(
  repository: OpenPlayAutoCloseRepository,
  session: SessionRecord,
  now: Date,
): Promise<{ session: SessionRecord; closed: boolean }> {
  if (session.type !== "open_play" || session.status !== "active") {
    return { session, closed: false };
  }
  if (!shouldAutoCloseOpenPlay(session, await repository.listOpenPlaySyncGames(session.id), now)) {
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
