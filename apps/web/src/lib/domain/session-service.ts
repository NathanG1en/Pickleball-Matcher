import { canonicalPairs, validateStayTogetherPairs, validateStayTogetherLineup } from "@/lib/matchmaking/stay-together";
import type { StayTogetherPair } from "@/lib/matchmaking/types";
import { DomainError } from "@/lib/domain/errors";
import { autoCloseOpenPlaySessionIfInactive } from "@/lib/sessions/open-play-auto-close";
import type { PlayRepository, ReplayRepository, RequestReceiptRepository, Transactional } from "@/lib/domain/repositories";
import { oncePerRequest, type WriteRequest } from "@/lib/domain/request-receipts";
import { replayRatings } from "@/lib/domain/rating-replay";
import { replayRatingsAndSynergies, replaySynergies } from "@/lib/domain/synergy-replay";
import type {
  AttendanceRecord,
  ChangeAttendanceInput,
  MatchPlayerRecord,
  MatchRecord,
  RecordResultInput,
  BatchRecordResultInput,
  RoundProposal,
  RoundProposalSnapshot,
  RoundRecord,
  SessionRecord,
  SessionServiceDependencies,
  StartedRoundRecord,
  StartSessionInput,
  UpdateCourtConfigInput,
} from "@/lib/domain/types";
import { DEFAULT_MATCHMAKING_CONFIG } from "@/lib/matchmaking/config";
import { candidateKey, generateRound } from "@/lib/matchmaking/generate-round";
import {
  matchmakingPlayers,
  sessionPairHistory,
} from "@/lib/matchmaking/proposal";

/** The steps sessions use (#290): the play area, the roster and rating replays. */
export type SessionServiceSteps = PlayRepository & ReplayRepository & RequestReceiptRepository;
export type SessionServiceRepository = Transactional<SessionServiceSteps>;

async function requiredSession(repository: SessionServiceRepository, sessionId: string) {
  const session = await repository.getSession(sessionId);
  if (!session) throw new DomainError("NOT_FOUND", "Session not found.");
  return session;
}

async function requiredRound(repository: SessionServiceRepository, roundId: string) {
  const round = await repository.getRound(roundId);
  if (!round) throw new DomainError("NOT_FOUND", "Round not found.");
  return round;
}

async function requiredMatch(repository: SessionServiceRepository, matchId: string) {
  const match = await repository.getMatch(matchId);
  if (!match) throw new DomainError("NOT_FOUND", "Match not found.");
  return match;
}

export class SessionService {
  constructor(
    private readonly repository: SessionServiceRepository,
    private readonly dependencies: SessionServiceDependencies,
  ) {}

  async startSession(input: StartSessionInput): Promise<SessionRecord> {
    if (!Number.isSafeInteger(input.courtCount) || input.courtCount <= 0) {
      throw new DomainError("INVALID_STATE", "At least one court is required.");
    }
    if (input.courtPlayerCounts && (
      input.courtPlayerCounts.length !== input.courtCount ||
      input.courtPlayerCounts.some((count) => ![2, 3, 4].includes(count)) ||
      input.courtPlayerCounts.reduce((sum, count) => sum + count, 0) > input.playerIds.length
    )) {
      throw new DomainError("INVALID_STATE", "Court sizes must be 2, 3, or 4 and fit the selected players.");
    }
    // Every selected player must be on this group's roster (#218): attendance, rounds and
    // ratings are scoped to the session's group.
    const roster = await this.repository.listPlayers(input.groupId, { includeInactive: true });
    const rosterIds = new Set(roster.map(player => player.id));
    if (input.playerIds.some(id => !rosterIds.has(id))) {
      throw new DomainError("INVALID_STATE", "Every selected player must belong to this group.");
    }
    const stayTogetherPairs = canonicalPairs(input.stayTogetherPairs ?? []);
    if (stayTogetherPairs.length) {
      const selected = input.playerIds.filter(id => roster.some(player => player.id === id && player.active));
      const error = validateStayTogetherPairs(stayTogetherPairs, selected);
      if (error) throw new DomainError("INVALID_STATE", error);
    }
    const now = this.dependencies.now();
    const session: SessionRecord = {
      id: this.dependencies.nextId("session"),
      groupId: input.groupId,
      courtCount: input.courtCount,
      stayTogetherPairs,
      courtPlayerCounts: input.courtPlayerCounts,
      status: "active",
      currentRoundNumber: 0,
      startedAt: now,
      endedAt: null,
      version: 1,
    };
    const attendance = [...new Set(input.playerIds)].map((playerId) => ({
      sessionId: session.id,
      playerId,
      joinedRound: 1,
      leftRound: null,
    }));
    return this.repository.transaction(async (repository) => {
      // A stale open play session closes in the same transaction, behind the lock open play
      // starts take (#225), instead of in a separate write before this one.
      await repository.lockGroupSessionStart(input.groupId);
      const activeOpenPlay = (await repository.listSessions(input.groupId))
        .find((existing) => existing.status === "active" && existing.type === "open_play");
      if (activeOpenPlay) await autoCloseOpenPlaySessionIfInactive(repository, activeOpenPlay, now);
      await repository.insertSession(session, attendance);
      return session;
    });
  }

