import { can, type GroupAccess } from "@/lib/auth/group-access";
import { invalid, notAllowed, notFound } from "@/lib/domain/errors";
import { OpenPlaySession } from "@/lib/domain/open-play";
import { openPlayStore } from "@/lib/domain/open-play-store";
import { SESSION_REVISION_WINDOW_CLOSED_ERROR } from "@/lib/domain/open-play-service";
import type { GroupRepository, Transactional } from "@/lib/domain/repositories";
import { SessionService, type SessionServiceSteps } from "@/lib/domain/session-service";
import { replayRatingsAndSynergies, replaySynergies } from "@/lib/domain/synergy-replay";
import type {
  AttendanceRecord,
  MatchPlayerRecord,
  MatchRecord,
  NewRosterEntry,
  PlayerGender,
  PlayerRecord,
  SessionRecord,
  SessionServiceDependencies,
  StartedRoundRecord,
} from "@/lib/domain/types";

/**
 * Session changes outside round play (#288): adding a guest mid-session, a player leaving or
 * staying, renaming, deleting and duplicating a session, and logging a pickup game. Round play
 * itself is SessionService. Server actions in app/actions/sessions.ts check organizer access
 * (requireSessionOrganizer) and revalidate; methods that take a GroupAccess check it themselves.
 *
 * Refusals throw DomainError (#289) with the messages the actions have always shown.
 */

export interface SessionAdminDependencies extends SessionServiceDependencies {
  /** A new roster id that starts with `prefix`, such as `p_…`. */
  nextRecordId(prefix: string): string;
}

export interface PickupGameInput {
  readonly team1PlayerIds: readonly string[];
  readonly team2PlayerIds: readonly string[];
  readonly team1Score: number;
  readonly team2Score: number;
  readonly rated: boolean;
}

const ACTIVE_SESSION_EXISTS =
  "An active session is already in progress for this group. Please complete or delete it first.";

const EMPTY_SCORE_BREAKDOWN = {
  playingTime: 0,
  consecutiveSit: 0,
  partnerRepeat: 0,
  skillBalance: 0,
  opponentRepeat: 0,
  tieBreak: 0,
  total: 0,
};

/** What session administration uses (#290): everything SessionService does, plus adding roster rows. */
export type SessionAdminRepository = Transactional<SessionServiceSteps & Pick<GroupRepository, "createPlayer">>;

export class SessionAdminService {
  constructor(
    private readonly repository: SessionAdminRepository,
    private readonly dependencies: SessionAdminDependencies,
  ) {}

  private sessions(): SessionService {
    return new SessionService(this.repository, this.dependencies);
  }

  /** The group's session, refused as not found when it belongs to another group. */
  private async groupSession(groupId: string, sessionId: string): Promise<SessionRecord> {
    const session = await this.repository.getSession(sessionId);
    if (!session || session.groupId !== groupId) notFound("Session not found.");
    return session;
  }

  /** Adds a new guest to the roster and checks them in to an active session in one transaction (#328). */
  async addGuest(
    session: SessionRecord,
    guest: { readonly name: string; readonly gender: PlayerGender | null | undefined; readonly initialRating: number },
  ): Promise<PlayerRecord> {
    const entry: NewRosterEntry = {
      id: this.dependencies.nextRecordId("p"),
      groupId: session.groupId,
      name: guest.name,
      gender: guest.gender,
      active: true,
    };
    await this.repository.transaction(async (transaction) => {
      const current = await transaction.getSession(session.id);
      if (!current || current.groupId !== session.groupId) notFound("Session not found.");
      if (current.status !== "active") invalid("Cannot add guest to an inactive session.");
      await transaction.createPlayer(entry, { initialRating: guest.initialRating });
      await new SessionService(transaction, this.dependencies).changeAttendance({
        sessionId: current.id,
        playerId: entry.id,
        present: true,
      });
    });
    return { ...entry, initialRating: guest.initialRating, rating: guest.initialRating, ratedGamesPlayed: 0 };
  }

