import { PostgresArea } from "@/lib/db/postgres-area";
import type { RecapQueries } from "@/lib/domain/repositories";
import type { GroupRecapMatch, PlayerRecapMatch, PlayerRecapParticipant, PlayerSessionHistoryRecord, SessionType } from "@/lib/domain/types";

/** Read-only history and recap queries in Postgres (#224). */
export class PostgresRecapQueries extends PostgresArea implements RecapQueries {
  async listPlayerSessionHistory(accountId: string): Promise<readonly PlayerSessionHistoryRecord[]> {
    const rows = await this.query<{
      session_id: string;
      group_id: string;
      group_name: string;
      started_at: Date;
      wins: number;
      losses: number;
      rating: number;
      type?: string | null;
      session_name?: string | null;
    }[]>`
      with memberships as (
        select p.id, p.group_id, coalesce(a.initial_rating, p.initial_rating) as initial_rating
        from players p left join player_accounts a on a.id = p.account_id
        where p.account_id = ${accountId}
      ), results as (
        select mp.player_id, s.id as session_id,
          count(*) filter (where
            (mp.team = 1 and m.team1_score > m.team2_score) or
            (mp.team = 2 and m.team2_score > m.team1_score)
          )::int as wins,
          count(*) filter (where
            (mp.team = 1 and m.team1_score < m.team2_score) or
            (mp.team = 2 and m.team2_score < m.team1_score)
          )::int as losses,
          (array_agg(mp.rating_after order by m.completed_at desc, m.id desc)
            filter (where mp.rating_after is not null and m.rated = true))[1] as rating
        from memberships p
        join match_players mp on mp.player_id = p.id
        join matches m on m.id = mp.match_id and m.status = 'completed'
        join rounds r on r.id = m.round_id
        join sessions s on s.id = r.session_id
        group by mp.player_id, s.id
      ), player_sessions as (
        select sa.player_id, sa.session_id
        from session_attendance sa
        union
        select mp.player_id, r.session_id
        from match_players mp
        join matches m on m.id = mp.match_id
        join rounds r on r.id = m.round_id
      )
      select s.id as session_id, g.id as group_id, g.name as group_name,
        s.started_at, coalesce(res.wins, 0)::int as wins,
        coalesce(res.losses, 0)::int as losses,
        coalesce(res.rating, prior.rating, membership.initial_rating)::float8 as rating,
        s.type as type,
        s.name as session_name
      from memberships membership
      join groups g on g.id = membership.group_id
      join player_sessions ps on ps.player_id = membership.id
      join sessions s on s.id = ps.session_id
      left join results res on res.player_id = membership.id and res.session_id = s.id
      left join lateral (
        select mp.rating_after as rating
        from players history_player
        join match_players mp on mp.player_id = history_player.id
        join matches m on m.id = mp.match_id
        where history_player.account_id = ${accountId}
          and m.status = 'completed' and m.rated = true
          and mp.rating_after is not null and m.completed_at <= s.started_at
        order by m.completed_at desc, m.id desc
        limit 1
      ) prior on res.rating is null
      order by s.started_at desc, g.name
    `;
    return rows.map((row) => ({
      sessionId: row.session_id,
      groupId: row.group_id,
      groupName: row.group_name,
      startedAt: row.started_at,
      wins: row.wins,
      losses: row.losses,
      rating: row.rating,
      type: (row.type as SessionType) ?? "regular",
      sessionName: row.session_name ?? null,
    }));
  }