  async changeAttendance(input: ChangeAttendanceInput): Promise<AttendanceRecord> {
    return this.repository.transaction(async (repository) => {
      await repository.lockPartnerRequests(input.sessionId);
      const session = await requiredSession(repository, input.sessionId);
      if (input.present) {
        const groupPlayers = await repository.listPlayers(session.groupId);
        const player = groupPlayers.find((p) => p.id === input.playerId);
        if (!player || !player.active) {
          throw new DomainError("INVALID_STATE", "Player is not an active member of this group.");
        }
      }
      const records = await repository.listAttendance(input.sessionId);
      const existing = records.find((item) => item.playerId === input.playerId);
      const nextRound = session.currentRoundNumber + 1;
      const attendance: AttendanceRecord = input.present
        ? {
            sessionId: input.sessionId,
            playerId: input.playerId,
            joinedRound: existing?.leftRound === null ? Math.min(existing.joinedRound, nextRound) : nextRound,
            leftRound: null,
          }
        : {
            sessionId: input.sessionId,
            playerId: input.playerId,
            joinedRound: existing?.joinedRound ?? nextRound,
            leftRound: nextRound,
          };
      await repository.saveAttendance(attendance);
      const rounds = await repository.listStartedRounds(input.sessionId);
      const latestStarted = rounds.toSorted((a, b) => b.round.roundNumber - a.round.roundNumber)[0];
      if (latestStarted && latestStarted.round.status === "started") {
        const isPlayingInRound = latestStarted.matchPlayers.some(
          (mp) => mp.playerId === input.playerId,
        );
        if (input.present && !isPlayingInRound) {
          await repository.addRoundSit(latestStarted.round.id, input.playerId);
        } else if (
          !input.present &&
          existing &&
          existing.joinedRound > latestStarted.round.roundNumber
        ) {
          await repository.removeRoundSit(latestStarted.round.id, input.playerId);
        }
      }
      return attendance;
    });
  }

  async updateStayTogetherPairs(input: { sessionId: string; sessionVersion: number; pairs: readonly StayTogetherPair[] }): Promise<SessionRecord> {
    return this.repository.transaction(async repository => {
      await repository.lockPartnerRequests(input.sessionId);
      const session = await requiredSession(repository, input.sessionId);
      if (session.status !== "active") throw new DomainError("INVALID_STATE", "The session has ended.");
      if (session.type === "open_play") throw new DomainError("INVALID_STATE", "Stay Together is available in normal sessions only.");
      if (session.version !== input.sessionVersion) throw new DomainError("INVALID_STATE", "The session changed. Refresh and try again.");
      const roster = await repository.listPlayers(session.groupId, { includeInactive: true });
      const attendance = await repository.listAttendance(session.id);
      const pairs = canonicalPairs(input.pairs);
      const error = validateStayTogetherPairs(pairs, roster.map(p => p.id));
      if (error) throw new DomainError("INVALID_STATE", error);
      const existing = new Set(canonicalPairs(session.stayTogetherPairs ?? []).map(pair => JSON.stringify(pair)));
      for (const pair of pairs) {
        if (existing.has(JSON.stringify(pair))) continue;
        if (!pair.every(id => roster.some(p => p.id === id && p.active) && attendance.some(a => a.playerId === id && a.leftRound === null))) {
          throw new DomainError("INVALID_STATE", "New Stay Together partners must be currently attending this session.");
        }
      }
      const updated = await repository.updateSession({ ...session, stayTogetherPairs: pairs }, session.version);
      return updated;
    });
  }

