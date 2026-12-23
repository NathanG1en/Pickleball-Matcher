import { AuthorizationError } from "@/lib/auth/authorize";
import { can, type GroupAccess } from "@/lib/auth/group-access";
import { OpenPlaySession, type GameLineup } from "@/lib/domain/open-play";
import { openPlayStore, type OpenPlayStore } from "@/lib/domain/open-play-store";
import type { DomainRepository } from "@/lib/domain/repositories";
import { replayRatingsAndSynergies } from "@/lib/domain/synergy-replay";
import type {
  AttendanceRecord,
  NewRosterEntry,
  PlayerRecord,
  SessionGameRecord,
  SessionRecord,
  SessionServiceDependencies,
} from "@/lib/domain/types";
import { autoCloseOpenPlaySessionIfInactive } from "@/lib/sessions/open-play-auto-close";

/**
 * Open play changes (#225). Each method is one use case: it loads the session, applies the
 * group policy (#226), validates and writes inside a single transaction, so a failure leaves
 * nothing half-written and a check can't go stale before its write. Server actions only parse
 * input, build the caller's GroupAccess and revalidate pages.
 *
 * The rules of open play itself (who counts as present, how games are timed and numbered,
 * when a session ends) belong to the OpenPlaySession aggregate (#230), and the store loads and
 * saves it. This service adds the group policy and the rating replay around them.
 *
 * Expected refusals come back as `{ ok: false, error }` with the messages the actions have
 * always shown; anything unexpected throws and rolls the transaction back.
 */

export type OpenPlayResult<T> = { ok: true; data: T } | { ok: false; error: string };

export const SESSION_REVISION_WINDOW_CLOSED_ERROR = "The editing window for this session has closed.";

const fail = (error: string) => ({ ok: false as const, error });
const done = <T>(data: T) => ({ ok: true as const, data });

export interface GameInput extends GameLineup {
  readonly groupId: string;
  readonly sessionId: string;
  readonly team1PlayerIds: readonly string[];
  readonly team2PlayerIds: readonly string[];
}

export class OpenPlayService {
  constructor(
    private readonly repository: DomainRepository,
    private readonly dependencies: SessionServiceDependencies,
  ) {}

  private store(repository: DomainRepository): OpenPlayStore {
    return openPlayStore(repository);
  }

  /** The session as a write sees it: one past the inactivity window is closed first (#231). */
  private async load(repository: DomainRepository, store: OpenPlayStore, sessionId: string): Promise<OpenPlaySession | null> {
    const now = this.dependencies.now();
    const openPlay = await store.load(sessionId);
    if (!openPlay || !openPlay.shouldAutoClose(now)) return openPlay;
    // Close it behind the rating lock, checking again once the lock is held.
    await repository.lockSynergyState();
    const fresh = await store.load(sessionId);
    if (!fresh || !fresh.shouldAutoClose(now)) return fresh;
    await store.saveEnded(fresh, fresh.autoCloseEndedAt(now));
    await replayRatingsAndSynergies(fresh.session.groupId, repository);
    return store.load(sessionId);
  }

  /** Who may revise an ended session, with the message each action shows when refused. */
  private async revisionRefusal(access: GroupAccess, session: SessionRecord, forbidden: string): Promise<string | null> {
    const decision = await can(access, "revise_completed_session", { endedAt: session.endedAt, now: this.dependencies.now() });
    if (decision.allowed) return null;
    return decision.reason === "window_closed" ? SESSION_REVISION_WINDOW_CLOSED_ERROR : forbidden;
  }

