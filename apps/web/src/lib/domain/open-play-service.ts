import { AuthorizationError } from "@/lib/auth/authorize";
import { can, type GroupAccess } from "@/lib/auth/group-access";
import { conflict, invalid, notAllowed, notFound } from "@/lib/domain/errors";
import { OpenPlaySession, type GameLineup } from "@/lib/domain/open-play";
import { openPlayStore, type OpenPlayStore } from "@/lib/domain/open-play-store";
import type { GroupRepository, PlayRepository, RequestReceiptRepository, Transactional } from "@/lib/domain/repositories";
import { oncePerRequest, type WriteRequest } from "@/lib/domain/request-receipts";
import { replayRatingsAndSynergies } from "@/lib/domain/synergy-replay";
import type {
  AttendanceRecord,
  NewRosterEntry,
  PlayerRecord,
  SessionGameRecord,
  SessionRecord,
  SessionServiceDependencies,
} from "@/lib/domain/types";
import { autoCloseOpenPlaySessionIfInactive, type OpenPlayAutoCloseSteps } from "@/lib/sessions/open-play-auto-close";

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
 * Refusals throw DomainError (#289) with the messages the actions have always shown, and
 * roll the transaction back like any other error.
 */

export const SESSION_REVISION_WINDOW_CLOSED_ERROR = "The editing window for this session has closed.";

export interface GameInput extends GameLineup {
  readonly groupId: string;
  readonly sessionId: string;
  readonly team1PlayerIds: readonly string[];
  readonly team2PlayerIds: readonly string[];
}

/** The repository areas open play uses (#290): the store, session starts, the roster and replays. */
export type OpenPlayServiceRepository = Transactional<
  OpenPlayAutoCloseSteps &
    Pick<PlayRepository, "listSessions" | "lockGroupSessionStart" | "saveAttendance"> &
    Pick<GroupRepository, "createPlayer"> &
    RequestReceiptRepository
>;

export class OpenPlayService {
  constructor(
    private readonly repository: OpenPlayServiceRepository,
    private readonly dependencies: SessionServiceDependencies,
  ) {}

  private store(repository: OpenPlayServiceRepository): OpenPlayStore {
    return openPlayStore(repository);
  }

  /** The session as a write sees it: one past the inactivity window is closed first (#231). */
  private async load(repository: OpenPlayServiceRepository, store: OpenPlayStore, sessionId: string): Promise<OpenPlaySession | null> {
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

  /** Refuses a caller who may not revise this ended session, with the message the action shows. */
  private async requireRevision(access: GroupAccess, session: SessionRecord, forbidden: string): Promise<void> {
    const decision = await can(access, "revise_completed_session", { endedAt: session.endedAt, now: this.dependencies.now() });
    if (decision.allowed) return;
    notAllowed(decision.reason === "window_closed" ? SESSION_REVISION_WINDOW_CLOSED_ERROR : forbidden);
  }

  /**
   * An active or ended open play session of this group, and whether the caller may change it:
   * anyone who can open it while it runs (#219), and revisers once it has ended.
   */
  private async changeableSession(
    repository: OpenPlayServiceRepository,
    store: OpenPlayStore,
    access: GroupAccess,
    groupId: string,
    sessionId: string,
    endedRefusal: string,
    options: { checkViewWhileActive: boolean },
  ): Promise<OpenPlaySession> {
    const openPlay = await this.load(repository, store, sessionId);
    if (!openPlay || openPlay.session.groupId !== groupId) notFound("Open play session not found.");
    const { session } = openPlay;
    if (session.status !== "active" && session.status !== "completed") notFound("Active open play session not found.");
    if (session.status === "active" && options.checkViewWhileActive && !(await can(access, "view_session")).allowed) {
      notFound("Open play session not found.");
    }
    if (session.status === "completed") await this.requireRevision(access, session, endedRefusal);
    return openPlay;
  }

  /** An active open play session of this group. */
  private async activeSession(
    repository: OpenPlayServiceRepository,
    store: OpenPlayStore,
    groupId: string,
    sessionId: string,
  ): Promise<OpenPlaySession> {
    const openPlay = await this.load(repository, store, sessionId);
    if (!openPlay || openPlay.session.groupId !== groupId || openPlay.session.status !== "active") {
      notFound("Active open play session not found.");
    }
    return openPlay;
  }

  /** While a session runs, only organizers and checked-in players change its games. */
  private async requireLiveGameChange(access: GroupAccess, openPlay: OpenPlaySession, message: string): Promise<void> {
    if (await access.isOrganizer()) return;
    const callerPlayer = await access.accountPlayer();
    if (!callerPlayer || !openPlay.isCheckedIn(callerPlayer.id)) notAllowed(message);
  }

  private async activeRosterIds(repository: OpenPlayServiceRepository, groupId: string): Promise<Set<string>> {
    return new Set((await repository.listPlayers(groupId, { includeInactive: false })).map((p) => p.id));
  }

  async start(
    access: GroupAccess,
    input: { groupId: string; name?: string; startedAt?: string },
  ): Promise<SessionRecord> {
    if (!(await can(access, "start_open_play")).allowed) {
      notAllowed("Only group organizers can start an open play session.");
    }

    const now = this.dependencies.now();
    let sessionStartedAt = now;
    if (input.startedAt) {
      if (!(await access.isOrganizer())) notAllowed("Only organizers can backdate an open play session.");
      const parsedDate = new Date(input.startedAt);
      if (Number.isNaN(parsedDate.getTime())) invalid("Invalid session date.");
      if (parsedDate.getTime() > now.getTime() + 60_000) invalid("Session date cannot be in the future.");
      sessionStartedAt = parsedDate;
    }

    // The check, auto-close and insert run behind a per-group lock, so two concurrent
    // starts can't both pass the active-session check.
    return this.repository.transaction(async (repository) => {
      await repository.lockGroupSessionStart(input.groupId);
      const activeSession = (await repository.listSessions(input.groupId)).find((s) => s.status === "active");
      if (activeSession) {
        const inProgress = "An active session is already in progress for this group.";
        if (activeSession.type !== "open_play") conflict(inProgress);
        if (!(await autoCloseOpenPlaySessionIfInactive(repository, activeSession, now)).closed) conflict(inProgress);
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
  }

  /** The caller checks themself in, as their account's player or this device's guest. */
  async join(access: GroupAccess, input: { groupId: string; sessionId: string }): Promise<SessionRecord> {
    return this.repository.transaction(async (repository) => {
      const groupPlayers = await repository.listPlayers(input.groupId, { includeInactive: false });
      const guestPlayerId = access.accountId ? null : await access.guestPlayerId();
      const player = access.accountId
        ? groupPlayers.find((p) => p.accountId === access.accountId)
        : (guestPlayerId ? groupPlayers.find((p) => p.id === guestPlayerId) : null);
      if (!player) notAllowed("You must be a member of this group to join.");

      const openPlay = await this.activeSession(repository, this.store(repository), input.groupId, input.sessionId);
      await repository.saveAttendance(openPlay.checkIn(player.id, this.dependencies.now()));
      return openPlay.session;
    });
  }

  async addPlayer(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; playerId: string },
  ): Promise<SessionRecord> {
    return this.repository.transaction(async (repository) => {
      const openPlay = await this.changeableSession(repository, this.store(repository), access, input.groupId,
        input.sessionId, "Only organizers can add players to an ended session.", { checkViewWhileActive: true });

      const player = (await repository.listPlayers(input.groupId, { includeInactive: false })).find((p) => p.id === input.playerId);
      if (!player) notFound("Player not found in group.");

      await repository.saveAttendance(openPlay.checkIn(player.id, this.dependencies.now()));
      return openPlay.session;
    });
  }

  /** Adds a new guest to the roster and checks them in: both or neither. */
  async addGuest(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; guest: NewRosterEntry; initialRating: number },
  ): Promise<{ session: SessionRecord; guest: PlayerRecord }> {
    return this.repository.transaction(async (repository) => {
      const openPlay = await this.changeableSession(repository, this.store(repository), access, input.groupId,
        input.sessionId, "Only organizers can add guests to an ended session.", { checkViewWhileActive: true });

      await repository.createPlayer(input.guest, { initialRating: input.initialRating });
      await repository.saveAttendance(openPlay.checkIn(input.guest.id, this.dependencies.now()));
      const guest: PlayerRecord = {
        ...input.guest,
        initialRating: input.initialRating,
        rating: input.initialRating,
        ratedGamesPlayed: 0,
      };
      return { session: openPlay.session, guest };
    });
  }

  async removePlayer(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; playerId: string },
  ): Promise<SessionRecord> {
    return this.repository.transaction(async (repository) => {
      const openPlay = await this.activeSession(repository, this.store(repository), input.groupId, input.sessionId);
      if (!(await can(access, "view_session")).allowed) notFound("Open play session not found.");

      await repository.saveAttendance(openPlay.checkOut(input.playerId, this.dependencies.now()));
      return openPlay.session;
    });
  }

  /** With a `request`, sending the same game again answers with the saved one (#354). */
  async submitGame(
    access: GroupAccess,
    input: GameInput & {
      courtNumber?: number;
      /** Refuses an identical game saved within this window, checked behind the lock (#318). */
      repeatWindowMs?: number;
    },
    request?: WriteRequest,
  ): Promise<{ session: SessionRecord; match: SessionGameRecord }> {
    const save = async (repository: OpenPlayServiceRepository) => {
      await repository.lockSynergyState();
      const store = this.store(repository);
      const openPlay = await this.changeableSession(repository, store, access, input.groupId, input.sessionId,
        "Only organizers can add games to an ended session.", { checkViewWhileActive: true });

      const now = this.dependencies.now();
      if (input.repeatWindowMs !== undefined && openPlay.hasRecentIdenticalGame(input, now, input.repeatWindowMs)) {
        conflict("This exact game was saved a moment ago, so it wasn't added again.");
      }

      const decision = openPlay.recordGame(
        { ...input, id: this.dependencies.nextId("match") },
        await this.activeRosterIds(repository, input.groupId),
        now,
      );
      if (!decision.ok) invalid(decision.error);

      const match = await store.insertGame(openPlay, decision.value);
      await replayRatingsAndSynergies(input.groupId, repository);
      return { session: openPlay.session, match };
    };
    return this.repository.transaction((repository) =>
      oncePerRequest(repository, request, "submit_game", {
        run: () => save(repository),
        subject: ({ match }) => match.id,
        // The session may have ended since: that doesn't undo the game already in it.
        repeat: async (matchId) => {
          const openPlay = await this.store(repository).load(input.sessionId);
          if (!openPlay || openPlay.session.groupId !== input.groupId || !(await can(access, "view_session")).allowed) {
            notFound("Open play session not found.");
          }
          const saved = openPlay.game(matchId);
          if (!saved) conflict("This game was saved, then deleted from the session.");
          return { session: openPlay.session, match: saved.match };
        },
      }),
    );
  }

  async updateGame(
    access: GroupAccess,
    input: GameInput & { matchId: string; /** Refuses the change if the game is no longer at this version (#318). */ expectedVersion?: number },
  ): Promise<{ session: SessionRecord; match: SessionGameRecord }> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const store = this.store(repository);
      const openPlay = await this.changeableSession(repository, store, access, input.groupId, input.sessionId,
        "Only organizers can edit games in an ended session.", { checkViewWhileActive: false });
      if (openPlay.session.status === "active") {
        await this.requireLiveGameChange(access, openPlay,
          "You must be an organizer or checked into this session to edit games.");
      }

      // The game must belong to this session: the checks above are about this session only.
      const existing = openPlay.game(input.matchId);
      if (!existing) notFound("Match not found.");
      if (input.expectedVersion !== undefined && existing.match.version !== input.expectedVersion) {
        conflict("That game changed since you read it. Check its score, then try again.");
      }
      const decision = openPlay.reviseGame(
        input.matchId,
        input,
        await this.activeRosterIds(repository, input.groupId),
        this.dependencies.now(),
      );
      if (!decision.ok) invalid(decision.error);

      const match = await store.updateGame(decision.value, existing.match.version);
      await replayRatingsAndSynergies(input.groupId, repository);
      return { session: openPlay.session, match };
    });
  }

  async deleteGame(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; matchId: string },
  ): Promise<{ session: SessionRecord; id: string }> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const store = this.store(repository);
      const openPlay = await this.changeableSession(repository, store, access, input.groupId, input.sessionId,
        "Only organizers can delete games from an ended session.", { checkViewWhileActive: false });
      if (openPlay.session.status === "active") {
        await this.requireLiveGameChange(access, openPlay,
          "You must be an organizer or checked into this session to delete games.");
      }

      // Only a game of this session is deleted; any other id is treated as already gone.
      if (openPlay.game(input.matchId)) {
        await store.deleteGame(input.matchId);
        await replayRatingsAndSynergies(input.groupId, repository);
      }
      return { session: openPlay.session, id: input.matchId };
    });
  }

  async end(access: GroupAccess, input: { groupId: string; sessionId: string }): Promise<SessionRecord> {
    if (!(await can(access, "organize")).allowed) throw new AuthorizationError();
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const store = this.store(repository);
      // A session already past the inactivity window ends at its last game, as before (#231).
      const openPlay = await this.load(repository, store, input.sessionId);
      if (!openPlay || openPlay.session.groupId !== input.groupId) notFound("Session not found.");
      if (openPlay.session.status === "completed") return openPlay.session;

      const ended = await store.saveEnded(openPlay, openPlay.endedAt(this.dependencies.now()));
      await replayRatingsAndSynergies(input.groupId, repository);
      return ended;
    });
  }

  async changeDate(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; startedAt: string },
  ): Promise<SessionRecord> {
    if (!(await can(access, "organize")).allowed) throw new AuthorizationError();
    const newStartedAt = new Date(input.startedAt);
    if (Number.isNaN(newStartedAt.getTime())) invalid("Invalid session date.");
    const now = this.dependencies.now();
    if (newStartedAt.getTime() > now.getTime() + 60_000) invalid("Session date cannot be in the future.");

    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const store = this.store(repository);
      const openPlay = await this.load(repository, store, input.sessionId);
      if (!openPlay || openPlay.session.groupId !== input.groupId) notFound("Open play session not found.");
      if (newStartedAt.getTime() === openPlay.session.startedAt.getTime()) return openPlay.session;

      const moved = await store.saveMoved(openPlay, openPlay.movedTo(newStartedAt, now));
      await replayRatingsAndSynergies(input.groupId, repository);
      return moved;
    });
  }
}