  async listPlayerRecapMatches(accountId: string, year: number): Promise<readonly PlayerRecapMatch[]> {
    const yearStart = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    const yearEnd = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0));
    const matchRows = await this.query<{
      match_id: string;
      session_id: string;
      group_id: string;
      group_name: string;
      completed_at: Date;
      rated: boolean;
      player_team: number;
      team1_score: number;
      team2_score: number;
      rating_before: number | null;
      rating_after: number | null;
    }[]>`
      select
        m.id as match_id,
        s.id as session_id,
        g.id as group_id,
        g.name as group_name,
        coalesce(m.completed_at, s.started_at) as completed_at,
        coalesce(m.rated, true) as rated,
        mp_self.team as player_team,
        m.team1_score,
        m.team2_score,
        mp_self.rating_before::float8 as rating_before,
        mp_self.rating_after::float8 as rating_after
      from players p
      join match_players mp_self on mp_self.player_id = p.id
      join matches m on m.id = mp_self.match_id and m.status = 'completed'
      join rounds r on r.id = m.round_id
      join sessions s on s.id = r.session_id
      join groups g on g.id = s.group_id
      where p.account_id = ${accountId}
        and m.team1_score is not null
        and m.team2_score is not null
        and coalesce(m.completed_at, s.started_at) >= ${yearStart}
        and coalesce(m.completed_at, s.started_at) < ${yearEnd}
      order by coalesce(m.completed_at, s.started_at) asc, m.id asc
    `;
    if (matchRows.length === 0) return [];

    const matchIds = matchRows.map((row) => row.match_id);
    const participantRows = await this.query<{
      match_id: string;
      player_id: string;
      account_id: string | null;
      name: string;
      username: string | null;
      avatar_color: string | null;
      avatar_icon: string | null;
      team: number;
      rating_before: number | null;
      rating_after: number | null;
    }[]>`
      select
        mp.match_id,
        mp.player_id,
        p.account_id,
        coalesce(pa.name, p.name) as name,
        pa.username,
        pa.avatar_color,
        pa.avatar_icon,
        mp.team,
        mp.rating_before::float8 as rating_before,
        mp.rating_after::float8 as rating_after
      from match_players mp
      join players p on p.id = mp.player_id
      left join player_accounts pa on pa.id = p.account_id
      where mp.match_id = any(${matchIds})
      order by mp.team asc, mp.player_id asc
    `;

    const participantsByMatch = new Map<string, PlayerRecapParticipant[]>();
    for (const row of participantRows) {
      const list = participantsByMatch.get(row.match_id) ?? [];
      list.push({
        playerId: row.player_id,
        accountId: row.account_id,
        name: row.name,
        username: row.username,
        avatarColor: row.avatar_color,
        avatarIcon: row.avatar_icon,
        team: row.team === 1 ? 1 : 2,
        ratingBefore: row.rating_before,
        ratingAfter: row.rating_after,
      });
      participantsByMatch.set(row.match_id, list);
    }

    return matchRows.map((row) => ({
      matchId: row.match_id,
      sessionId: row.session_id,
      groupId: row.group_id,
      groupName: row.group_name,
      completedAt: row.completed_at,
      rated: row.rated,
      playerTeam: row.player_team === 1 ? 1 : 2,
      team1Score: row.team1_score,
      team2Score: row.team2_score,
      ratingBefore: row.rating_before,
      ratingAfter: row.rating_after,
      participants: participantsByMatch.get(row.match_id) ?? [],
    }));
  }

  async listGroupRecapMatches(groupId: string, year: number): Promise<readonly GroupRecapMatch[]> {
    const yearStart = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    const yearEnd = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0));
    const matchRows = await this.query<{
      match_id: string;
      completed_at: Date;
      rated: boolean;
      team1_score: number;
      team2_score: number;
    }[]>`
      select
        m.id as match_id,
        coalesce(m.completed_at, s.started_at) as completed_at,
        coalesce(m.rated, true) as rated,
        m.team1_score,
        m.team2_score
      from matches m
      join rounds r on r.id = m.round_id
      join sessions s on s.id = r.session_id
      where s.group_id = ${groupId}
        and m.status = 'completed'
        and m.team1_score is not null
        and m.team2_score is not null
        and coalesce(m.completed_at, s.started_at) >= ${yearStart}
        and coalesce(m.completed_at, s.started_at) < ${yearEnd}
      order by coalesce(m.completed_at, s.started_at) asc, m.id asc
    `;
    if (matchRows.length === 0) return [];

    const matchIds = matchRows.map((row) => row.match_id);
    const participantRows = await this.query<{
      match_id: string;
      player_id: string;
      account_id: string | null;
      name: string;
      username: string | null;
      avatar_color: string | null;
      avatar_icon: string | null;
      team: number;
      rating_before: number | null;
      rating_after: number | null;
    }[]>`
      select
        mp.match_id,
        mp.player_id,
        p.account_id,
        coalesce(pa.name, p.name) as name,
        pa.username,
        pa.avatar_color,
        pa.avatar_icon,
        mp.team,
        mp.rating_before::float8 as rating_before,
        mp.rating_after::float8 as rating_after
      from match_players mp
      join players p on p.id = mp.player_id
      left join player_accounts pa on pa.id = p.account_id
      where mp.match_id = any(${matchIds})
      order by mp.team asc, mp.player_id asc
    `;

    const participantsByMatch = new Map<string, PlayerRecapParticipant[]>();
    for (const row of participantRows) {
      const list = participantsByMatch.get(row.match_id) ?? [];
      list.push({
        playerId: row.player_id,
        accountId: row.account_id,
        name: row.name,
        username: row.username,
        avatarColor: row.avatar_color,
        avatarIcon: row.avatar_icon,
        team: row.team === 1 ? 1 : 2,
        ratingBefore: row.rating_before,
        ratingAfter: row.rating_after,
      });
      participantsByMatch.set(row.match_id, list);
    }

    return matchRows.map((row) => ({
      matchId: row.match_id,
      groupId,
      completedAt: row.completed_at,
      rated: row.rated,
      team1Score: row.team1_score,
      team2Score: row.team2_score,
      participants: participantsByMatch.get(row.match_id) ?? [],
    }));
  }
}