  async updateCourtConfig(input: UpdateCourtConfigInput): Promise<{ session: SessionRecord; proposal?: RoundProposal }> {
    return this.repository.transaction(async (repository) => {
      const session = await requiredSession(repository, input.sessionId);
      if (session.status !== "active") {
        throw new DomainError("INVALID_STATE", "The session has ended.");
      }
      if (!Number.isSafeInteger(input.courtCount) || input.courtCount <= 0 || input.courtCount > 32) {
        throw new DomainError("INVALID_STATE", "Court count must be between 1 and 32.");
      }

      const [players, attendance, rounds] = await Promise.all([
        repository.listPlayers(session.groupId),
        repository.listAttendance(input.sessionId),
        repository.listStartedRounds(input.sessionId),
      ]);
      const activePlayers = matchmakingPlayers(players, attendance, rounds, session.currentRoundNumber, Boolean(session.stayTogetherPairs?.length));

      if (input.courtPlayerCounts) {
        if (
          input.courtPlayerCounts.length !== input.courtCount ||
          input.courtPlayerCounts.some((count) => ![2, 3, 4].includes(count))
        ) {
          throw new DomainError("INVALID_STATE", "Court sizes must be 2, 3, or 4 and match the court count.");
        }
        const totalCourtCapacity = input.courtPlayerCounts.reduce((sum, count) => sum + count, 0);
        if (totalCourtCapacity > activePlayers.length) {
          throw new DomainError("INVALID_STATE", "Court sizes cannot exceed the number of present players.");
        }
      }

      const updatedSession = await repository.updateSession({
        ...session,
        courtCount: input.courtCount,
        courtPlayerCounts: input.courtPlayerCounts ? [...input.courtPlayerCounts] : undefined,
      }, session.version);

      const latestStarted = rounds.at(-1);
      const isRoundInProgress = latestStarted && latestStarted.round.status === "started";
      let proposal: RoundProposal | undefined;

      if (!isRoundInProgress && activePlayers.length >= 2) {
        try {
          const result = generateRound({
            players: activePlayers,
            courts: updatedSession.courtCount,
            courtPlayerCounts: updatedSession.courtPlayerCounts,
            stayTogetherPairs: updatedSession.stayTogetherPairs,
            pairHistory: sessionPairHistory(rounds),
            config: DEFAULT_MATCHMAKING_CONFIG,
            seed: this.dependencies.nextSeed(),
          });
          if (!result.ok && updatedSession.stayTogetherPairs?.length) throw new DomainError("INVALID_STATE", result.error.message);
          if (result.ok) {
            proposal = result.value;
          }
        } catch (error) {
          if (updatedSession.stayTogetherPairs?.length) throw error;
          // If proposal cannot be generated with current configuration, leave undefined
        }
      }

      return { session: updatedSession, proposal };
    });
  }

  async proposeRound(
    sessionId: string,
    seed = this.dependencies.nextSeed(),
    temperature = 0,
  ): Promise<RoundProposal> {
    const session = await requiredSession(this.repository, sessionId);
    return this.proposeRoundForSession(session, seed, temperature);
  }

  /** Reuse an authorized session record while loading the remaining read inputs. */
  async proposeRoundForSession(
    session: SessionRecord,
    seed = this.dependencies.nextSeed(),
    temperature = 0,
  ): Promise<RoundProposal> {
    const [players, attendance, rounds] = await Promise.all([
      this.repository.listPlayers(session.groupId),
      this.repository.listAttendance(session.id),
      this.repository.listStartedRounds(session.id),
    ]);
    return this.proposeRoundFromSnapshot({ session, players, attendance, rounds }, seed, temperature);
  }

  /** No reads or caching: callers supply data loaded for this read-only request. */
  proposeRoundFromSnapshot(
    { session, players, attendance, rounds }: RoundProposalSnapshot,
    seed = this.dependencies.nextSeed(),
    temperature = 0,
  ): RoundProposal {
    const result = generateRound({
      players: matchmakingPlayers(players, attendance, rounds, session.currentRoundNumber, Boolean(session.stayTogetherPairs?.length)),
      courts: session.courtCount,
      courtPlayerCounts: session.courtPlayerCounts,
      stayTogetherPairs: session.stayTogetherPairs,
      pairHistory: sessionPairHistory(rounds),
      config: DEFAULT_MATCHMAKING_CONFIG,
      seed,
      temperature,
    });
    if (!result.ok) throw new DomainError(result.error.code, result.error.message);
    return result.value;
  }

  private async validateSuppliedLineup(repository: SessionServiceRepository, session: SessionRecord, proposal: RoundProposal): Promise<void> {
    const [roster, attendance, rounds] = await Promise.all([repository.listPlayers(session.groupId), repository.listAttendance(session.id), repository.listStartedRounds(session.id)]);
    const present = matchmakingPlayers(roster, attendance, rounds, session.currentRoundNumber, Boolean(session.stayTogetherPairs?.length)).map(p => p.id);
    const all = [...proposal.courts.flatMap(c => [...c.team1, ...c.team2]), ...proposal.sitting];
    // A lineup built before someone arrived or left (another device, a player leaving
    // from their phone) names who changed instead of failing with a generic shape error.
    const nameOf = (id: string) => roster.find(p => p.id === id)?.name ?? "A player";
    const departed = all.filter(id => !present.includes(id)).map(id => `${nameOf(id)} left`);
    const missing = present.filter(id => !all.includes(id)).map(id => `${nameOf(id)} isn't in it`);
    if (departed.length > 0 || missing.length > 0) {
      throw new DomainError("INVALID_STATE", `The lineup is out of date: ${[...departed, ...missing].join(", ")}. Refresh the lineup before starting.`);
    }
    const doubles = Math.min(Math.floor(present.length / 4), session.courtCount);
    const sizes = session.courtPlayerCounts ?? [...Array<number>(doubles).fill(4), ...(session.courtCount > doubles && present.length - doubles * 4 >= 2 ? [2] : [])];
    if (all.length !== present.length || new Set(all).size !== all.length || all.some(id => !present.includes(id)) || proposal.courts.length !== sizes.length || proposal.courts.some((c, i) => c.courtNumber !== i + 1 || c.team1.length + c.team2.length !== sizes[i] || c.team1.length < 1 || c.team2.length < 1 || c.team1.length > 2 || c.team2.length > 2)) {
      throw new DomainError("INVALID_STATE", "The lineup must include every present player once and match the configured courts.");
    }
    const error = validateStayTogetherLineup(proposal, session.stayTogetherPairs ?? [], present);
    if (error) throw new DomainError("INVALID_STATE", error);
  }