  /**
   * An active or ended open play session of this group, and whether the caller may change it:
   * anyone who can open it while it runs (#219), and revisers once it has ended.
   */
  private async changeableSession(
    repository: DomainRepository,
    store: OpenPlayStore,
    access: GroupAccess,
    groupId: string,
    sessionId: string,
    endedRefusal: string,
    options: { checkViewWhileActive: boolean },
  ): Promise<OpenPlayResult<OpenPlaySession>> {
    const openPlay = await this.load(repository, store, sessionId);
    if (!openPlay || openPlay.session.groupId !== groupId) return fail("Open play session not found.");
    const { session } = openPlay;
    if (session.status !== "active" && session.status !== "completed") return fail("Active open play session not found.");
    if (session.status === "active" && options.checkViewWhileActive && !(await can(access, "view_session")).allowed) {
      return fail("Open play session not found.");
    }
    if (session.status === "completed") {
      const refusal = await this.revisionRefusal(access, session, endedRefusal);
      if (refusal) return fail(refusal);
    }
    return done(openPlay);
  }

  /** An active open play session of this group. */
  private async activeSession(
    repository: DomainRepository,
    store: OpenPlayStore,
    groupId: string,
    sessionId: string,
  ): Promise<OpenPlaySession | null> {
    const openPlay = await this.load(repository, store, sessionId);
    if (!openPlay || openPlay.session.groupId !== groupId || openPlay.session.status !== "active") return null;
    return openPlay;
  }

  /** While a session runs, only organizers and checked-in players change its games. */
  private async liveGameRefusal(access: GroupAccess, openPlay: OpenPlaySession, message: string): Promise<string | null> {
    if (await access.isOrganizer()) return null;
    const callerPlayer = await access.accountPlayer();
    return callerPlayer && openPlay.isCheckedIn(callerPlayer.id) ? null : message;
  }

  private async activeRosterIds(repository: DomainRepository, groupId: string): Promise<Set<string>> {
    return new Set((await repository.listPlayers(groupId, { includeInactive: false })).map((p) => p.id));
  }

  async start(
    access: GroupAccess,
    input: { groupId: string; name?: string; startedAt?: string },
  ): Promise<OpenPlayResult<SessionRecord>> {
    if (!(await can(access, "start_open_play")).allowed) {
      return fail("Only group organizers can start an open play session.");
    }

    const now = this.dependencies.now();
    let sessionStartedAt = now;
    if (input.startedAt) {
      if (!(await access.isOrganizer())) return fail("Only organizers can backdate an open play session.");
      const parsedDate = new Date(input.startedAt);
      if (Number.isNaN(parsedDate.getTime())) return fail("Invalid session date.");
      if (parsedDate.getTime() > now.getTime() + 60_000) return fail("Session date cannot be in the future.");
      sessionStartedAt = parsedDate;
    }

    // The check, auto-close and insert run behind a per-group lock, so two concurrent
    // starts can't both pass the active-session check.
    const session = await this.repository.transaction(async (repository) => {
      await repository.lockGroupSessionStart(input.groupId);
      const activeSession = (await repository.listSessions(input.groupId)).find((s) => s.status === "active");
      if (activeSession) {
        if (activeSession.type !== "open_play") return null;
        if (!(await autoCloseOpenPlaySessionIfInactive(repository, activeSession, now)).closed) return null;
      }

      const groupPlayers = await repository.listPlayers(input.groupId, { includeInactive: false });
      const callerPlayer = access.accountId ? groupPlayers.find((p) => p.accountId === access.accountId) : null;
      const sessionId = this.dependencies.nextId("session");
      const checkedIn: AttendanceRecord[] = callerPlayer
        ? [{ sessionId, playerId: callerPlayer.id, joinedRound: 1, leftRound: null, joinedAt: sessionStartedAt, leftAt: null }]
        : [];
      const openPlay = OpenPlaySession.start({
        id: sessionId,
        groupId: input.groupId,
        name: input.name,
        startedAt: sessionStartedAt,
        recordedAt: now,
        checkedIn,
      });
      await this.store(repository).create(openPlay);
      return openPlay.session;
    });
    return session ? done(session) : fail("An active session is already in progress for this group.");
  }

