import type { AttendanceRecord, MatchRecord, SessionRecord } from "@/lib/domain/types";

/**
 * Open play as its own aggregate (#230): one session, who is checked in, and the games
 * recorded in it, with the rules that hold between them. It knows nothing about rounds.
 * Storage still files the games under one hidden round per session (see
 * `open-play-store.ts`); that is a detail of the store, not of open play.
 *
 * Everything here is pure. A use case loads the aggregate from the store, asks it what a
 * change should be, and hands the answer back to the store to write.
 */

/** A session started more than this long ago counts as backdated: its games are timed from its start. */
export const OPEN_PLAY_BACKDATE_THRESHOLD_MS = 18 * 60 * 60 * 1000;

/** Active open play closes after this long with no new games or session activity. */
export const OPEN_PLAY_INACTIVITY_TIMEOUT_MS = 4 * 60 * 60 * 1000;

/** Games timed from the session start sit one minute after the latest earlier game. */
const ANCHORED_GAME_SPACING_MS = 60_000;

/** A recorded game: the stored match and who played on each side. */
export interface OpenPlayGameRecord {
  readonly match: MatchRecord;
  readonly team1PlayerIds: readonly string[];
  readonly team2PlayerIds: readonly string[];
}

/** A game before it is stored. The store files it and returns the full match. */
export interface NewOpenPlayGame {
  readonly id: string;
  readonly courtNumber: number;
  readonly team1Score: number;
  readonly team2Score: number;
  readonly completedAt: Date;
  readonly rated: boolean;
  readonly team1PlayerIds: readonly string[];
  readonly team2PlayerIds: readonly string[];
}

export interface GameLineup {
  readonly team1PlayerIds: readonly string[];
  readonly team2PlayerIds: readonly string[];
  readonly team1Score: number;
  readonly team2Score: number;
}

export interface OpenPlayState {
  readonly session: SessionRecord;
  readonly attendance: readonly AttendanceRecord[];
  readonly games: readonly OpenPlayGameRecord[];
  /**
   * When the session was last set up on the clock: created, or moved to a new date while
   * active. It counts as activity, so a backdated session doesn't close the moment it starts.
   * Null when nothing was recorded.
   */
  readonly recordedAt: Date | null;
}

/** The parts of open play its activity rules read. */
export interface OpenPlayActivity {
  readonly session: Pick<SessionRecord, "type" | "status" | "startedAt">;
  readonly recordedAt: Date | null;
  readonly games: readonly Pick<MatchRecord, "status" | "completedAt">[];
}

export type OpenPlayDecision<T> = { ok: true; value: T } | { ok: false; error: string };

export const NOT_CHECKED_IN_ERROR = "All players in a game must be currently checked in to the open play session.";

const refuse = (error: string) => ({ ok: false as const, error });
const allow = <T>(value: T) => ({ ok: true as const, value });

function latestGameCompletionMs(games: OpenPlayActivity["games"]): number {
  let latest = 0;
  for (const game of games) {
    if (game.status === "cancelled") continue;
    const completedMs = game.completedAt?.getTime() ?? 0;
    if (completedMs > latest) latest = completedMs;
  }
  return latest;
}

/** The last thing that happened: the start, the last setup on the clock, or the last game. */
export function openPlayLastActivityAt(activity: OpenPlayActivity): Date {
  return new Date(Math.max(
    activity.session.startedAt.getTime(),
    activity.recordedAt?.getTime() ?? 0,
    latestGameCompletionMs(activity.games),
  ));
}

/** An active open play session with no activity for the inactivity window should close. */
export function openPlayShouldAutoClose(activity: OpenPlayActivity, now: Date): boolean {
  if (activity.session.type !== "open_play" || activity.session.status !== "active") return false;
  return now.getTime() - openPlayLastActivityAt(activity).getTime() >= OPEN_PLAY_INACTIVITY_TIMEOUT_MS;
}

/**
 * When an inactive session closes: at its last game, or a minute after its start with no
 * games, and never later than now.
 */
