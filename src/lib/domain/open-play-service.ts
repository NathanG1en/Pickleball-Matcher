import { AuthorizationError } from "@/lib/auth/authorize";
import { can, type GroupAccess } from "@/lib/auth/group-access";
import type { DomainRepository } from "@/lib/domain/repositories";
import { replayRatingsAndSynergies } from "@/lib/domain/synergy-replay";
import type {
  AttendanceRecord,
  MatchPlayerRecord,
  MatchRecord,
  PlayerRecord,
  SessionRecord,
  SessionServiceDependencies,
  StartedRoundRecord,
} from "@/lib/domain/types";
import { autoCloseOpenPlaySessionIfInactive } from "@/lib/sessions/open-play-auto-close";

/**
 * Open play changes (#225). Each method is one use case: it loads the session, applies the
 * group policy (#226), validates and writes inside a single transaction, so a failure leaves
 * nothing half-written and a check can't go stale before its write. Server actions only parse
 * input, build the caller's GroupAccess and revalidate pages.
 *
 * Expected refusals come back as `{ ok: false, error }` with the messages the actions have
 * always shown; anything unexpected throws and rolls the transaction back.
 */

export type OpenPlayResult<T> = { ok: true; data: T } | { ok: false; error: string };

export const SESSION_REVISION_WINDOW_CLOSED_ERROR = "The editing window for this session has closed.";

const BACKDATE_THRESHOLD_MS = 18 * 60 * 60 * 1000;

const EMPTY_SCORE_BREAKDOWN = {
  playingTime: 0,
  consecutiveSit: 0,
  partnerRepeat: 0,
  skillBalance: 0,
  opponentRepeat: 0,
  tieBreak: 0,
  total: 0,
};

function isBackdatedOpenPlaySession(session: SessionRecord, now: Date): boolean {
  return now.getTime() - session.startedAt.getTime() > BACKDATE_THRESHOLD_MS;
}

const fail = (error: string) => ({ ok: false as const, error });
const done = <T>(data: T) => ({ ok: true as const, data });

export interface GameInput {
  readonly groupId: string;
  readonly sessionId: string;
  readonly team1PlayerIds: readonly string[];
  readonly team2PlayerIds: readonly string[];
  readonly team1Score: number;
  readonly team2Score: number;
}

function gameMatchPlayers(matchId: string, input: GameInput): MatchPlayerRecord[] {
  return [
    ...input.team1PlayerIds.map((playerId) => ({ matchId, playerId, team: 1 as const, ratingBefore: null, ratingAfter: null })),
    ...input.team2PlayerIds.map((playerId) => ({ matchId, playerId, team: 2 as const, ratingBefore: null, ratingAfter: null })),
  ];
}

export class OpenPlayService {
  constructor(
    private readonly repository: DomainRepository,
    private readonly dependencies: SessionServiceDependencies,
  ) {}

  /** The session as a write sees it: one past the inactivity window is closed first (#231). */
  private async loadSession(repository: DomainRepository, sessionId: string): Promise<SessionRecord | null> {
    const session = await repository.getSession(sessionId);
    if (!session) return null;
    return (await autoCloseOpenPlaySessionIfInactive(repository, session, this.dependencies.now())).session;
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
    access: GroupAccess,
    groupId: string,
    sessionId: string,
    endedRefusal: string,
    options: { checkViewWhileActive: boolean },
  ): Promise<OpenPlayResult<SessionRecord>> {
    const session = await this.loadSession(repository, sessionId);
    if (!session || session.groupId !== groupId) return fail("Open play session not found.");
    if (session.status !== "active" && session.status !== "completed") return fail("Active open play session not found.");
    if (session.status === "active" && options.checkViewWhileActive && !(await can(access, "view_session")).allowed) {
      return fail("Open play session not found.");
    }
    if (session.status === "completed") {
      const refusal = await this.revisionRefusal(access, session, endedRefusal);
      if (refusal) return fail(refusal);
    }
    return done(session);
  }

  /** While a session runs, only organizers and checked-in players change its games. */
  private async liveGameRefusal(
    repository: DomainRepository,
    access: GroupAccess,
    session: SessionRecord,
    message: string,
  ): Promise<string | null> {
    if (await access.isOrganizer()) return null;
    const attendance = await repository.listAttendance(session.id);
    const callerPlayer = await access.accountPlayer();
    const isCheckedIn = callerPlayer && attendance.some((a) => a.playerId === callerPlayer.id && a.leftRound === null);
    return isCheckedIn ? null : message;
  }