  /**
   * The acting player (signed-in account, or this device's guest) marks themselves as leaving
   * after the current round, or staying. The player id never comes from the client.
   */
  async setMyAttendance(access: GroupAccess, sessionId: string, present: boolean): Promise<AttendanceRecord> {
    const player = await access.actingPlayer();
    if (!player) notAllowed("You're not on this group's roster.");
    return this.repository.transaction(async (transaction) => {
      const [session, attendance] = await Promise.all([
        transaction.getSession(sessionId),
        transaction.listAttendance(sessionId),
      ]);
      if (!session || session.groupId !== access.groupId) notFound("Session not found.");
      if (session.status !== "active") invalid("This session has ended.");
      if (!attendance.some((record) => record.playerId === player.id)) {
        invalid("You're not checked in to this session. Ask the organizer to add you.");
      }
      return new SessionService(transaction, this.dependencies).changeAttendance({
        sessionId: session.id,
        playerId: player.id,
        present,
      });
    });
  }

  /** Renames a session; answers whether the name changed. */
  async rename(groupId: string, sessionId: string, name: string): Promise<boolean> {
    const session = await this.groupSession(groupId, sessionId);
    const trimmed = name.trim();
    if (trimmed === (session.name ?? "").trim()) return false;
    await this.repository.updateSessionName(session.id, trimmed);
    return true;
  }

  /** Deletes a session and replays ratings and chemistry without it, in one transaction. */
  async delete(groupId: string, sessionId: string): Promise<void> {
    const session = await this.groupSession(groupId, sessionId);
    await this.repository.transaction(async (transaction) => {
      await transaction.lockSynergyState();
      await transaction.deleteSession(session.id, session.groupId);
      await replayRatingsAndSynergies(session.groupId, transaction);
    });
  }

  /**
   * Starts a new session like an earlier one, with the players still checked in at its end.
   * A regular session's courts shrink to fit them. Refused while the group has an active
   * session, checked again under the group's start lock as the copy is written (#225).
   */
  async duplicate(groupId: string, sourceSessionId: string): Promise<SessionRecord> {
    const repository = this.repository;
    const source = await this.groupSession(groupId, sourceSessionId);
    if ((await repository.listSessions(groupId)).some((s) => s.status === "active")) invalid(ACTIVE_SESSION_EXISTS);

    const insertIfNoActiveSession = async (write: (transaction: SessionAdminRepository) => Promise<void>): Promise<void> => {
      const inserted = await repository.transaction(async (transaction) => {
        await transaction.lockGroupSessionStart(groupId);
        if ((await transaction.listSessions(groupId)).some((s) => s.status === "active")) return false;
        await write(transaction);
        return true;
      });
      if (!inserted) invalid(ACTIVE_SESSION_EXISTS);
    };

    const sourceAttendance = await repository.listAttendance(source.id);
    const groupPlayers = await repository.listPlayers(groupId, { includeInactive: false });
    const activePlayerIds = new Set(groupPlayers.filter((p) => p.active).map((p) => p.id));
    const attendedPlayerIds = sourceAttendance
      .filter((a) => a.leftRound === null && activePlayerIds.has(a.playerId))
      .map((a) => a.playerId);

    const now = this.dependencies.now();
    const sessionId = this.dependencies.nextId("session");

    if (source.type === "open_play") {
      const openPlay = OpenPlaySession.start({
        id: sessionId,
        groupId,
        startedAt: now,
        recordedAt: now,
        checkedIn: attendedPlayerIds.map((playerId) => ({ sessionId, playerId, joinedRound: 1, leftRound: null })),
      });
      await insertIfNoActiveSession((transaction) => openPlayStore(transaction).create(openPlay));
      return openPlay.session;
    }

    if (attendedPlayerIds.length < 2) invalid("Cannot duplicate session: at least 2 attending players are required.");

    let courtCount = source.courtCount;
    let courtPlayerCounts = source.courtPlayerCounts ? [...source.courtPlayerCounts] : undefined;
    const capacity = courtPlayerCounts ? courtPlayerCounts.reduce((sum, c) => sum + c, 0) : courtCount * 4;
    if (capacity > attendedPlayerIds.length || (courtPlayerCounts && courtPlayerCounts.length !== courtCount)) {
      courtCount = Math.max(1, Math.min(source.courtCount, Math.floor(attendedPlayerIds.length / 2)));
      let remaining = attendedPlayerIds.length;
      const sizes: (2 | 3 | 4)[] = [];
      for (let i = 0; i < courtCount; i++) {
        const size = Math.min(4, Math.max(2, remaining)) as 2 | 3 | 4;
        remaining -= size;
        sizes.push(size);
      }
      courtPlayerCounts = sizes;
    }

    const session: SessionRecord = {
      id: sessionId,
      groupId,
      courtCount,
      courtPlayerCounts,
      status: "active",
      currentRoundNumber: 0,
      startedAt: now,
      endedAt: null,
      version: 1,
      type: "regular",
      name: null,
    };
    const attendance: AttendanceRecord[] = attendedPlayerIds.map((playerId) => ({
      sessionId,
      playerId,
      joinedRound: 1,
      leftRound: null,
    }));
    await insertIfNoActiveSession((transaction) => transaction.insertSession(session, attendance));
    return session;
  }