  /** The caller checks themself in, as their account's player or this device's guest. */
  async join(access: GroupAccess, input: { groupId: string; sessionId: string }): Promise<OpenPlayResult<SessionRecord>> {
    return this.repository.transaction(async (repository) => {
      const groupPlayers = await repository.listPlayers(input.groupId, { includeInactive: false });
      const guestPlayerId = access.accountId ? null : await access.guestPlayerId();
      const player = access.accountId
        ? groupPlayers.find((p) => p.accountId === access.accountId)
        : (guestPlayerId ? groupPlayers.find((p) => p.id === guestPlayerId) : null);
      if (!player) return fail("You must be a member of this group to join.");

      const openPlay = await this.activeSession(repository, this.store(repository), input.groupId, input.sessionId);
      if (!openPlay) return fail("Active open play session not found.");

      await repository.saveAttendance(openPlay.checkIn(player.id, this.dependencies.now()));
      return done(openPlay.session);
    });
  }

  async addPlayer(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; playerId: string },
  ): Promise<OpenPlayResult<SessionRecord>> {
    return this.repository.transaction(async (repository) => {
      const changeable = await this.changeableSession(repository, this.store(repository), access, input.groupId,
        input.sessionId, "Only organizers can add players to an ended session.", { checkViewWhileActive: true });
      if (!changeable.ok) return changeable;
      const openPlay = changeable.data;

      const player = (await repository.listPlayers(input.groupId, { includeInactive: false })).find((p) => p.id === input.playerId);
      if (!player) return fail("Player not found in group.");

      await repository.saveAttendance(openPlay.checkIn(player.id, this.dependencies.now()));
      return done(openPlay.session);
    });
  }

  /** Adds a new guest to the roster and checks them in: both or neither. */
  async addGuest(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; guest: NewRosterEntry; initialRating: number },
  ): Promise<OpenPlayResult<{ session: SessionRecord; guest: PlayerRecord }>> {
    return this.repository.transaction(async (repository) => {
      const changeable = await this.changeableSession(repository, this.store(repository), access, input.groupId,
        input.sessionId, "Only organizers can add guests to an ended session.", { checkViewWhileActive: true });
      if (!changeable.ok) return changeable;
      const openPlay = changeable.data;

      await repository.createPlayer(input.guest, { initialRating: input.initialRating });
      await repository.saveAttendance(openPlay.checkIn(input.guest.id, this.dependencies.now()));
      const guest: PlayerRecord = {
        ...input.guest,
        initialRating: input.initialRating,
        rating: input.initialRating,
        ratedGamesPlayed: 0,
      };
      return done({ session: openPlay.session, guest });
    });
  }

  async removePlayer(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; playerId: string },
  ): Promise<OpenPlayResult<SessionRecord>> {
    return this.repository.transaction(async (repository) => {
      const openPlay = await this.activeSession(repository, this.store(repository), input.groupId, input.sessionId);
      if (!openPlay) return fail("Active open play session not found.");
      if (!(await can(access, "view_session")).allowed) return fail("Open play session not found.");

      await repository.saveAttendance(openPlay.checkOut(input.playerId, this.dependencies.now()));
      return done(openPlay.session);
    });
  }

  async submitGame(
    access: GroupAccess,
    input: GameInput & { courtNumber?: number },
  ): Promise<OpenPlayResult<{ session: SessionRecord; match: SessionGameRecord }>> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const store = this.store(repository);
      const changeable = await this.changeableSession(repository, store, access, input.groupId, input.sessionId,
        "Only organizers can add games to an ended session.", { checkViewWhileActive: true });
      if (!changeable.ok) return changeable;
      const openPlay = changeable.data;

      const decision = openPlay.recordGame(
        { ...input, id: this.dependencies.nextId("match") },
        await this.activeRosterIds(repository, input.groupId),
        this.dependencies.now(),
      );
      if (!decision.ok) return fail(decision.error);

      const match = await store.insertGame(openPlay, decision.value);
      await replayRatingsAndSynergies(input.groupId, repository);
      return done({ session: openPlay.session, match });
    });
  }

  async updateGame(
    access: GroupAccess,
    input: GameInput & { matchId: string },
  ): Promise<OpenPlayResult<{ session: SessionRecord; match: SessionGameRecord }>> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const store = this.store(repository);
      const changeable = await this.changeableSession(repository, store, access, input.groupId, input.sessionId,
        "Only organizers can edit games in an ended session.", { checkViewWhileActive: false });
      if (!changeable.ok) return changeable;
      const openPlay = changeable.data;
      if (openPlay.session.status === "active") {
        const refusal = await this.liveGameRefusal(access, openPlay,
          "You must be an organizer or checked into this session to edit games.");
        if (refusal) return fail(refusal);
      }

      // The game must belong to this session: the checks above are about this session only.
      const existing = openPlay.game(input.matchId);
      if (!existing) return fail("Match not found.");
      const decision = openPlay.reviseGame(
        input.matchId,
        input,
        await this.activeRosterIds(repository, input.groupId),
        this.dependencies.now(),
      );
      if (!decision.ok) return fail(decision.error);

      const match = await store.updateGame(decision.value, existing.match.version);
      await replayRatingsAndSynergies(input.groupId, repository);
      return done({ session: openPlay.session, match });
    });
  }

  async deleteGame(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; matchId: string },
  ): Promise<OpenPlayResult<{ session: SessionRecord; id: string }>> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const store = this.store(repository);
      const changeable = await this.changeableSession(repository, store, access, input.groupId, input.sessionId,
        "Only organizers can delete games from an ended session.", { checkViewWhileActive: false });
      if (!changeable.ok) return changeable;
      const openPlay = changeable.data;
      if (openPlay.session.status === "active") {
        const refusal = await this.liveGameRefusal(access, openPlay,
          "You must be an organizer or checked into this session to delete games.");
        if (refusal) return fail(refusal);
      }

      // Only a game of this session is deleted; any other id is treated as already gone.
      if (openPlay.game(input.matchId)) {
        await store.deleteGame(input.matchId);
        await replayRatingsAndSynergies(input.groupId, repository);
      }
      return done({ session: openPlay.session, id: input.matchId });
    });
  }

  async end(access: GroupAccess, input: { groupId: string; sessionId: string }): Promise<SessionRecord> {
    if (!(await can(access, "organize")).allowed) throw new AuthorizationError();
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const store = this.store(repository);
      // A session already past the inactivity window ends at its last game, as before (#231).
      const openPlay = await this.load(repository, store, input.sessionId);
      if (!openPlay || openPlay.session.groupId !== input.groupId) throw new Error("Session not found.");
      if (openPlay.session.status === "completed") return openPlay.session;

      const ended = await store.saveEnded(openPlay, openPlay.endedAt(this.dependencies.now()));
      await replayRatingsAndSynergies(input.groupId, repository);
      return ended;
    });
  }

  async changeDate(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; startedAt: string },
  ): Promise<OpenPlayResult<SessionRecord>> {
    if (!(await can(access, "organize")).allowed) throw new AuthorizationError();
    const newStartedAt = new Date(input.startedAt);
    if (Number.isNaN(newStartedAt.getTime())) return fail("Invalid session date.");
    const now = this.dependencies.now();
    if (newStartedAt.getTime() > now.getTime() + 60_000) return fail("Session date cannot be in the future.");

    const session = await this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const store = this.store(repository);
      const openPlay = await this.load(repository, store, input.sessionId);
      if (!openPlay || openPlay.session.groupId !== input.groupId) throw new Error("Open play session not found.");
      if (newStartedAt.getTime() === openPlay.session.startedAt.getTime()) return openPlay.session;

      const moved = await store.saveMoved(openPlay, openPlay.movedTo(newStartedAt, now));
      await replayRatingsAndSynergies(input.groupId, repository);
      return moved;
    });
    return done(session);
  }
}
