import type { z } from "zod";

import { can, type GroupAccess } from "@/lib/auth/group-access";
import { notAllowed, notFound } from "@/lib/domain/errors";
import { replayRatings } from "@/lib/domain/rating-replay";
import type {
  GroupRepository,
  IdentityRepository,
  PlayRepository,
  ReplayRepository,
  RequestReceiptRepository,
  Transactional,
} from "@/lib/domain/repositories";
import { oncePerRequest, type WriteRequest } from "@/lib/domain/request-receipts";
import type { AttendanceRecord, MatchPlayerRecord, MatchRecord, RoundRecord, RoundSitRecord, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";
import type { ScoreBreakdown } from "@/lib/matchmaking/types";
import type { TemporaryGroupState, TemporaryRound } from "@/lib/temporary/types";
import type { saveTemporaryGroupSchema } from "@/lib/validation/temporary";

export type QuickSessionInput = z.infer<typeof saveTemporaryGroupSchema>;

/** The repository areas saving a quick session uses (#290). */
type QuickSessionRepository = ReplayRepository & RequestReceiptRepository &
  Pick<IdentityRepository, "getPlayerAccount"> &
  Pick<GroupRepository, "insertGroup" | "createPlayer"> &
  Pick<PlayRepository, "insertSession" | "insertStartedRound">;

export interface QuickSessionDependencies {
  readonly now: () => Date;
  readonly nextId: (prefix: "grp" | "ply" | "ses" | "rnd" | "mch") => string;
}

const emptyScore: ScoreBreakdown = { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, twoVsOneRepeat: 0, tieBreak: 0, total: 0 };

async function recordSessionRounds(
  transaction: QuickSessionRepository,
  nextId: QuickSessionDependencies["nextId"],
  groupId: string,
  courtPlayerCounts: TemporaryGroupState["courtPlayerCounts"],
  players: TemporaryGroupState["players"],
  roundsToImport: readonly TemporaryRound[],
  hasCurrentRound: boolean,
  playerIds: Map<string, string>,
  now: Date,
) {
  if (roundsToImport.length === 0) return;
  const sessionId = nextId("ses");
  const sessionStartedAt = new Date(now.getTime() - roundsToImport.length * 60_000);
  const sessionEndedAt = hasCurrentRound ? null : now;
  const session: SessionRecord = {
    id: sessionId,
    groupId,
    courtCount: courtPlayerCounts.length,
    courtPlayerCounts,
    status: hasCurrentRound ? "active" : "completed",
    currentRoundNumber: roundsToImport.length,
    startedAt: sessionStartedAt,
    endedAt: sessionEndedAt,
    version: roundsToImport.length + 1,
  };
  const attendance: AttendanceRecord[] = players.map((player) => ({
    sessionId,
    playerId: playerIds.get(player.id)!,
    joinedRound: 1,
    leftRound: null,
  }));
  await transaction.insertSession(session, attendance);

  for (const savedRound of roundsToImport) {
    const isActiveRound = hasCurrentRound && savedRound.roundNumber === roundsToImport.length;
    const roundId = nextId("rnd");
    const startedAt = new Date(sessionStartedAt.getTime() + (savedRound.roundNumber - 1) * 60_000);
    const round: RoundRecord = {
      id: roundId,
      sessionId,
      roundNumber: savedRound.roundNumber,
      status: isActiveRound ? "started" : "completed",
      seed: savedRound.seed,
      scoreBreakdown: emptyScore,
      createdAt: startedAt,
      startedAt,
      completedAt: isActiveRound ? null : startedAt,
      version: 1,
    };
    const matches: MatchRecord[] = [];
    const matchPlayers: MatchPlayerRecord[] = [];
    for (const court of savedRound.courts) {
      const matchId = nextId("mch");
      const hasScore = court.team1Score !== null && court.team2Score !== null;
      matches.push({
        id: matchId,
        roundId,
        courtNumber: court.courtNumber,
        rated: court.team1.length === 2 && court.team2.length === 2,
        status: hasScore ? "completed" : "pending",
        team1Score: court.team1Score,
        team2Score: court.team2Score,
        completedAt: hasScore ? startedAt : null,
        version: 1,
      });
      for (const playerId of court.team1) matchPlayers.push({ matchId, playerId: playerIds.get(playerId)!, team: 1, ratingBefore: null, ratingAfter: null });
      for (const playerId of court.team2) matchPlayers.push({ matchId, playerId: playerIds.get(playerId)!, team: 2, ratingBefore: null, ratingAfter: null });
    }
    const sits: RoundSitRecord[] = savedRound.sitting.map((playerId) => ({ roundId, playerId: playerIds.get(playerId)! }));
    const started: StartedRoundRecord = { round, matches, matchPlayers, sits };
    await transaction.insertStartedRound(started);
  }
  await replayRatings(groupId, transaction);
}

/** Saves a session played on one device into a group, with its players, rounds and scores (#354). */
export class QuickSessionService {
  constructor(
    private readonly repository: Transactional<QuickSessionRepository>,
    private readonly dependencies: QuickSessionDependencies,
  ) {}

  /**
   * Adds the session to the group `access` is for, or to a new group the account hosts when it is
   * null. All of it is saved or none. Returns the group's id; a repeat of `request` returns it again.
   */
  async save(accountId: string, access: GroupAccess | null, data: QuickSessionInput, request?: WriteRequest): Promise<string> {
    return this.repository.transaction((repository) =>
      oncePerRequest(repository, request, "save_quick_session", {
        run: () => this.write(repository, accountId, access, data),
        subject: (groupId) => groupId,
        repeat: async (groupId) => groupId,
      }),
    );
  }

  private async write(
    repository: QuickSessionRepository,
    accountId: string,
    access: GroupAccess | null,
    data: QuickSessionInput,
  ): Promise<string> {
    const { now, nextId } = this.dependencies;
    if (access) {
      if (!(await access.group())) notFound("The selected group was not found.");
      if (!(await can(access, "organize")).allowed) notAllowed("You do not have permission to add sessions to this group.");
    }
    const account = await repository.getPlayerAccount(accountId);
    const savedAt = now();
    const groupId = access?.groupId ?? nextId("grp");
    const members = new Set(access ? (await repository.listPlayers(groupId)).filter((p) => p.active).map((p) => p.id) : []);

    if (!access) {
      await repository.insertGroup({
        id: groupId, name: data.name, createdAt: savedAt, isPublic: data.isPublic, ownerAccountId: accountId,
      });
    }

    // A new group links its host only when exactly one session player has the account's name.
    const sameName = data.players.filter((player) => player.name.trim() === account?.name.trim());
    const linksAccount = (name: string) => name.trim() === account?.name.trim() && (access !== null || sameName.length === 1);
    const playerIds = new Map<string, string>();
    for (const player of data.players) {
      const memberId = data.playerMappings?.[player.id];
      if (memberId && members.has(memberId)) {
        playerIds.set(player.id, memberId);
        continue;
      }
      const playerId = nextId("ply");
      await repository.createPlayer({
        id: playerId,
        groupId,
        name: player.name.trim(),
        active: true,
        accountId: linksAccount(player.name) ? accountId : null,
      }, { initialRating: player.rating });
      playerIds.set(player.id, playerId);
    }

    await recordSessionRounds(
      repository,
      nextId,
      groupId,
      data.courtPlayerCounts,
      data.players,
      data.currentRound ? [...data.rounds, data.currentRound] : data.rounds,
      Boolean(data.currentRound),
      playerIds,
      savedAt,
    );
    return groupId;
  }
}