export function openPlayAutoCloseEndedAt(activity: OpenPlayActivity, now: Date): Date {
  const minEndedMs = activity.session.startedAt.getTime() + 60_000;
  const latestGameMs = latestGameCompletionMs(activity.games);
  const candidateMs = latestGameMs > 0 ? Math.max(minEndedMs, latestGameMs) : minEndedMs;
  return new Date(Math.min(now.getTime(), candidateMs));
}

export class OpenPlaySession {
  private constructor(private readonly state: OpenPlayState) {}

  static fromState(state: OpenPlayState): OpenPlaySession {
    return new OpenPlaySession(state);
  }

  /**
   * A new session. Open play has no courts or rounds; the court columns get the fixed
   * values the session row has always held for open play.
   */
  static start(input: {
    readonly id: string;
    readonly groupId: string;
    readonly name?: string | null;
    readonly startedAt: Date;
    readonly recordedAt: Date;
    readonly checkedIn: readonly AttendanceRecord[];
  }): OpenPlaySession {
    const name = input.name?.trim() ? input.name.trim() : null;
    return new OpenPlaySession({
      session: {
        id: input.id,
        groupId: input.groupId,
        name,
        courtCount: 1,
        courtPlayerCounts: [4],
        status: "active",
        currentRoundNumber: 1,
        startedAt: input.startedAt,
        endedAt: null,
        version: 1,
        type: "open_play",
      },
      attendance: input.checkedIn,
      games: [],
      recordedAt: input.recordedAt,
    });
  }

  get session(): SessionRecord { return this.state.session; }
  get attendance(): readonly AttendanceRecord[] { return this.state.attendance; }
  get games(): readonly OpenPlayGameRecord[] { return this.state.games; }
  get recordedAt(): Date | null { return this.state.recordedAt; }

  private get activity(): OpenPlayActivity {
    return { session: this.session, recordedAt: this.recordedAt, games: this.games.map((g) => g.match) };
  }

  isBackdated(now: Date): boolean {
    return now.getTime() - this.session.startedAt.getTime() > OPEN_PLAY_BACKDATE_THRESHOLD_MS;
  }

  /** Games added now are timed from the session start, not the clock, once it ended or was backdated. */
  private timesGamesFromStart(now: Date): boolean {
    return this.session.status === "completed" || this.isBackdated(now);
  }

  isCheckedIn(playerId: string): boolean {
    return this.attendance.some((a) => a.playerId === playerId && a.leftRound === null);
  }

  /** Checked-in players who are still active members of the group. */
  presentPlayerIds(activeRosterIds: ReadonlySet<string>): Set<string> {
    return new Set(
      this.attendance.filter((a) => a.leftRound === null && activeRosterIds.has(a.playerId)).map((a) => a.playerId),
    );
  }

  /** Checking a player in, keeping the time they first joined if they were here before. */
  checkIn(playerId: string, now: Date): AttendanceRecord {
    const existing = this.attendance.find((a) => a.playerId === playerId);
    const joinedAt = existing?.joinedAt ?? (this.isBackdated(now) ? this.session.startedAt : now);
    return { sessionId: this.session.id, playerId, joinedRound: 1, leftRound: null, joinedAt, leftAt: null };
  }

  checkOut(playerId: string, now: Date): AttendanceRecord {
    const existing = this.attendance.find((a) => a.playerId === playerId);
    return {
      sessionId: this.session.id, playerId, joinedRound: 1, leftRound: 1,
      joinedAt: existing?.joinedAt ?? this.session.startedAt, leftAt: now,
    };
  }

  game(gameId: string): OpenPlayGameRecord | null {
    return this.games.find((g) => g.match.id === gameId) ?? null;
  }

