import { PostgresArea } from "@/lib/db/postgres-area";
import type { PlayRepository, VersionedUpdate } from "@/lib/domain/repositories";
import type postgres from "postgres";
import type { AttendanceRecord, PartnerRequestRecord, MatchPlayerRecord, LiveStampRound, OpenPlaySyncGame, GameFields, SessionGame, SessionGameRecord, MatchRecord, MatchResultContext, RoundRecord, RoundCompletionContext, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";
import { type PartnerRequestRow, mapPartnerRequest, type SessionRow, type AttendanceRow, type RoundRow, type MatchRow, type MatchPlayerRow, type SitRow, mapSession, mapAttendance, mapRound, mapMatch, mapMatchPlayer, mapSit } from "@/lib/db/postgres-rows";
import { RepositoryConflictError } from "@/lib/db/repository-conflict-error";

/** Sessions, attendance, rounds, games and partner requests in Postgres (#224). */
export class PostgresPlayRepository extends PostgresArea implements PlayRepository {
  async lockGroupSessionStart(groupId: string): Promise<void> {
    if (!this.inTransaction) throw new Error("Starting a session requires a transaction.");
    await this.query`select pg_advisory_xact_lock(hashtextextended('pickleball:session-start:' || ${groupId}, 0))`;
  }

  async listSessions(groupId: string): Promise<readonly SessionRecord[]> {
    const rows = await this.query<SessionRow[]>`
      select id, group_id, court_count, court_player_counts, stay_together_pairs, status, current_round_number,
             started_at, ended_at, version, type, name, recorded_at
      from sessions where group_id = ${groupId}
      order by started_at desc
    `;
    return rows.map(mapSession);
  }

  async lockPartnerRequests(sessionId: string): Promise<void> {
    if (!this.inTransaction) throw new Error("Partner requests require a transaction.");
    await this.query`select pg_advisory_xact_lock(hashtextextended('pickleball:partner-requests:' || ${sessionId}, 0))`;
  }

  async listPartnerRequests(sessionId: string): Promise<readonly PartnerRequestRecord[]> {
    const rows = await this.query<PartnerRequestRow[]>`select id, session_id, requester_player_id, partner_player_id, status, created_at, resolved_at, version
      from session_partner_requests where session_id = ${sessionId}
      order by (status = 'pending') desc, created_at desc, id desc`;
    return rows.map(mapPartnerRequest);
  }

  async getPartnerRequest(requestId: string): Promise<PartnerRequestRecord | null> {
    const rows = await this.query<PartnerRequestRow[]>`select id, session_id, requester_player_id, partner_player_id, status, created_at, resolved_at, version
      from session_partner_requests where id = ${requestId}`;
    return rows[0] ? mapPartnerRequest(rows[0]) : null;
  }

  async insertPartnerRequest(request: PartnerRequestRecord): Promise<void> {
    await this.query`insert into session_partner_requests (id, session_id, requester_player_id, partner_player_id, status, created_at, resolved_at, version)
      values (${request.id}, ${request.sessionId}, ${request.requesterPlayerId}, ${request.partnerPlayerId}, ${request.status}, ${request.createdAt}, ${request.resolvedAt}, ${request.version})`;
  }

  async updatePartnerRequest(request: PartnerRequestRecord, expectedVersion: number): Promise<PartnerRequestRecord> {
    const version = expectedVersion + 1;
    const rows = await this.query`update session_partner_requests set status = ${request.status}, resolved_at = ${request.resolvedAt}, version = ${version}
      where id = ${request.id} and session_id = ${request.sessionId} and version = ${expectedVersion} returning id`;
    if (!rows.length) throw new RepositoryConflictError("The request changed. Refresh and try again.");
    return { ...request, version };
  }

  async getSession(sessionId: string): Promise<SessionRecord | null> {
    const rows = await this.query<SessionRow[]>`
      select id, group_id, court_count, court_player_counts, stay_together_pairs, status, current_round_number,
             started_at, ended_at, version, type, name, recorded_at
      from sessions where id = ${sessionId}
    `;
    return rows[0] ? mapSession(rows[0]) : null;
  }

  async updateSessionName(sessionId: string, name: string): Promise<void> {
    await this.query`
      update sessions
      set name = ${name}
      where id = ${sessionId}
    `;
  }

  async deleteSession(sessionId: string, groupId: string): Promise<void> {
    await this.query`
      delete from sessions
      where id = ${sessionId} and group_id = ${groupId}
    `;
  }

  async listAttendance(sessionId: string): Promise<readonly AttendanceRecord[]> {
    const rows = await this.query<AttendanceRow[]>`
      select session_id, player_id, joined_round, left_round, joined_at, left_at
      from session_attendance where session_id = ${sessionId} order by player_id
    `;
    return rows.map(mapAttendance);
  }

  async listLiveStampRounds(sessionId: string): Promise<readonly LiveStampRound[]> {
    type StampRow = { round_id: string; round_status: RoundRecord["status"]; match_id: string | null;
      court_number: number | null; match_status: MatchRecord["status"] | null;
      team1_score: number | null; team2_score: number | null };
    // One flat join over only the columns the fingerprint reads (#234); the poll
    // runs every few seconds per viewer, so skip match players, sits and JSON.
    const rows = await this.query<StampRow[]>`
      select r.id as round_id, r.status as round_status, m.id as match_id, m.court_number,
             m.status as match_status, m.team1_score, m.team2_score
      from rounds r left join matches m on m.round_id = r.id
      where r.session_id = ${sessionId}
      order by r.round_number, m.court_number, m.id
    `;
    const rounds: { round: LiveStampRound["round"]; matches: LiveStampRound["matches"][number][] }[] = [];
    for (const row of rows) {
      let current = rounds.at(-1);
      if (current?.round.id !== row.round_id) {
        current = { round: { id: row.round_id, status: row.round_status }, matches: [] };
        rounds.push(current);
      }
      if (row.match_id !== null) {
        current.matches.push({ id: row.match_id, courtNumber: row.court_number!, status: row.match_status!,
          team1Score: row.team1_score, team2Score: row.team2_score });
      }
    }
    return rounds;
  }

  async listOpenPlaySyncGames(sessionId: string): Promise<readonly OpenPlaySyncGame[]> {
    type SyncRow = { match_id: string; court_number: number; match_status: MatchRecord["status"];
      team1_score: number | null; team2_score: number | null; match_completed_at: Date | null;
      player_id: string | null; team: 1 | 2 | null };
    // One flat join over only what the Open Play sync stamp and inactivity check read
    // (#234). Unchanged polls are most of the traffic, so skip ratings and JSON.
    const rows = await this.query<SyncRow[]>`
      select m.id as match_id, m.court_number, m.status as match_status, m.team1_score, m.team2_score,
             m.completed_at as match_completed_at, mp.player_id, mp.team
      from matches m
      left join match_players mp on mp.match_id = m.id
      where m.session_id = ${sessionId}
      order by m.court_number, m.id, mp.player_id
    `;
    const games: { game: OpenPlaySyncGame["game"]; matchPlayers: OpenPlaySyncGame["matchPlayers"][number][] }[] = [];
    for (const row of rows) {
      let current = games.at(-1);
      if (current?.game.id !== row.match_id) {
        current = { game: { id: row.match_id, courtNumber: row.court_number, status: row.match_status,
          team1Score: row.team1_score, team2Score: row.team2_score, completedAt: row.match_completed_at }, matchPlayers: [] };
        games.push(current);
      }
      if (row.player_id !== null) current.matchPlayers.push({ matchId: row.match_id, team: row.team!, playerId: row.player_id });
    }
    return games;
  }

  async listSessionGames(sessionId: string): Promise<readonly SessionGame[]> {
    type GameRow = Omit<MatchRow, "round_id"> & { session_id: string; member_rows: (Omit<MatchPlayerRow, "rating_before" | "rating_after"> & {
      rating_before: number | string | null; rating_after: number | string | null })[] };
    const rows = await this.query<GameRow[]>`
      select m.id, m.session_id, m.court_number, m.status, m.team1_score, m.team2_score,
             m.completed_at, m.version, m.rated,
        coalesce((
          select jsonb_agg(jsonb_build_object(
            'match_id', mp.match_id, 'player_id', mp.player_id, 'team', mp.team,
            'rating_before', mp.rating_before, 'rating_after', mp.rating_after
          ) order by mp.team, mp.player_id)
          from match_players mp where mp.match_id = m.id
        ), '[]'::jsonb) as member_rows
      from matches m
      where m.session_id = ${sessionId}
      order by m.court_number, m.id
    `;
    return rows.map((row) => ({
      game: {
        id: row.id, sessionId: row.session_id, courtNumber: row.court_number, status: row.status,
        team1Score: row.team1_score, team2Score: row.team2_score, completedAt: row.completed_at,
        version: row.version, rated: row.rated,
      },
      matchPlayers: row.member_rows.map((member) => mapMatchPlayer({
        ...member,
        rating_before: member.rating_before === null ? null : Number(member.rating_before),
        rating_after: member.rating_after === null ? null : Number(member.rating_after),
      })),
    }));
  }

  async insertSessionGame(game: SessionGameRecord, matchPlayers: readonly MatchPlayerRecord[]): Promise<void> {
    await this.query`
      insert into matches (
        id, round_id, session_id, court_number, status, team1_score, team2_score, completed_at, version, rated
      ) values (
        ${game.id}, null, ${game.sessionId}, ${game.courtNumber}, ${game.status},
        ${game.team1Score}, ${game.team2Score}, ${game.completedAt}, ${game.version}, ${game.rated ?? true}
      )
    `;
    await this.insertMatchPlayers(matchPlayers);
  }

  async listStartedRounds(sessionId: string): Promise<readonly StartedRoundRecord[]> {
    type JsonMatch = Omit<MatchRow, "completed_at"> & { completed_at: string | null };
    type JsonMember = Omit<MatchPlayerRow, "rating_before" | "rating_after"> & {
      rating_before: number | string | null; rating_after: number | string | null;
    };
    type HistoryRow = RoundRow & { match_rows: JsonMatch[]; member_rows: JsonMember[]; sit_rows: SitRow[] };
    // One command keeps the whole history on the caller's connection/snapshot.
    // Explicit projections and aggregate ordering retain the public row contract.
    const rows = await this.query<HistoryRow[]>`
      select r.id, r.session_id, r.round_number, r.status, r.seed, r.score_breakdown,
             r.created_at, r.started_at, r.completed_at, r.version,
        coalesce((
          select jsonb_agg(to_jsonb(child) order by child.court_number)
          from (
            select m.id, m.round_id, m.court_number, m.status, m.team1_score,
                   m.team2_score, m.completed_at, m.version, m.rated
            from matches m where m.round_id = r.id
          ) child
        ), '[]'::jsonb) as match_rows,
        coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'match_id', mp.match_id,
              'player_id', mp.player_id,
              'team', mp.team,
              'rating_before', mp.rating_before,
              'rating_after', mp.rating_after
            )
            order by mp.match_id, mp.team, mp.player_id
          )
          from match_players mp join matches m on m.id = mp.match_id
          where m.round_id = r.id
        ), '[]'::jsonb) as member_rows,
        coalesce((
          select jsonb_agg(to_jsonb(child) order by child.player_id)
          from (
            select rs.round_id, rs.player_id from round_sits rs where rs.round_id = r.id
          ) child
        ), '[]'::jsonb) as sit_rows
      from rounds r where r.session_id = ${sessionId} order by r.round_number
    `;
    return rows.map(row => ({
      round: mapRound(row),
      matches: row.match_rows.map(match => mapMatch({ ...match,
        completed_at: match.completed_at === null ? null : new Date(match.completed_at),
      })),
      // PostgreSQL JSON represents non-finite float8 values as strings.
      matchPlayers: row.member_rows.map(member => mapMatchPlayer({ ...member,
        rating_before: member.rating_before === null ? null : Number(member.rating_before),
        rating_after: member.rating_after === null ? null : Number(member.rating_after),
      })),
      sits: row.sit_rows.map(mapSit),
    }));
  }

  async getRound(roundId: string): Promise<RoundRecord | null> {
    const rows = await this.query<RoundRow[]>`
      select id, session_id, round_number, status, seed, score_breakdown,
             created_at, started_at, completed_at, version
      from rounds where id = ${roundId}
    `;
    return rows[0] ? mapRound(rows[0]) : null;
  }

  async getRoundCompletionContext(roundId: string): Promise<RoundCompletionContext | null> {
    type CompletionRow = RoundRow & {
      pending_id: string | null; court_number: number; pending_status: MatchRow["status"];
      team1_score: number | null; team2_score: number | null; pending_completed_at: Date | null;
      pending_version: number; rated: boolean; player_count: number;
    };
    // Keep the round even when it has no pending matches. Use this.query so a
    // completion transaction reads its own writes on its pinned connection.
    const rows = await this.query<CompletionRow[]>`
      select r.id, r.session_id, r.round_number, r.status, r.seed, r.score_breakdown,
             r.created_at, r.started_at, r.completed_at, r.version,
             m.id as pending_id, m.court_number, m.status as pending_status,
             m.team1_score, m.team2_score, m.completed_at as pending_completed_at,
             m.version as pending_version, m.rated,
             (select count(*)::int from match_players mp where mp.match_id = m.id) as player_count
      from rounds r
      left join matches m on m.round_id = r.id and m.status = 'pending'
      where r.id = ${roundId}
      order by m.court_number
    `;
    if (!rows[0]) return null;
    return { round: mapRound(rows[0]), pendingMatches: rows.flatMap(row => row.pending_id === null ? [] : [{
      match: mapMatch({ id: row.pending_id, round_id: row.id, court_number: row.court_number,
        status: row.pending_status, team1_score: row.team1_score, team2_score: row.team2_score,
        completed_at: row.pending_completed_at, version: row.pending_version, rated: row.rated }),
      playerCount: row.player_count,
    }]) };
  }

  async getMatch(matchId: string): Promise<MatchRecord | null> {
    const rows = await this.query<MatchRow[]>`
      select id, round_id, court_number, status, team1_score, team2_score,
             completed_at, version, rated
      from matches where id = ${matchId}
    `;
    return rows[0] ? mapMatch(rows[0]) : null;
  }

  async getMatchResultContexts(matchIds: readonly string[]): Promise<readonly MatchResultContext[]> {
    if (matchIds.length === 0) return [];
    const rows = await this.query<(MatchRow & {
      group_id: string; session_id: string;
      round_status: MatchResultContext["roundStatus"];
      session_status: MatchResultContext["sessionStatus"];
    })[]>`
      select m.id, m.round_id, m.court_number, m.status, m.team1_score, m.team2_score,
             m.completed_at, m.version, m.rated, s.group_id, s.id as session_id,
             r.status as round_status, s.status as session_status
      from matches m
      join sessions s on s.id = m.session_id
      join rounds r on r.id = m.round_id
      where m.id = any(${[...matchIds]}::text[])
    `;
    return rows.map(row => ({ match: mapMatch(row), groupId: row.group_id,
      sessionId: row.session_id, roundStatus: row.round_status, sessionStatus: row.session_status }));
  }

  async insertSession(session: SessionRecord, attendance: readonly AttendanceRecord[]) {
    await this.query`
      insert into sessions (
        id, group_id, court_count, court_player_counts, stay_together_pairs, status, current_round_number,
        started_at, ended_at, version, type, name, recorded_at
      ) values (
        ${session.id}, ${session.groupId}, ${session.courtCount}, ${session.courtPlayerCounts ?? []}, ${this.query.json((session.stayTogetherPairs ?? []).map(pair => [...pair]))}, ${session.status},
        ${session.currentRoundNumber}, ${session.startedAt}, ${session.endedAt}, ${session.version},
        ${session.type ?? "regular"}, ${session.name ?? null}, ${session.recordedAt ?? null}
      )
    `;
    if (attendance.length > 0) {
      const rows = attendance.map((a) => ({
        session_id: a.sessionId,
        player_id: a.playerId,
        joined_round: a.joinedRound,
        left_round: a.leftRound,
        joined_at: a.joinedAt ?? null,
        left_at: a.leftAt ?? null,
      }));
      await this.query`
        insert into session_attendance ${this.query(rows, "session_id", "player_id", "joined_round", "left_round", "joined_at", "left_at")}
        on conflict (session_id, player_id) do update set
          joined_round = excluded.joined_round,
          left_round = excluded.left_round,
          joined_at = coalesce(excluded.joined_at, session_attendance.joined_at),
          left_at = excluded.left_at
      `;
    }
  }

  async updateSession(session: SessionRecord, expectedVersion: number): Promise<SessionRecord> {
    const version = expectedVersion + 1;
    const rows = await this.query<{ id: string }[]>`
      update sessions set
        court_count = ${session.courtCount}, court_player_counts = ${session.courtPlayerCounts ?? []}, stay_together_pairs = ${this.query.json((session.stayTogetherPairs ?? []).map(pair => [...pair]))}, status = ${session.status},
        current_round_number = ${session.currentRoundNumber}, started_at = ${session.startedAt}, ended_at = ${session.endedAt},
        version = ${version}, name = ${session.name ?? null}, recorded_at = coalesce(${session.recordedAt ?? null}, recorded_at)
      where id = ${session.id} and version = ${expectedVersion}
      returning id
    `;
    if (rows.length === 0) throw new RepositoryConflictError();
    return { ...session, version };
  }

  async saveAttendance(attendance: AttendanceRecord) {
    const joinedAt = attendance.joinedAt ?? null;
    const leftAt = attendance.leftRound === null ? null : (attendance.leftAt ?? null);
    await this.query`
      insert into session_attendance (session_id, player_id, joined_round, left_round, joined_at, left_at)
      values (
        ${attendance.sessionId}, ${attendance.playerId},
        ${attendance.joinedRound}, ${attendance.leftRound},
        ${joinedAt}, ${leftAt}
      )
      on conflict (session_id, player_id) do update set
        joined_round = excluded.joined_round,
        left_round = excluded.left_round,
        joined_at = coalesce(excluded.joined_at, session_attendance.joined_at),
        left_at = excluded.left_at
    `;
  }

  async addRoundSit(roundId: string, playerId: string) {
    await this.query`
      insert into round_sits (round_id, player_id)
      values (${roundId}, ${playerId})
      on conflict (round_id, player_id) do nothing
    `;
  }

  async removeRoundSit(roundId: string, playerId: string) {
    await this.query`
      delete from round_sits
      where round_id = ${roundId} and player_id = ${playerId}
    `;
  }

  async insertStartedRound(record: StartedRoundRecord) {
    const existing = await this.query<{ id: string }[]>`
      select id from rounds where id = ${record.round.id}
    `;
    if (existing.length > 0) return;

    const { round, matches, matchPlayers, sits } = record;
    // RETURNING dependencies preserve parent-before-child writes in a single
    // command; the caller's transaction and session version check stay intact.
    await this.query`
      with inserted_round as (
        insert into rounds (
          id, session_id, round_number, status, seed, score_breakdown,
          created_at, started_at, completed_at, version
        ) values (
          ${round.id}, ${round.sessionId}, ${round.roundNumber}, ${round.status},
          ${round.seed}, ${this.query.json(round.scoreBreakdown as unknown as postgres.JSONValue)},
          ${round.createdAt}, ${round.startedAt}, ${round.completedAt}, ${round.version}
        ) returning id
      ), inserted_matches as (
        insert into matches (
          id, round_id, session_id, court_number, status, team1_score, team2_score, completed_at, version, rated
        )
        select v.* from unnest(
          ${matches.map(match => match.id)}::text[],
          ${matches.map(match => match.roundId)}::text[],
          ${matches.map(() => round.sessionId)}::text[],
          ${matches.map(match => match.courtNumber)}::int[],
          ${matches.map(match => match.status)}::text[],
          ${matches.map(match => match.team1Score)}::int[],
          ${matches.map(match => match.team2Score)}::int[],
          ${matches.map(match => match.completedAt?.toISOString() ?? null)}::timestamptz[],
          ${matches.map(match => match.version)}::int[],
          ${this.query.array(matches.map(match => match.rated ?? true), 16)}::boolean[]
        ) as v(id, round_id, session_id, court_number, status, team1_score, team2_score, completed_at, version, rated)
        where exists (select 1 from inserted_round)
        returning id
      ), inserted_members as (
        insert into match_players (match_id, player_id, team, rating_before, rating_after)
        select v.* from unnest(
          ${matchPlayers.map(member => member.matchId)}::text[],
          ${matchPlayers.map(member => member.playerId)}::text[],
          ${matchPlayers.map(member => member.team)}::smallint[],
          ${matchPlayers.map(member => member.ratingBefore)}::float8[],
          ${matchPlayers.map(member => member.ratingAfter)}::float8[]
        ) as v(match_id, player_id, team, rating_before, rating_after)
        where exists (select 1 from inserted_round)
          and (select count(*) from inserted_matches) >= 0
        returning match_id
      )
      insert into round_sits (round_id, player_id)
      select v.* from unnest(
        ${sits.map(sit => sit.roundId)}::text[],
        ${sits.map(sit => sit.playerId)}::text[]
      ) as v(round_id, player_id)
      where exists (select 1 from inserted_round)
        and (select count(*) from inserted_members) >= 0
    `;
  }

  async insertMatch(match: MatchRecord, matchPlayers: readonly MatchPlayerRecord[]): Promise<void> {
    await this.query`
      insert into matches (
        id, round_id, session_id, court_number, status, team1_score, team2_score, completed_at, version, rated
      ) values (
        ${match.id}, ${match.roundId}, (select session_id from rounds where id = ${match.roundId}), ${match.courtNumber},
        ${match.status}, ${match.team1Score}, ${match.team2Score}, ${match.completedAt}, ${match.version}, ${match.rated ?? true}
      )
    `;
    await this.insertMatchPlayers(matchPlayers);
  }

  private async insertMatchPlayers(matchPlayers: readonly MatchPlayerRecord[]): Promise<void> {
    if (matchPlayers.length === 0) return;
    const mpRows = matchPlayers.map((mp) => ({
      match_id: mp.matchId,
      player_id: mp.playerId,
      team: mp.team,
      rating_before: mp.ratingBefore,
      rating_after: mp.ratingAfter,
    }));
    await this.query`
      insert into match_players ${this.query(
        mpRows,
        "match_id",
        "player_id",
        "team",
        "rating_before",
        "rating_after",
      )}
    `;
  }

  async updateMatch<M extends GameFields>(match: M, expectedVersion: number): Promise<M> {
    const version = expectedVersion + 1;
    const rows = await this.query<{ id: string }[]>`
      update matches set
        status = ${match.status}, team1_score = ${match.team1Score},
        team2_score = ${match.team2Score}, completed_at = ${match.completedAt},
        rated = ${match.rated ?? true},
        version = ${version}
      where id = ${match.id} and version = ${expectedVersion}
      returning id
    `;
    if (rows.length === 0) throw new RepositoryConflictError();
    return { ...match, version };
  }

  async updateMatches<M extends GameFields>(updates: readonly VersionedUpdate<M>[]): Promise<readonly M[]> {
    if (updates.length === 0) return [];
    if (new Set(updates.map(update => update.record.id)).size !== updates.length) throw new RepositoryConflictError();
    // A partial version conflict must roll back the rows that did match too.
    // Transactional callers must let the conflict escape their callback.
    if (!this.inTransaction) {
      return this.transaction(repository => repository.updateMatches(updates));
    }
    const matches = updates.map(update => ({ ...update.record, version: update.expectedVersion + 1 }));
    const rows = await this.query<{ id: string }[]>`
      update matches as m
      set status = v.status, team1_score = v.team1_score, team2_score = v.team2_score,
          completed_at = v.completed_at, version = v.version, rated = v.rated
      from unnest(
        ${matches.map(match => match.id)}::text[],
        ${matches.map(match => match.status)}::text[],
        ${matches.map(match => match.team1Score)}::int[],
        ${matches.map(match => match.team2Score)}::int[],
        ${matches.map(match => match.completedAt?.toISOString() ?? null)}::timestamptz[],
        ${matches.map(match => match.version)}::int[],
        ${this.query.array(matches.map(match => match.rated ?? true), 16)}::boolean[],
        ${updates.map(update => update.expectedVersion)}::int[]
      ) as v(id, status, team1_score, team2_score, completed_at, version, rated, expected_version)
      where m.id = v.id and m.version = v.expected_version
      returning m.id
    `;
    if (rows.length !== matches.length) throw new RepositoryConflictError();
    return matches;
  }

  async updateMatchPlayers(matchId: string, matchPlayers: readonly MatchPlayerRecord[]): Promise<void> {
    await this.query`delete from match_players where match_id = ${matchId}`;
    if (matchPlayers.length > 0) {
      const mpRows = matchPlayers.map((mp) => ({
        match_id: mp.matchId,
        player_id: mp.playerId,
        team: mp.team,
        rating_before: mp.ratingBefore,
        rating_after: mp.ratingAfter,
      }));
      await this.query`
        insert into match_players ${this.query(
          mpRows,
          "match_id",
          "player_id",
          "team",
          "rating_before",
          "rating_after",
        )}
      `;
    }
  }

  async deleteMatch(matchId: string) {
    await this.query`delete from match_players where match_id = ${matchId}`;
    await this.query`delete from matches where id = ${matchId}`;
  }

  async updateRound(round: RoundRecord, expectedVersion: number): Promise<RoundRecord> {
    const version = expectedVersion + 1;
    const rows = await this.query<{ id: string }[]>`
      update rounds set
        status = ${round.status}, created_at = ${round.createdAt}, started_at = ${round.startedAt}, completed_at = ${round.completedAt}, version = ${version}
      where id = ${round.id} and version = ${expectedVersion}
      returning id
    `;
    if (rows.length === 0) throw new RepositoryConflictError();
    return { ...round, version };
  }

  async deleteRound(roundId: string) {
    await this.query`delete from rounds where id = ${roundId}`;
  }
}
