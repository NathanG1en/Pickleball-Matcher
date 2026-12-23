import { RepositoryConflictError } from "@/lib/db/postgres-repositories";
import { sessionGameRecord } from "@/lib/domain/open-play-store";
import type {
  AttendanceRecord,
  PartnerRequestRecord,
  MatchPlayerRecord,
  LiveStampRound,
  OpenPlaySyncGame,
  GameFields,
  SessionGame,
  SessionGameRecord,
  MatchRecord,
  MatchResultContext,
  RoundRecord,
  RoundCompletionContext,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";
import type { PlayRepository, VersionedUpdate } from "@/lib/domain/repositories";
import { InMemoryArea } from "./state";

/** In-memory sessions, attendance, rounds, games and partner requests (#290), the test twin of the Postgres area. */
export class InMemoryPlayRepository extends InMemoryArea implements PlayRepository {
  async listSessions(groupId: string) {
    return this.state.sessions
      .filter((session) => session.groupId === groupId)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  }

  async lockPartnerRequests(sessionId: string): Promise<void> { void sessionId; /* Database serialization is covered in Postgres. */ }

  async lockGroupSessionStart(groupId: string): Promise<void> { void groupId; /* Database serialization is covered in Postgres. */ }

  async listPartnerRequests(sessionId: string): Promise<readonly PartnerRequestRecord[]> {
    return this.state.partnerRequests.filter(request => request.sessionId === sessionId)
      .toSorted((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getPartnerRequest(requestId: string): Promise<PartnerRequestRecord | null> {
    return this.state.partnerRequests.find(request => request.id === requestId) ?? null;
  }

  async insertPartnerRequest(request: PartnerRequestRecord): Promise<void> {
    if (this.state.partnerRequests.some(item => item.id === request.id || (item.sessionId === request.sessionId && item.status === "pending" && (item.requesterPlayerId === request.requesterPlayerId || [item.requesterPlayerId, item.partnerPlayerId].sort().join(":") === [request.requesterPlayerId, request.partnerPlayerId].sort().join(":"))))) throw new Error("A request is already pending.");
    this.state.partnerRequests.push(structuredClone(request));
    this.repository.writeCount++;
  }

  async updatePartnerRequest(request: PartnerRequestRecord, expectedVersion: number): Promise<PartnerRequestRecord> {
    const index = this.state.partnerRequests.findIndex(item => item.id === request.id && item.version === expectedVersion);
    if (index === -1) throw new RepositoryConflictError("The request changed. Refresh and try again.");
    const saved = { ...request, version: expectedVersion + 1 };
    this.state.partnerRequests[index] = structuredClone(saved);
    this.repository.writeCount++;
    return saved;
  }

  async getSession(sessionId: string) {
    return this.state.sessions.find((session) => session.id === sessionId) ?? null;
  }

  async listAttendance(sessionId: string) {
    return this.state.attendance.filter((item) => item.sessionId === sessionId);
  }

  async listLiveStampRounds(sessionId: string): Promise<readonly LiveStampRound[]> {
    return (await this.repository.listStartedRounds(sessionId)).map(({ round, matches }) => ({ round, matches }));
  }

  async listOpenPlaySyncGames(sessionId: string): Promise<readonly OpenPlaySyncGame[]> {
    return this.sessionGames(sessionId);
  }

  async listSessionGames(sessionId: string): Promise<readonly SessionGame[]> {
    return this.sessionGames(sessionId);
  }

  private sessionGames(sessionId: string): SessionGame[] {
    return this.games
      .filter((game) => game.sessionId === sessionId)
      .toSorted((a, b) => a.courtNumber - b.courtNumber || a.id.localeCompare(b.id))
      .map((game) => ({
        game: sessionGameRecord(game, sessionId),
        matchPlayers: this.state.matchPlayers
          .filter((member) => member.matchId === game.id)
          .toSorted((a, b) => a.team - b.team || a.playerId.localeCompare(b.playerId)),
      }));
  }

  async insertSessionGame(game: SessionGameRecord, matchPlayers: readonly MatchPlayerRecord[]): Promise<void> {
    const taken = this.games.some((other) => other.sessionId === game.sessionId && other.roundId === null && other.courtNumber === game.courtNumber);
    if (taken) throw new Error("Court number already used by another game in this session.");
    this.state.sessionGames.push(structuredClone(game));
    this.state.matchPlayers.push(...structuredClone(matchPlayers));
    this.repository.writeCount += 1;
  }

  async listStartedRounds(sessionId: string): Promise<readonly StartedRoundRecord[]> {
    return this.state.rounds
      .filter((round) => round.sessionId === sessionId)
      .map((round) => {
        const matches = this.state.matches.filter((match) => match.roundId === round.id);
        const matchIds = new Set(matches.map((match) => match.id));
        return {
          round,
          matches,
          matchPlayers: this.state.matchPlayers.filter((item) => matchIds.has(item.matchId)),
          sits: this.state.roundSits.filter((sit) => sit.roundId === round.id),
        };
      });
  }

  async getRound(roundId: string) {
    return this.state.rounds.find((round) => round.id === roundId) ?? null;
  }

  async getRoundCompletionContext(roundId: string): Promise<RoundCompletionContext | null> {
    const round = this.state.rounds.find(item => item.id === roundId);
    if (!round) return null;
    return { round, pendingMatches: this.state.matches
      .filter(match => match.roundId === roundId && match.status === "pending")
      .sort((a, b) => a.courtNumber - b.courtNumber)
      .map(match => ({ match, playerCount: this.state.matchPlayers.filter(player => player.matchId === match.id).length })) };
  }

  async getMatch(matchId: string) {
    return this.state.matches.find((match) => match.id === matchId) ?? null;
  }

  async insertSession(session: SessionRecord, attendance: readonly AttendanceRecord[]) {
    this.state.sessions.push(structuredClone(session));
    this.state.attendance.push(...structuredClone(attendance));
    this.repository.writeCount += 1;
  }

  async updateSession(session: SessionRecord, expectedVersion: number): Promise<SessionRecord> {
    const index = this.state.sessions.findIndex((item) => item.id === session.id && item.version === expectedVersion);
    if (index === -1) throw new RepositoryConflictError();
    const saved = { ...session, version: expectedVersion + 1 };
    this.state.sessions[index] = structuredClone(saved);
    this.repository.writeCount += 1;
    return saved;
  }

  async updateSessionName(sessionId: string, name: string) {
    const session = this.state.sessions.find((item) => item.id === sessionId);
    if (session) {
      session.name = name;
      this.repository.writeCount += 1;
    }
  }

  async deleteSession(sessionId: string, groupId: string): Promise<void> {
    if (this.state.sessions.some(session => session.id === sessionId && session.groupId === groupId)) this.state.partnerRequests = this.state.partnerRequests.filter(request => request.sessionId !== sessionId);
    const session = this.state.sessions.find((s) => s.id === sessionId && s.groupId === groupId);
    if (!session) return;

    const sessionRoundIds = new Set(this.state.rounds.filter((r) => r.sessionId === sessionId).map((r) => r.id));
    const sessionMatchIds = new Set(this.games.filter((m) => m.sessionId === sessionId).map((m) => m.id));

    this.state.sessions = this.state.sessions.filter((s) => s.id !== sessionId);
    this.state.attendance = this.state.attendance.filter((a) => a.sessionId !== sessionId);
    this.state.matchPlayers = this.state.matchPlayers.filter((mp) => !sessionMatchIds.has(mp.matchId));
    this.state.roundSits = this.state.roundSits.filter((rs) => !sessionRoundIds.has(rs.roundId));
    this.state.matches = this.state.matches.filter((m) => !sessionRoundIds.has(m.roundId));
    this.state.sessionGames = this.state.sessionGames.filter((g) => g.sessionId !== sessionId);
    this.state.rounds = this.state.rounds.filter((r) => !sessionRoundIds.has(r.id));
    this.repository.writeCount += 1;
  }

  async saveAttendance(attendance: AttendanceRecord) {
    const index = this.state.attendance.findIndex(
      (item) =>
        item.sessionId === attendance.sessionId && item.playerId === attendance.playerId,
    );
    const nextRecord: AttendanceRecord = {
      ...attendance,
      joinedAt: attendance.joinedAt ?? (index !== -1 ? (this.state.attendance[index].joinedAt ?? null) : null),
      leftAt: attendance.leftRound === null ? null : (attendance.leftAt ?? null),
    };
    if (index === -1) this.state.attendance.push(structuredClone(nextRecord));
    else this.state.attendance[index] = structuredClone(nextRecord);
    this.repository.writeCount += 1;
  }

  async addRoundSit(roundId: string, playerId: string) {
    const exists = this.state.roundSits.some(
      (sit) => sit.roundId === roundId && sit.playerId === playerId,
    );
    if (!exists) {
      this.state.roundSits.push({ roundId, playerId });
      this.repository.writeCount += 1;
    }
  }

  async removeRoundSit(roundId: string, playerId: string) {
    const before = this.state.roundSits.length;
    this.state.roundSits = this.state.roundSits.filter(
      (sit) => !(sit.roundId === roundId && sit.playerId === playerId),
    );
    if (this.state.roundSits.length !== before) this.repository.writeCount += 1;
  }

  async insertStartedRound(record: StartedRoundRecord) {
    this.state.rounds.push(structuredClone(record.round));
    this.state.matches.push(...structuredClone(record.matches));
    this.state.matchPlayers.push(...structuredClone(record.matchPlayers));
    this.state.roundSits.push(...structuredClone(record.sits));
    this.repository.writeCount += 1;
  }

  async insertMatch(match: MatchRecord, matchPlayers: readonly MatchPlayerRecord[]) {
    this.state.matches.push(structuredClone(match));
    this.state.matchPlayers.push(...structuredClone(matchPlayers));
    this.repository.writeCount += 1;
  }

  /** A game's own fields, written over the stored game; where it is filed never changes (as in Postgres). */
  private gameFields(match: GameFields, version: number): GameFields {
    return { id: match.id, courtNumber: match.courtNumber, rated: match.rated, status: match.status,
      team1Score: match.team1Score, team2Score: match.team2Score, completedAt: match.completedAt, version };
  }

  private storedGameVersion(matchId: string): number | undefined {
    return (this.state.matches.find((item) => item.id === matchId) ?? this.state.sessionGames.find((item) => item.id === matchId))?.version;
  }

  private writeGame(match: GameFields, version: number): void {
    const fields = this.gameFields(match, version);
    const roundIndex = this.state.matches.findIndex((item) => item.id === match.id);
    if (roundIndex !== -1) {
      this.state.matches[roundIndex] = structuredClone({ ...this.state.matches[roundIndex], ...fields, courtNumber: this.state.matches[roundIndex].courtNumber });
      return;
    }
    const sessionIndex = this.state.sessionGames.findIndex((item) => item.id === match.id);
    this.state.sessionGames[sessionIndex] = structuredClone({ ...this.state.sessionGames[sessionIndex], ...fields, courtNumber: this.state.sessionGames[sessionIndex].courtNumber });
  }

  async updateMatch<M extends GameFields>(match: M, expectedVersion: number): Promise<M> {
    if (this.storedGameVersion(match.id) !== expectedVersion) throw new RepositoryConflictError();
    this.writeGame(match, expectedVersion + 1);
    this.repository.writeCount += 1;
    return { ...match, version: expectedVersion + 1 };
  }

  async getMatchResultContexts(matchIds: readonly string[]): Promise<readonly MatchResultContext[]> {
    const ids = new Set(matchIds);
    return this.state.matches.filter(match => ids.has(match.id)).flatMap(match => {
      const round = this.state.rounds.find(item => item.id === match.roundId);
      const session = round && this.state.sessions.find(item => item.id === round.sessionId);
      return round && session ? [{ match: structuredClone(match), groupId: session.groupId,
        sessionId: session.id, roundStatus: round.status, sessionStatus: session.status }] : [];
    });
  }

  async updateMatches<M extends GameFields>(updates: readonly VersionedUpdate<M>[]): Promise<readonly M[]> {
    if (updates.length === 0) return [];
    if (new Set(updates.map(update => update.record.id)).size !== updates.length || updates.some(update => this.storedGameVersion(update.record.id) !== update.expectedVersion)) {
      throw new RepositoryConflictError();
    }
    const saved = updates.map(update => ({ ...update.record, version: update.expectedVersion + 1 }));
    for (const match of saved) this.writeGame(match, match.version);
    this.repository.writeCount += 1;
    return saved;
  }

  async updateMatchPlayers(matchId: string, matchPlayers: readonly MatchPlayerRecord[]) {
    this.state.matchPlayers = this.state.matchPlayers.filter((mp) => mp.matchId !== matchId);
    this.state.matchPlayers.push(...structuredClone(matchPlayers));
    this.repository.writeCount += 1;
  }

  async deleteMatch(matchId: string) {
    this.state.matches = this.state.matches.filter((m) => m.id !== matchId);
    this.state.sessionGames = this.state.sessionGames.filter((g) => g.id !== matchId);
    this.state.matchPlayers = this.state.matchPlayers.filter((mp) => mp.matchId !== matchId);
    this.state.ratingSnapshots.delete(matchId);
    this.repository.writeCount += 1;
  }

  async updateRound(round: RoundRecord, expectedVersion: number): Promise<RoundRecord> {
    const index = this.state.rounds.findIndex((item) => item.id === round.id && item.version === expectedVersion);
    if (index === -1) throw new RepositoryConflictError();
    const saved = { ...round, version: expectedVersion + 1 };
    this.state.rounds[index] = structuredClone(saved);
    this.repository.writeCount += 1;
    return saved;
  }

  async deleteRound(roundId: string) {
    const matchIds = new Set(
      this.state.matches.filter((match) => match.roundId === roundId).map((match) => match.id),
    );
    this.state.rounds = this.state.rounds.filter((round) => round.id !== roundId);
    this.state.matches = this.state.matches.filter((match) => match.roundId !== roundId);
    this.state.matchPlayers = this.state.matchPlayers.filter(
      (item) => !matchIds.has(item.matchId),
    );
    this.state.roundSits = this.state.roundSits.filter((sit) => sit.roundId !== roundId);
    for (const matchId of matchIds) this.state.ratingSnapshots.delete(matchId);
    this.repository.writeCount += 1;
  }
}