  async startRound(sessionId: string, proposal: RoundProposal, expectedVersion?: number): Promise<RoundRecord> {
    return this.repository.transaction(async (repository) => {
      const session = await requiredSession(repository, sessionId);
      if (session.status !== "active") {
        throw new DomainError("INVALID_STATE", "The session has ended.");
      }
      if (expectedVersion !== undefined && session.version !== expectedVersion) throw new DomainError("INVALID_STATE", "The session changed. Refresh the lineup before starting.");
      // Always check: a lineup can be stale after a player leaves or arrives elsewhere.
      await this.validateSuppliedLineup(repository, session, proposal);
      const now = this.dependencies.now();
      const round: RoundRecord = {
        id: this.dependencies.nextId("round"),
        sessionId,
        roundNumber: session.currentRoundNumber + 1,
        status: "started",
        seed: proposal.seed,
        scoreBreakdown: proposal.scoreBreakdown,
        createdAt: now,
        startedAt: now,
        completedAt: null,
        version: 1,
      };
      const matches: MatchRecord[] = [];
      const matchPlayers: MatchPlayerRecord[] = [];
      for (const court of proposal.courts) {
        const match: MatchRecord = {
          id: this.dependencies.nextId("match"),
          roundId: round.id,
          courtNumber: court.courtNumber,
          rated: court.team1.length === 2 && court.team2.length === 2,
          status: "pending",
          team1Score: null,
          team2Score: null,
          completedAt: null,
          version: 1,
        };
        matches.push(match);
        matchPlayers.push(
          ...court.team1.map((playerId) => ({
            matchId: match.id,
            playerId,
            team: 1 as const,
            ratingBefore: null,
            ratingAfter: null,
          })),
          ...court.team2.map((playerId) => ({
            matchId: match.id,
            playerId,
            team: 2 as const,
            ratingBefore: null,
            ratingAfter: null,
          })),
        );
      }
      await repository.insertStartedRound({
        round,
        matches,
        matchPlayers,
        sits: proposal.sitting.map((playerId) => ({ roundId: round.id, playerId })),
      });
      await repository.updateSession({
        ...session,
        currentRoundNumber: round.roundNumber,
      }, session.version);
      return round;
    });
  }

  /** Pass the group the caller was authorized for as `scope`: another group's match is refused as not found. */
  async recordResult(
    input: RecordResultInput,
    scope?: { readonly groupId: string },
    /** Sending the same request again answers with the saved match (#354). */
    request?: WriteRequest,
  ): Promise<MatchRecord> {
    if (
      !Number.isSafeInteger(input.team1Score) ||
      !Number.isSafeInteger(input.team2Score) ||
      input.team1Score < 0 ||
      input.team2Score < 0 ||
      input.team1Score === input.team2Score
    ) {
      throw new DomainError("INVALID_RESULT", "Enter two different non-negative whole scores.");
    }
    const save = async (repository: SessionServiceRepository): Promise<MatchRecord> => {
      await repository.lockSynergyState();
      const match = await requiredMatch(repository, input.matchId);
      const round = await requiredRound(repository, match.roundId);
      const session = await requiredSession(repository, round.sessionId);
      if (scope && session.groupId !== scope.groupId) throw new DomainError("NOT_FOUND", "Match not found.");
      if (input.matchVersion !== undefined && input.matchVersion !== match.version) {
        throw new DomainError("INVALID_STATE", "A match changed. Refresh before saving.");
      }
      const updated = await repository.updateMatch({
        ...match,
        status: "completed",
        team1Score: input.team1Score,
        team2Score: input.team2Score,
        completedAt: match.completedAt ?? this.dependencies.now(),
      }, match.version);
      if (round.status === "completed" || session.status === "completed") {
        await replayRatingsAndSynergies(session.groupId, repository);
      } else {
        await replayRatings(session.groupId, repository);
      }
      return updated;
    };
    return this.repository.transaction((repository) =>
      oncePerRequest(repository, request, "record_result", {
        run: () => save(repository),
        subject: (match) => match.id,
        repeat: async (matchId) => {
          if (matchId !== input.matchId) throw new DomainError("CONFLICT", "That request key was already used for another game.");
          return requiredMatch(repository, matchId);
        },
      }),
    );
  }