  private async presentPlayerIds(repository: DomainRepository, session: SessionRecord): Promise<Set<string>> {
    const [attendance, groupPlayers] = await Promise.all([
      repository.listAttendance(session.id),
      repository.listPlayers(session.groupId, { includeInactive: false }),
    ]);
    const activePlayerIds = new Set(groupPlayers.map((p) => p.id));
    return new Set(attendance.filter((a) => a.leftRound === null && activePlayerIds.has(a.playerId)).map((a) => a.playerId));
  }

  private joinedAt(session: SessionRecord, existing: AttendanceRecord | undefined, now: Date): Date {
    return existing?.joinedAt ?? (isBackdatedOpenPlaySession(session, now) ? session.startedAt : now);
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

    // The check, auto-close and both inserts run behind a per-group lock, so two concurrent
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
      const session: SessionRecord = {
        id: sessionId,
        groupId: input.groupId,
        name: input.name?.trim() ? input.name.trim() : null,
        courtCount: 1,
        courtPlayerCounts: [4],
        status: "active",
        currentRoundNumber: 1,
        startedAt: sessionStartedAt,
        endedAt: null,
        version: 1,
        type: "open_play",
      };
      const attendance: AttendanceRecord[] = callerPlayer
        ? [{ sessionId, playerId: callerPlayer.id, joinedRound: 1, leftRound: null, joinedAt: sessionStartedAt, leftAt: null }]
        : [];
      await repository.insertSession(session, attendance);
      await repository.insertStartedRound({
        round: {
          id: this.dependencies.nextId("round"),
          sessionId,
          roundNumber: 1,
          status: "started",
          seed: this.dependencies.nextSeed(),
          scoreBreakdown: EMPTY_SCORE_BREAKDOWN,
          createdAt: now,
          startedAt: sessionStartedAt,
          completedAt: null,
          version: 1,
        },
        matches: [],
        matchPlayers: [],
        sits: [],
      });
      return session;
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

      const session = await this.loadSession(repository, input.sessionId);
      if (!session || session.groupId !== input.groupId || session.status !== "active") {
        return fail("Active open play session not found.");
      }

      const now = this.dependencies.now();
      const existing = (await repository.listAttendance(session.id)).find((a) => a.playerId === player.id);
      await repository.saveAttendance({
        sessionId: session.id, playerId: player.id, joinedRound: 1, leftRound: null,
        joinedAt: this.joinedAt(session, existing, now), leftAt: null,
      });
      return done(session);
    });
  }

  async addPlayer(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; playerId: string },
  ): Promise<OpenPlayResult<SessionRecord>> {
    return this.repository.transaction(async (repository) => {
      const changeable = await this.changeableSession(repository, access, input.groupId, input.sessionId,
        "Only organizers can add players to an ended session.", { checkViewWhileActive: true });
      if (!changeable.ok) return changeable;
      const session = changeable.data;

      const player = (await repository.listPlayers(input.groupId, { includeInactive: false })).find((p) => p.id === input.playerId);
      if (!player) return fail("Player not found in group.");

      const now = this.dependencies.now();
      const existing = (await repository.listAttendance(session.id)).find((a) => a.playerId === player.id);
      await repository.saveAttendance({
        sessionId: session.id, playerId: player.id, joinedRound: 1, leftRound: null,
        joinedAt: this.joinedAt(session, existing, now), leftAt: null,
      });
      return done(session);
    });
  }

  /** Adds a new guest to the roster and checks them in: both or neither. */
  async addGuest(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; guest: PlayerRecord },
  ): Promise<OpenPlayResult<{ session: SessionRecord; guest: PlayerRecord }>> {
    return this.repository.transaction(async (repository) => {
      const changeable = await this.changeableSession(repository, access, input.groupId, input.sessionId,
        "Only organizers can add guests to an ended session.", { checkViewWhileActive: true });
      if (!changeable.ok) return changeable;
      const session = changeable.data;

      const now = this.dependencies.now();
      await repository.createPlayer(input.guest);
      await repository.saveAttendance({
        sessionId: session.id, playerId: input.guest.id, joinedRound: 1, leftRound: null,
        joinedAt: isBackdatedOpenPlaySession(session, now) ? session.startedAt : now, leftAt: null,
      });
      return done({ session, guest: input.guest });
    });
  }

  async removePlayer(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; playerId: string },
  ): Promise<OpenPlayResult<SessionRecord>> {
    return this.repository.transaction(async (repository) => {
      const session = await this.loadSession(repository, input.sessionId);
      if (!session || session.groupId !== input.groupId || session.status !== "active") {
        return fail("Active open play session not found.");
      }
      if (!(await can(access, "view_session")).allowed) return fail("Open play session not found.");

      const now = this.dependencies.now();
      const existing = (await repository.listAttendance(session.id)).find((a) => a.playerId === input.playerId);
      await repository.saveAttendance({
        sessionId: session.id, playerId: input.playerId, joinedRound: 1, leftRound: 1,
        joinedAt: existing?.joinedAt ?? session.startedAt, leftAt: now,
      });
      return done(session);
    });
  }

  async submitGame(
    access: GroupAccess,
    input: GameInput & { courtNumber?: number },
  ): Promise<OpenPlayResult<{ session: SessionRecord; match: MatchRecord }>> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const changeable = await this.changeableSession(repository, access, input.groupId, input.sessionId,
        "Only organizers can add games to an ended session.", { checkViewWhileActive: true });
      if (!changeable.ok) return changeable;
      const session = changeable.data;
      const isCompleted = session.status === "completed";

      const present = await this.presentPlayerIds(repository, session);
      if ([...input.team1PlayerIds, ...input.team2PlayerIds].some((id) => !present.has(id))) {
        return fail("All players in a game must be currently checked in to the open play session.");
      }

      const now = this.dependencies.now();
      const useSessionAnchor = isCompleted || isBackdatedOpenPlaySession(session, now);
      const startedRounds = await repository.listStartedRounds(session.id);
      let targetRound = startedRounds[0]?.round;
      if (!targetRound) {
        const roundTimestamp = useSessionAnchor ? session.startedAt : now;
        const newRound: StartedRoundRecord = {
          round: {
            id: this.dependencies.nextId("round"),
            sessionId: session.id,
            roundNumber: 1,
            status: "started",
            seed: this.dependencies.nextSeed(),
            scoreBreakdown: EMPTY_SCORE_BREAKDOWN,
            createdAt: roundTimestamp,
            startedAt: roundTimestamp,
            completedAt: null,
            version: 1,
          },
          matches: [],
          matchPlayers: [],
          sits: [],
        };
        await repository.insertStartedRound(newRound);
        targetRound = newRound.round;
      }

      const existingMatches = startedRounds.find((r) => r.round.id === targetRound.id)?.matches ?? [];
      const maxCourt = existingMatches.reduce((max, m) => Math.max(max, m.courtNumber), 0);
      const matchId = this.dependencies.nextId("match");
      const match: MatchRecord = {
        id: matchId,
        roundId: targetRound.id,
        courtNumber: input.courtNumber ?? (maxCourt + 1),
        status: "completed",
        team1Score: input.team1Score,
        team2Score: input.team2Score,
        completedAt: useSessionAnchor
          ? new Date(existingMatches.reduce((max, m) => Math.max(max, m.completedAt?.getTime() ?? 0), session.startedAt.getTime()) + 60_000)
          : now,
        version: 1,
        rated: input.team1PlayerIds.length === 2 && input.team2PlayerIds.length === 2,
      };
      await repository.insertMatch(match, gameMatchPlayers(matchId, input));
      await replayRatingsAndSynergies(input.groupId, repository);
      return done({ session, match });
    });
  }

  async updateGame(
    access: GroupAccess,
    input: GameInput & { matchId: string },
  ): Promise<OpenPlayResult<{ session: SessionRecord; match: MatchRecord }>> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const changeable = await this.changeableSession(repository, access, input.groupId, input.sessionId,
        "Only organizers can edit games in an ended session.", { checkViewWhileActive: false });
      if (!changeable.ok) return changeable;
      const session = changeable.data;
      if (session.status === "active") {
        const refusal = await this.liveGameRefusal(repository, access, session,
          "You must be an organizer or checked into this session to edit games.");
        if (refusal) return fail(refusal);
      }

      // The game must belong to this session: the checks above are about this session only.
      const startedRounds = await repository.listStartedRounds(session.id);
      const match = startedRounds.flatMap((sr) => sr.matches).find((m) => m.id === input.matchId);
      if (!match) return fail("Match not found.");

      const present = await this.presentPlayerIds(repository, session);
      const existingMatchPlayerIds = new Set(
        startedRounds.flatMap((sr) => sr.matchPlayers).filter((mp) => mp.matchId === match.id).map((mp) => mp.playerId),
      );
      if ([...input.team1PlayerIds, ...input.team2PlayerIds].some((id) => !present.has(id) && !existingMatchPlayerIds.has(id))) {
        return fail("All players in a game must be currently checked in to the open play session.");
      }

      const updatedMatch: MatchRecord = {
        ...match,
        team1Score: input.team1Score,
        team2Score: input.team2Score,
        status: "completed",
        version: match.version + 1,
        completedAt: match.completedAt ?? this.dependencies.now(),
        rated: input.team1PlayerIds.length === 2 && input.team2PlayerIds.length === 2,
      };
      await repository.updateMatch(updatedMatch);
      await repository.updateMatchPlayers(match.id, gameMatchPlayers(match.id, input));
      await replayRatingsAndSynergies(input.groupId, repository);
      return done({ session, match: updatedMatch });
    });
  }

  async deleteGame(
    access: GroupAccess,
    input: { groupId: string; sessionId: string; matchId: string },
  ): Promise<OpenPlayResult<{ session: SessionRecord; id: string }>> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const changeable = await this.changeableSession(repository, access, input.groupId, input.sessionId,
        "Only organizers can delete games from an ended session.", { checkViewWhileActive: false });
      if (!changeable.ok) return changeable;
      const session = changeable.data;
      if (session.status === "active") {
        const refusal = await this.liveGameRefusal(repository, access, session,
          "You must be an organizer or checked into this session to delete games.");
        if (refusal) return fail(refusal);
      }

      // Only a game of this session is deleted; any other id is treated as already gone.
      const startedRounds = await repository.listStartedRounds(session.id);
      if (startedRounds.some((sr) => sr.matches.some((m) => m.id === input.matchId))) {
        await repository.deleteMatch(input.matchId);
        await replayRatingsAndSynergies(input.groupId, repository);
      }
      return done({ session, id: input.matchId });
    });
  }

  async end(access: GroupAccess, input: { groupId: string; sessionId: string }): Promise<SessionRecord> {
    if (!(await can(access, "organize")).allowed) throw new AuthorizationError();
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      // A session already past the inactivity window ends at its last game, as before (#231).
      const session = await this.loadSession(repository, input.sessionId);
      if (!session || session.groupId !== input.groupId) throw new Error("Session not found.");
      if (session.status === "completed") return session;

      const now = this.dependencies.now();
      const startedRounds = await repository.listStartedRounds(session.id);
      const endedAt = isBackdatedOpenPlaySession(session, now)
        ? new Date(Math.max(
            session.startedAt.getTime() + 60_000,
            startedRounds.reduce(
              (max, sr) => sr.matches.reduce((mMax, m) => Math.max(mMax, m.completedAt?.getTime() ?? 0), max),
              session.startedAt.getTime(),
            ),
          ))
        : now;

      for (const sr of startedRounds) {
        if (sr.round.status === "started") {
          await repository.updateRound({ ...sr.round, status: "completed", completedAt: endedAt, version: sr.round.version + 1 });
        }
      }
      const updatedSession: SessionRecord = { ...session, status: "completed", endedAt, version: session.version + 1 };
      await repository.updateSession(updatedSession);
      await replayRatingsAndSynergies(input.groupId, repository);
      return updatedSession;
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
      const session = await this.loadSession(repository, input.sessionId);
      if (!session || session.groupId !== input.groupId) throw new Error("Open play session not found.");
      if (session.type !== "open_play") throw new Error("Only Open Play sessions can be backdated here.");

      const deltaMs = newStartedAt.getTime() - session.startedAt.getTime();
      if (deltaMs === 0) return session;

      const nextSession: SessionRecord = {
        ...session,
        startedAt: newStartedAt,
        endedAt: session.endedAt ? new Date(session.endedAt.getTime() + deltaMs) : null,
        version: session.version + 1,
      };
      await repository.updateSession(nextSession);
      for (const sr of await repository.listStartedRounds(session.id)) {
        await repository.updateRound({
          ...sr.round,
          createdAt: session.status === "active" ? now : new Date(sr.round.createdAt.getTime() + deltaMs),
          startedAt: sr.round.startedAt ? new Date(sr.round.startedAt.getTime() + deltaMs) : newStartedAt,
          completedAt: sr.round.completedAt ? new Date(sr.round.completedAt.getTime() + deltaMs) : null,
          version: sr.round.version + 1,
        });
        if (sr.matches.length > 0) {
          await repository.updateMatches(sr.matches.map((m) => ({
            ...m,
            completedAt: m.completedAt ? new Date(m.completedAt.getTime() + deltaMs) : null,
            version: m.version + 1,
          })));
        }
      }
      await replayRatingsAndSynergies(input.groupId, repository);
      return nextSession;
    });
    return done(session);
  }
}