  /**
   * Logs a game played outside the generated courts, on a court after the session's own.
   * It joins the round in progress (or the latest; a session with none gets a completed
   * round 1). Organizers log games in a live session; an ended one takes games only from
   * those who may revise it (#226).
   */
  async recordPickupGame(
    access: GroupAccess,
    sessionId: string,
    game: PickupGameInput,
  ): Promise<{ match: MatchRecord; matchPlayers: readonly MatchPlayerRecord[] }> {
    const deps = this.dependencies;
    return this.repository.transaction(async (repo) => {
      await repo.lockSynergyState();
      const session = await repo.getSession(sessionId);
      if (!session || session.groupId !== access.groupId) notFound("Session not found.");

      if (session.status === "completed") {
        const revision = await can(access, "revise_completed_session", { endedAt: session.endedAt, now: deps.now() });
        if (!revision.allowed) {
          notAllowed(revision.reason === "window_closed"
            ? SESSION_REVISION_WINDOW_CLOSED_ERROR
            : "Only organizers can add games to an ended session.");
        }
      } else if (!(await can(access, "organize")).allowed) {
        notAllowed("Only organizers can add games to a session.");
      }

      const attendance = await repo.listAttendance(session.id);
      const presentPlayerIds = new Set(attendance.filter((a) => a.leftRound === null).map((a) => a.playerId));
      if ([...game.team1PlayerIds, ...game.team2PlayerIds].some((id) => !presentPlayerIds.has(id))) {
        invalid("All players in a pickup game must be currently checked in to the session.");
      }

      const startedRounds = await repo.listStartedRounds(session.id);

      // Prefer the round in progress, then the latest round, or create an initial round.
      let targetRound = startedRounds.find((r) => r.round.status === "started")?.round
        ?? startedRounds.toSorted((a, b) => b.round.roundNumber - a.round.roundNumber)[0]?.round;

      if (!targetRound) {
        const now = deps.now();
        const newRound: StartedRoundRecord = {
          round: {
            id: deps.nextId("round"),
            sessionId: session.id,
            roundNumber: 1,
            status: "completed",
            seed: deps.nextSeed(),
            scoreBreakdown: { ...EMPTY_SCORE_BREAKDOWN },
            createdAt: now,
            startedAt: now,
            completedAt: now,
            version: 1,
          },
          matches: [],
          matchPlayers: [],
          sits: [],
        };
        await repo.insertStartedRound(newRound);
        await repo.updateSession({ ...session, currentRoundNumber: 1 }, session.version);
        targetRound = newRound.round;
      }

      const roundId = targetRound.id;
      const existingMatches = startedRounds.find((r) => r.round.id === roundId)?.matches ?? [];
      const maxCourt = existingMatches.reduce((max, m) => Math.max(max, m.courtNumber), 0);
      const matchId = deps.nextId("match");
      const match: MatchRecord = {
        id: matchId,
        roundId,
        courtNumber: Math.max(maxCourt + 1, session.courtCount + 1),
        status: "completed",
        team1Score: game.team1Score,
        team2Score: game.team2Score,
        completedAt: deps.now(),
        version: 1,
        rated: game.rated,
      };
      const matchPlayers: MatchPlayerRecord[] = [
        ...game.team1PlayerIds.map((playerId) => ({ matchId, playerId, team: 1 as const, ratingBefore: null, ratingAfter: null })),
        ...game.team2PlayerIds.map((playerId) => ({ matchId, playerId, team: 2 as const, ratingBefore: null, ratingAfter: null })),
      ];
      await repo.insertMatch(match, matchPlayers);

      if (game.rated) await replayRatingsAndSynergies(session.groupId, repo);
      else await replaySynergies(repo);

      return { match, matchPlayers };
    });
  }
}