  async recordMultipleResults(
    inputs: readonly BatchRecordResultInput[],
    scope?: { readonly groupId: string; readonly sessionId?: string },
  ): Promise<MatchRecord[]> {
    if (inputs.length === 0) return [];
    if (new Set(inputs.map(input => input.matchId)).size !== inputs.length) {
      throw new DomainError("INVALID_RESULT", "A match can only appear once in a score batch.");
    }
    for (const input of inputs) {
      if (
        !Number.isSafeInteger(input.team1Score) ||
        !Number.isSafeInteger(input.team2Score) ||
        input.team1Score < 0 ||
        input.team2Score < 0 ||
        input.team1Score === input.team2Score
      ) {
        throw new DomainError("INVALID_RESULT", "Enter two different non-negative whole scores for each match.");
      }
    }
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const contexts = await repository.getMatchResultContexts(inputs.map(input => input.matchId));
      const byId = new Map(contexts.map(context => [context.match.id, context]));
      const first = byId.get(inputs[0].matchId);
      if (!first) throw new DomainError("NOT_FOUND", "Match not found.");
      for (const input of inputs) {
        const context = byId.get(input.matchId);
        if (!context) throw new DomainError("NOT_FOUND", "Match not found.");
        if (context.groupId !== (scope?.groupId ?? first.groupId) ||
            context.sessionId !== (scope?.sessionId ?? first.sessionId)) {
          // A scoped caller outside the match's group/session gets NOT_FOUND so match ids never confirm existence (#318).
          if (scope) throw new DomainError("NOT_FOUND", "Match not found.");
          throw new DomainError("INVALID_STATE", "Every match must belong to the selected group and session.");
        }
        if (input.matchVersion !== undefined && input.matchVersion !== context.match.version) {
          throw new DomainError("INVALID_STATE", "A match changed. Refresh the session before saving these scores.");
        }
      }
      const updatedMatches = await repository.updateMatches(inputs.map((input) => {
        const match = byId.get(input.matchId)!.match;
        return {
          record: {
            ...match,
            status: "completed" as const,
            team1Score: input.team1Score,
            team2Score: input.team2Score,
            completedAt: match.completedAt ?? this.dependencies.now(),
          },
          expectedVersion: match.version,
        };
      }));
      if (contexts.some(context => context.roundStatus === "completed" || context.sessionStatus === "completed")) {
        await replayRatingsAndSynergies(first.groupId, repository);
      } else {
        await replayRatings(first.groupId, repository);
      }
      return [...updatedMatches];
    });
  }

  async recalculateSynergies(): Promise<void> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      await replaySynergies(repository);
    });
  }

  /** `scope` works as in `recordResult`. */
  async cancelMatch(matchId: string, scope?: { readonly groupId: string }): Promise<MatchRecord> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const match = await requiredMatch(repository, matchId);
      const round = await requiredRound(repository, match.roundId);
      const session = await requiredSession(repository, round.sessionId);
      if (scope && session.groupId !== scope.groupId) throw new DomainError("NOT_FOUND", "Match not found.");
      const updated = await repository.updateMatch({
        ...match,
        status: "cancelled",
        team1Score: null,
        team2Score: null,
        completedAt: match.completedAt ?? this.dependencies.now(),
      }, match.version);
      await replayRatingsAndSynergies(session.groupId, repository);
      return updated;
    });
  }

  async deleteMatch(matchId: string): Promise<void> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const match = await repository.getMatch(matchId);
      if (!match) return;
      const round = await requiredRound(repository, match.roundId);
      const session = await requiredSession(repository, round.sessionId);
      await repository.deleteMatch(matchId);
      await replayRatingsAndSynergies(session.groupId, repository);
    });
  }

  async completeRound(
    roundId: string,
    expectedVersion?: number,
    results: readonly BatchRecordResultInput[] = [],
    /** Sending the same request again answers with the finished round (#354). */
    request?: WriteRequest,
  ): Promise<RoundRecord> {
    if (new Set(results.map((r) => r.matchId)).size !== results.length) {
      throw new DomainError("INVALID_RESULT", "A match can only appear once in a score batch.");
    }
    for (const r of results) {
      if (
        !Number.isSafeInteger(r.team1Score) ||
        !Number.isSafeInteger(r.team2Score) ||
        r.team1Score < 0 ||
        r.team2Score < 0 ||
        r.team1Score === r.team2Score
      ) {
        throw new DomainError("INVALID_RESULT", "Enter two different non-negative whole scores for each match.");
      }
    }

    const save = async (repository: SessionServiceRepository) => {
      await repository.lockSynergyState();
      const initial = await repository.getRoundCompletionContext(roundId);
      if (!initial) throw new DomainError("NOT_FOUND", "Round not found.");
      const { round } = initial;
      if (expectedVersion !== undefined) {
        if (round.status !== "started") throw new DomainError("INVALID_STATE", "That round is already finished. Read the session again.");
        if (round.version !== expectedVersion) throw new DomainError("INVALID_STATE", "That round changed. Read the session again.");
      }

      if (results.length > 0) {
        const contexts = await repository.getMatchResultContexts(results.map((r) => r.matchId));
        const byId = new Map(contexts.map((c) => [c.match.id, c]));
        for (const r of results) {
          const matchContext = byId.get(r.matchId);
          if (!matchContext || matchContext.match.roundId !== roundId) {
            throw new DomainError("NOT_FOUND", "Match not found.");
          }
          if (r.matchVersion !== undefined && r.matchVersion !== matchContext.match.version) {
            throw new DomainError("INVALID_STATE", "A match changed. Refresh before saving.");
          }
        }
        await repository.updateMatches(results.map((r) => {
          const match = byId.get(r.matchId)!.match;
          return {
            record: {
              ...match,
              status: "completed" as const,
              team1Score: r.team1Score,
              team2Score: r.team2Score,
              completedAt: match.completedAt ?? this.dependencies.now(),
            },
            expectedVersion: match.version,
          };
        }));
      }

      const context = results.length > 0 ? await repository.getRoundCompletionContext(roundId) : initial;
      if (!context) throw new DomainError("NOT_FOUND", "Round not found.");
      for (const { match, playerCount } of context.pendingMatches) {
        if (playerCount === 2) {
          await repository.updateMatch({
            ...match,
            status: "cancelled",
          }, match.version);
        } else {
          throw new DomainError("UNRESOLVED_MATCHES", "Resolve every court before continuing.");
        }
      }
      const updated = await repository.updateRound({
        ...context.round,
        status: "completed" as const,
        completedAt: this.dependencies.now(),
      }, context.round.version);

      if (results.length > 0) {
        const session = await requiredSession(repository, round.sessionId);
        await replayRatingsAndSynergies(session.groupId, repository);
      } else {
        await replaySynergies(repository);
      }

      return updated;
    };
    return this.repository.transaction((repository) =>
      oncePerRequest(repository, request, "complete_round", {
        run: () => save(repository),
        subject: (round) => round.id,
        repeat: async (finishedId) => {
          if (finishedId !== roundId) throw new DomainError("CONFLICT", "That request key was already used for another round.");
          return requiredRound(repository, finishedId);
        },
      }),
    );
  }

  async saveAndStartNextRound(input: {
    sessionId: string;
    roundId: string;
    results: readonly BatchRecordResultInput[];
    nextProposal?: RoundProposal;
    seed?: number;
    expectedSessionVersion?: number;
    expectedRoundVersion?: number;
    /** Sending the same request again answers with the rounds it finished and started (#354). */
    request?: WriteRequest;
  }): Promise<{ completedRound: RoundRecord; startedRound: StartedRoundRecord }> {
    if (new Set(input.results.map((r) => r.matchId)).size !== input.results.length) {
      throw new DomainError("INVALID_RESULT", "A match can only appear once in a score batch.");
    }
    for (const r of input.results) {
      if (
        !Number.isSafeInteger(r.team1Score) ||
        !Number.isSafeInteger(r.team2Score) ||
        r.team1Score < 0 ||
        r.team2Score < 0 ||
        r.team1Score === r.team2Score
      ) {
        throw new DomainError("INVALID_RESULT", "Enter two different non-negative whole scores for each match.");
      }
    }

    const { request } = input;
    const save = async (repository: SessionServiceRepository) => {
      await repository.lockSynergyState();
      const session = await requiredSession(repository, input.sessionId);
      if (session.status !== "active") {
        throw new DomainError("INVALID_STATE", "The session has ended.");
      }
      if (input.expectedSessionVersion !== undefined && session.version !== input.expectedSessionVersion) {
        throw new DomainError("INVALID_STATE", "The session changed. Refresh before continuing.");
      }

      const currentRound = await requiredRound(repository, input.roundId);
      if (currentRound.sessionId !== session.id || currentRound.status !== "started" || currentRound.roundNumber !== session.currentRoundNumber) {
        throw new DomainError("INVALID_STATE", "Only the current started round can be advanced.");
      }
      if (input.expectedRoundVersion !== undefined && currentRound.version !== input.expectedRoundVersion) {
        throw new DomainError("INVALID_STATE", "The round changed. Refresh before continuing.");
      }
      if (input.nextProposal) await this.validateSuppliedLineup(repository, session, input.nextProposal);

      // 1. Save scores if provided
      if (input.results.length > 0) {
        const contexts = await repository.getMatchResultContexts(input.results.map((r) => r.matchId));
        const byId = new Map(contexts.map((c) => [c.match.id, c]));
        for (const r of input.results) {
          const context = byId.get(r.matchId);
          if (!context || context.match.roundId !== input.roundId) {
            throw new DomainError("NOT_FOUND", "Match not found.");
          }
          if (r.matchVersion !== undefined && r.matchVersion !== context.match.version) {
            throw new DomainError("INVALID_STATE", "A match changed. Refresh before saving.");
          }
        }
        await repository.updateMatches(input.results.map((r) => {
          const match = byId.get(r.matchId)!.match;
          return {
            record: {
              ...match,
              status: "completed" as const,
              team1Score: r.team1Score,
              team2Score: r.team2Score,
              completedAt: match.completedAt ?? this.dependencies.now(),
            },
            expectedVersion: match.version,
          };
        }));
      }

      // 2. Complete current round
      const roundContext = await repository.getRoundCompletionContext(input.roundId);
      if (!roundContext) throw new DomainError("NOT_FOUND", "Round not found.");
      for (const { match, playerCount } of roundContext.pendingMatches) {
        if (playerCount === 2) {
          await repository.updateMatch({
            ...match,
            status: "cancelled",
          }, match.version);
        } else {
          throw new DomainError("UNRESOLVED_MATCHES", "Resolve every court before continuing.");
        }
      }
      const completedRound = await repository.updateRound({
        ...roundContext.round,
        status: "completed",
        completedAt: this.dependencies.now(),
      }, roundContext.round.version);

      // 3. Replay ratings and synergies
      await replayRatingsAndSynergies(session.groupId, repository);

      // 4. Determine next round proposal
      let proposal = input.nextProposal;
      if (!proposal) {
        const [players, attendance, rounds] = await Promise.all([
          repository.listPlayers(session.groupId),
          repository.listAttendance(session.id),
          repository.listStartedRounds(session.id),
        ]);
        const result = generateRound({
          players: matchmakingPlayers(players, attendance, rounds, session.currentRoundNumber, Boolean(session.stayTogetherPairs?.length)),
          courts: session.courtCount,
          courtPlayerCounts: session.courtPlayerCounts,
          stayTogetherPairs: session.stayTogetherPairs,
          pairHistory: sessionPairHistory(rounds),
          config: DEFAULT_MATCHMAKING_CONFIG,
          seed: input.seed ?? this.dependencies.nextSeed(),
        });
        if (!result.ok) throw new DomainError(result.error.code, result.error.message);
        proposal = result.value;
      }

      // 5. Start next round
      const now = this.dependencies.now();
      const nextRound: RoundRecord = {
        id: this.dependencies.nextId("round"),
        sessionId: session.id,
        roundNumber: session.currentRoundNumber + 1,
        status: "started",
        seed: proposal.seed,
        scoreBreakdown: proposal.scoreBreakdown,
        createdAt: now,
        startedAt: now,
        completedAt: null,
        version: 1,
      };
      const matches: MatchRecord[] = [];
      const matchPlayers: MatchPlayerRecord[] = [];
      for (const court of proposal.courts) {
        const match: MatchRecord = {
          id: this.dependencies.nextId("match"),
          roundId: nextRound.id,
          courtNumber: court.courtNumber,
          rated: court.team1.length === 2 && court.team2.length === 2,
          status: "pending",
          team1Score: null,
          team2Score: null,
          completedAt: null,
          version: 1,
        };
        matches.push(match);
        matchPlayers.push(
          ...court.team1.map((playerId) => ({
            matchId: match.id,
            playerId,
            team: 1 as const,
            ratingBefore: null,
            ratingAfter: null,
          })),
          ...court.team2.map((playerId) => ({
            matchId: match.id,
            playerId,
            team: 2 as const,
            ratingBefore: null,
            ratingAfter: null,
          })),
        );
      }
      const startedRoundRecord: StartedRoundRecord = {
        round: nextRound,
        matches,
        matchPlayers,
        sits: proposal.sitting.map((playerId) => ({ roundId: nextRound.id, playerId })),
      };
      await repository.insertStartedRound(startedRoundRecord);
      await repository.updateSession({
        ...session,
        currentRoundNumber: nextRound.roundNumber,
      }, session.version);

      return { completedRound, startedRound: startedRoundRecord };
    };
    return this.repository.transaction((repository) =>
      oncePerRequest(repository, request, "advance_round", {
        run: () => save(repository),
        subject: ({ completedRound }) => completedRound.id,
        repeat: async (finishedId) => {
          if (finishedId !== input.roundId) throw new DomainError("CONFLICT", "That request key was already used for another round.");
          const completedRound = await requiredRound(repository, finishedId);
          const startedRound = (await repository.listStartedRounds(input.sessionId))
            .find(({ round }) => round.roundNumber === completedRound.roundNumber + 1);
          if (!startedRound) throw new DomainError("CONFLICT", "That round was finished, then the next one was undone.");
          return { completedRound, startedRound };
        },
      }),
    );
  }

  async undoLatestRound(sessionId: string): Promise<RoundRecord> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const session = await requiredSession(repository, sessionId);
      const rounds = await repository.listStartedRounds(sessionId);
      const latest = rounds.toSorted((a, b) => b.round.roundNumber - a.round.roundNumber)[0];
      if (!latest) throw new DomainError("INVALID_STATE", "There is no round to undo.");
      const nextCurrentRoundNumber = Math.max(0, session.currentRoundNumber - 1);
      const nextRoundNumber = nextCurrentRoundNumber + 1;
      const attendance = await repository.listAttendance(sessionId);
      await repository.deleteRound(latest.round.id);
      for (const record of attendance) {
        const clampedJoined = Math.min(record.joinedRound, nextRoundNumber);
        const clampedLeft = record.leftRound !== null ? Math.min(record.leftRound, nextRoundNumber) : null;
        if (clampedJoined !== record.joinedRound || clampedLeft !== record.leftRound) {
          await repository.saveAttendance({
            ...record,
            joinedRound: clampedJoined,
            leftRound: clampedLeft,
          });
        }
      }
      await repository.updateSession({
        ...session,
        currentRoundNumber: nextCurrentRoundNumber,
      }, session.version);
      await replayRatingsAndSynergies(session.groupId, repository);
      return latest.round;
    });
  }

  async reshuffleRound(
    sessionId: string,
    seed = this.dependencies.nextSeed(),
    temperature = 0,
  ): Promise<RoundProposal> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const session = await requiredSession(repository, sessionId);
      const rounds = await repository.listStartedRounds(sessionId);
      const latest = rounds.toSorted((a, b) => b.round.roundNumber - a.round.roundNumber)[0];
      if (!latest) throw new DomainError("INVALID_STATE", "There is no round to reshuffle.");

      const remainingRounds = rounds.filter((r) => r.round.id !== latest.round.id);
      const [players, attendance] = await Promise.all([
        repository.listPlayers(session.groupId),
        repository.listAttendance(sessionId),
      ]);
      const targetRoundNumber = Math.max(0, session.currentRoundNumber - 1);
      const targetNextRound = targetRoundNumber + 1;
      const clampedAttendance: AttendanceRecord[] = [];
      for (const record of attendance) {
        const clampedJoined = Math.min(record.joinedRound, targetNextRound);
        const clampedLeft =
          record.leftRound !== null ? Math.min(record.leftRound, targetNextRound) : null;
        if (clampedJoined !== record.joinedRound || clampedLeft !== record.leftRound) {
          const updatedRecord: AttendanceRecord = {
            ...record,
            joinedRound: clampedJoined,
            leftRound: clampedLeft,
          };
          await repository.saveAttendance(updatedRecord);
          clampedAttendance.push(updatedRecord);
        } else {
          clampedAttendance.push(record);
        }
      }
      const activePlayers = matchmakingPlayers(
        players,
        clampedAttendance,
        remainingRounds,
        targetRoundNumber,
        Boolean(session.stayTogetherPairs?.length),
      );

      const result = generateRound({
        players: activePlayers,
        courts: session.courtCount,
        courtPlayerCounts: session.courtPlayerCounts,
        stayTogetherPairs: session.stayTogetherPairs,
        pairHistory: sessionPairHistory(remainingRounds),
        config: DEFAULT_MATCHMAKING_CONFIG,
        seed,
        temperature,
      });
      if (!result.ok) throw new DomainError(result.error.code, result.error.message);

      const latestCourts = latest.matches.map((m) => {
        const members = latest.matchPlayers.filter((mp) => mp.matchId === m.id);
        return {
          courtNumber: m.courtNumber,
          team1: members.filter((mp) => mp.team === 1).map((mp) => mp.playerId),
          team2: members.filter((mp) => mp.team === 2).map((mp) => mp.playerId),
        };
      });
      const latestKey = candidateKey({
        courts: latestCourts,
        sitting: latest.sits.map((s) => s.playerId),
      });

      let proposal = result.value;
      if (candidateKey(proposal) === latestKey) {
        for (let attempt = 0; attempt < 3; attempt++) {
          const retrySeed = (seed + (attempt + 1) * 7919 + 1013) % 0xffff_ffff;
          const retryResult = generateRound({
            players: activePlayers,
            courts: session.courtCount,
            courtPlayerCounts: session.courtPlayerCounts,
            stayTogetherPairs: session.stayTogetherPairs,
            pairHistory: sessionPairHistory(remainingRounds),
            config: DEFAULT_MATCHMAKING_CONFIG,
            seed: retrySeed,
            temperature,
          });
          if (retryResult.ok && candidateKey(retryResult.value) !== latestKey) {
            proposal = retryResult.value;
            break;
          }
        }
      }

      if (candidateKey(proposal) === latestKey) {
        throw new DomainError("NO_ALTERNATIVE", "No alternative lineup was found. The current lineup remains the fairest available matchup.");
      }

      await repository.deleteRound(latest.round.id);
      await repository.updateSession({
        ...session,
        currentRoundNumber: targetRoundNumber,
      }, session.version);
      await replayRatingsAndSynergies(session.groupId, repository);

      return proposal;
    });
  }

  async endSession(sessionId: string): Promise<SessionRecord> {
    return this.repository.transaction(async (repository) => {
      await repository.lockSynergyState();
      const session = await requiredSession(repository, sessionId);
      if (session.status === "completed") {
        return session;
      }
      const startedRounds = await repository.listStartedRounds(sessionId);
      let hadUnfinishedMatches = false;

      for (const sr of startedRounds) {
        if (sr.round.status === "started") {
          for (const match of sr.matches) {
            if (match.status === "pending") {
              hadUnfinishedMatches = true;
              await repository.updateMatch({
                ...match,
                status: "cancelled",
                team1Score: null,
                team2Score: null,
                completedAt: this.dependencies.now(),
              }, match.version);
            }
          }
          await repository.updateRound({
            ...sr.round,
            status: "completed",
            completedAt: this.dependencies.now(),
          }, sr.round.version);
        }
      }

      const updated = await repository.updateSession({
        ...session,
        status: "completed" as const,
        endedAt: this.dependencies.now(),
      }, session.version);
      if (hadUnfinishedMatches) {
        await replayRatingsAndSynergies(session.groupId, repository);
      } else {
        await replaySynergies(repository);
      }
      return updated;
    });
  }
}