  /**
   * A new game between checked-in players. It goes on the next court number unless one is
   * given. Its time is now, or, for a session that ended or was backdated, a minute after
   * the latest earlier game, so games keep their order inside the session's time.
   * `recordedAt` is the session's setup time after this game: unchanged if it had one, and
   * otherwise the start (timed from the start) or now.
   */
  recordGame(
    input: GameLineup & { readonly id: string; readonly courtNumber?: number },
    activeRosterIds: ReadonlySet<string>,
    now: Date,
  ): OpenPlayDecision<{ game: NewOpenPlayGame; recordedAt: Date }> {
    const present = this.presentPlayerIds(activeRosterIds);
    if ([...input.team1PlayerIds, ...input.team2PlayerIds].some((id) => !present.has(id))) {
      return refuse(NOT_CHECKED_IN_ERROR);
    }
    const maxCourt = this.games.reduce((max, g) => Math.max(max, g.match.courtNumber), 0);
    const fromStart = this.timesGamesFromStart(now);
    const completedAt = fromStart
      ? new Date(
          this.games.reduce((max, g) => Math.max(max, g.match.completedAt?.getTime() ?? 0), this.session.startedAt.getTime())
            + ANCHORED_GAME_SPACING_MS,
        )
      : now;
    return allow({
      game: {
        id: input.id,
        courtNumber: input.courtNumber ?? maxCourt + 1,
        team1Score: input.team1Score,
        team2Score: input.team2Score,
        completedAt,
        rated: isRatedLineup(input),
        team1PlayerIds: input.team1PlayerIds,
        team2PlayerIds: input.team2PlayerIds,
      },
      recordedAt: this.recordedAt ?? (fromStart ? this.session.startedAt : now),
    });
  }

  /**
   * A recorded game with new players or scores. A player may stay in the game after
   * checking out; anyone added must be checked in. The game keeps its time.
   */
  reviseGame(
    gameId: string,
    input: GameLineup,
    activeRosterIds: ReadonlySet<string>,
    now: Date,
  ): OpenPlayDecision<OpenPlayGameRecord> {
    const existing = this.game(gameId);
    if (!existing) return refuse("Match not found.");
    const present = this.presentPlayerIds(activeRosterIds);
    const alreadyInGame = new Set([...existing.team1PlayerIds, ...existing.team2PlayerIds]);
    if ([...input.team1PlayerIds, ...input.team2PlayerIds].some((id) => !present.has(id) && !alreadyInGame.has(id))) {
      return refuse(NOT_CHECKED_IN_ERROR);
    }
    return allow({
      match: {
        ...existing.match,
        team1Score: input.team1Score,
        team2Score: input.team2Score,
        status: "completed",
        completedAt: existing.match.completedAt ?? now,
        rated: isRatedLineup(input),
      },
      team1PlayerIds: input.team1PlayerIds,
      team2PlayerIds: input.team2PlayerIds,
    });
  }

  /**
   * When ending the session now stops it: now, or for a backdated session its last game
   * (at least a minute after its start), so its time doesn't stretch to today.
   */
  endedAt(now: Date): Date {
    if (!this.isBackdated(now)) return now;
    return new Date(Math.max(
      this.session.startedAt.getTime() + 60_000,
      this.games.reduce((max, g) => Math.max(max, g.match.completedAt?.getTime() ?? 0), this.session.startedAt.getTime()),
    ));
  }

  shouldAutoClose(now: Date): boolean {
    return openPlayShouldAutoClose(this.activity, now);
  }

  autoCloseEndedAt(now: Date): Date {
    return openPlayAutoCloseEndedAt(this.activity, now);
  }

  /**
   * The session moved to start at `startedAt`: its end and every game shift by the same
   * amount, so they keep their place in it. An active session counts the move as activity.
   */
  movedTo(startedAt: Date, now: Date): OpenPlaySession {
    const deltaMs = startedAt.getTime() - this.session.startedAt.getTime();
    const shift = (date: Date | null) => (date ? new Date(date.getTime() + deltaMs) : null);
    return new OpenPlaySession({
      session: { ...this.session, startedAt, endedAt: shift(this.session.endedAt) },
      attendance: this.attendance,
      games: this.games.map((g) => ({ ...g, match: { ...g.match, completedAt: shift(g.match.completedAt) } })),
      recordedAt: this.session.status === "active" ? now : shift(this.recordedAt),
    });
  }
}

/** Only a 2 v 2 game counts toward ratings. */
function isRatedLineup(lineup: Pick<GameLineup, "team1PlayerIds" | "team2PlayerIds">): boolean {
  return lineup.team1PlayerIds.length === 2 && lineup.team2PlayerIds.length === 2;
}
