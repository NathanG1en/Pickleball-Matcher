import { PostgresArea } from "@/lib/db/postgres-area";
import type { RatingRepository } from "@/lib/domain/repositories";
import type { PlayerRecord, PlayerSynergyRecord, PairMatchSynergyResult, RatingSnapshot, ReplayMatch } from "@/lib/domain/types";
import { updateSynergyState } from "@/lib/synergy/calculator";
import { type PlayerSynergyRow, type MatchRow, mapPlayerSynergy } from "@/lib/db/postgres-rows";

/** Ratings and chemistry in Postgres (#224). */
export class PostgresRatingRepository extends PostgresArea implements RatingRepository {
  async listPairSynergies(accountIds: readonly string[]): Promise<readonly PlayerSynergyRecord[]> {
    if (accountIds.length < 2) return [];
    const rows = await this.query<PlayerSynergyRow[]>`
      select account_id_1, account_id_2, matches_played, wins, synergy_score, weight_sum, contribution_sum, weight_sq_sum, updated_at
      from player_synergy
      where account_id_1 = any(${[...accountIds]}::text[])
        and account_id_2 = any(${[...accountIds]}::text[])
    `;
    return rows.map(mapPlayerSynergy);
  }

  async getPairSynergy(accountIdA: string, accountIdB: string): Promise<PlayerSynergyRecord | null> {
    if (accountIdA === accountIdB) return null;
    const [first, second] = accountIdA < accountIdB ? [accountIdA, accountIdB] : [accountIdB, accountIdA];
    const rows = await this.query<PlayerSynergyRow[]>`
      select account_id_1, account_id_2, matches_played, wins, synergy_score, weight_sum, contribution_sum, weight_sq_sum, updated_at
      from player_synergy
      where account_id_1 = ${first} and account_id_2 = ${second}
    `;
    return rows[0] ? mapPlayerSynergy(rows[0]) : null;
  }

  async getBestPartner(accountId: string): Promise<{ partnerAccountId: string; username: string; synergyScore: number; matchesPlayed: number } | null> {
    const rows = await this.query<{ partner_account_id: string; username: string; synergy_score: number; matches_played: number }[]>`
      select
        case when s.account_id_1 = ${accountId} then s.account_id_2 else s.account_id_1 end as partner_account_id,
        p.username,
        s.synergy_score,
        s.matches_played
      from player_synergy s
      join player_accounts p on p.id = (case when s.account_id_1 = ${accountId} then s.account_id_2 else s.account_id_1 end)
      where (s.account_id_1 = ${accountId} or s.account_id_2 = ${accountId})
        and s.matches_played >= 1
      order by s.synergy_score desc, s.matches_played desc
      limit 1
    `;
    if (!rows[0]) return null;
    return {
      partnerAccountId: rows[0].partner_account_id,
      username: rows[0].username,
      synergyScore: rows[0].synergy_score,
      matchesPlayed: rows[0].matches_played,
    };
  }

  async lockSynergyState(): Promise<void> {
    if (!this.inTransaction) throw new Error("Chemistry replay requires a transaction.");
    await this.query`select pg_advisory_xact_lock(hashtextextended('pickleball:synergy-state', 0))`;
  }

  async replaceSynergyState(records: readonly PlayerSynergyRecord[]): Promise<void> {
    if (!this.inTransaction) throw new Error("Chemistry replacement requires a transaction.");
    // The upsert below would quietly accept a pair listed twice with the same
    // values, so reject duplicates up front, before anything is written.
    const pairKeys = new Set(records.map(r => `${r.accountId1}\u0000${r.accountId2}`));
    if (pairKeys.size !== records.length) {
      throw new Error("Chemistry replacement lists the same pair more than once.");
    }
    // Leave the table equal to `records`, but write only what differs (#223): a
    // score save usually changes a few pairs, so deleting and re-inserting every
    // row rewrote the whole table each time. Pairs missing from `records` are
    // deleted, new pairs inserted, and existing pairs updated only when a value
    // changed. The delete and the upsert touch disjoint keys, so one statement is
    // safe. Empty input still clears the table; the caller holds the lock.
    await this.query`
      with incoming as (
        select * from unnest(
          ${records.map(r => r.accountId1)}::text[], ${records.map(r => r.accountId2)}::text[],
          ${records.map(r => r.matchesPlayed)}::int[], ${records.map(r => r.wins)}::int[],
          ${records.map(r => r.synergyScore)}::float8[], ${records.map(r => r.weightSum ?? 0)}::float8[],
          ${records.map(r => r.contributionSum ?? 0)}::float8[], ${records.map(r => r.weightSqSum ?? 0)}::float8[],
          ${records.map(r => r.updatedAt.toISOString())}::timestamptz[])
        as t(account_id_1, account_id_2, matches_played, wins, synergy_score,
          weight_sum, contribution_sum, weight_sq_sum, updated_at)
      ),
      removed as (
        delete from player_synergy s
        where not exists (
          select 1 from incoming i where i.account_id_1 = s.account_id_1 and i.account_id_2 = s.account_id_2
        )
        returning 1
      )
      insert into player_synergy (account_id_1, account_id_2, matches_played, wins, synergy_score,
        weight_sum, contribution_sum, weight_sq_sum, updated_at)
      select * from incoming
      where (select count(*) from removed) >= 0
      on conflict (account_id_1, account_id_2) do update set
        matches_played = excluded.matches_played, wins = excluded.wins,
        synergy_score = excluded.synergy_score, weight_sum = excluded.weight_sum,
        contribution_sum = excluded.contribution_sum, weight_sq_sum = excluded.weight_sq_sum,
        updated_at = excluded.updated_at
      where (player_synergy.matches_played, player_synergy.wins, player_synergy.synergy_score,
          player_synergy.weight_sum, player_synergy.contribution_sum, player_synergy.weight_sq_sum,
          player_synergy.updated_at)
        is distinct from (excluded.matches_played, excluded.wins, excluded.synergy_score,
          excluded.weight_sum, excluded.contribution_sum, excluded.weight_sq_sum, excluded.updated_at)
    `;
  }

  async recordMatchesSynergy(pairResults: readonly PairMatchSynergyResult[]): Promise<void> {
    if (pairResults.length === 0) return;
    if (!this.inTransaction) {
      await this.transaction(repository => repository.recordMatchesSynergy(pairResults));
      return;
    }
    await this.lockSynergyState();
    for (const pair of pairResults) {
      if (pair.accountIdA === pair.accountIdB) continue;
      const [first, second] = pair.accountIdA < pair.accountIdB
        ? [pair.accountIdA, pair.accountIdB]
        : [pair.accountIdB, pair.accountIdA];

      const existing = await this.getPairSynergy(first, second);
      const updated = updateSynergyState(
        existing
          ? {
              matchesPlayed: existing.matchesPlayed,
              wins: existing.wins,
              weightSum: existing.weightSum,
              contributionSum: existing.contributionSum,
              weightSqSum: existing.weightSqSum,
            }
          : null,
        {
          won: pair.won,
          expectedWinProbability: pair.expectedWinProbability,
          ownScore: pair.ownScore,
          opponentScore: pair.opponentScore,
        }
      );

      await this.query`
        insert into player_synergy (
          account_id_1, account_id_2, matches_played, wins, synergy_score,
          weight_sum, contribution_sum, weight_sq_sum, updated_at
        )
        values (
          ${first},
          ${second},
          ${updated.matchesPlayed},
          ${updated.wins},
          ${updated.synergyScore},
          ${updated.weightSum},
          ${updated.contributionSum},
          ${updated.weightSqSum},
          now()
        )
        on conflict (account_id_1, account_id_2) do update set
          matches_played = excluded.matches_played,
          wins = excluded.wins,
          synergy_score = excluded.synergy_score,
          weight_sum = excluded.weight_sum,
          contribution_sum = excluded.contribution_sum,
          weight_sq_sum = excluded.weight_sq_sum,
          updated_at = now()
      `;
    }
  }

  async listReplayMatches(groupId?: string): Promise<readonly ReplayMatch[]> {
    type ReplayRow = Pick<MatchRow, "id" | "status" | "team1_score" | "team2_score" | "completed_at"> & {
      group_id: string; team1: string[]; team2: string[]; synergy_eligible: boolean;
    };
    // Return one row per doubles match instead of repeating its metadata for
    // every participant. Explicit aggregate ordering preserves replay inputs.
    const rows = await this.query<ReplayRow[]>`
      select m.id, m.status, m.team1_score, m.team2_score, m.completed_at,
             s.group_id, (r.status = 'completed' or s.type = 'open_play') as synergy_eligible,
             array_agg(mp.player_id order by mp.player_id) filter (where mp.team = 1) as team1,
             array_agg(mp.player_id order by mp.player_id) filter (where mp.team = 2) as team2
      from matches m
      join rounds r on r.id = m.round_id
      join sessions s on s.id = r.session_id
      join match_players mp on mp.match_id = m.id
      where ${groupId ? this.query`s.group_id = ${groupId}` : this.query`1=1`}
        and m.status in ('completed', 'cancelled')
        and m.rated = true
        and m.completed_at is not null
      group by m.id, s.group_id, r.status, s.type
      having count(*) filter (where mp.team = 1) = 2
         and count(*) filter (where mp.team = 2) = 2
      order by m.completed_at, m.id
    `;
    return rows.flatMap((row): ReplayMatch[] => {
      if (!row.completed_at) return [];
      return [{
        id: row.id, groupId: row.group_id, synergyEligible: row.synergy_eligible,
        status: row.status === "cancelled" ? "cancelled" : "completed",
        completedAt: row.completed_at,
        team1: [row.team1[0], row.team1[1]], team2: [row.team2[0], row.team2[1]],
        team1Score: row.team1_score ?? 0, team2Score: row.team2_score ?? 0,
      }];
    });
  }

  async replaceRatingState(
    groupId: string,
    players: readonly (Pick<PlayerRecord, "id" | "rating" | "ratedGamesPlayed"> & {
      accountId?: string | null;
      guestAccountId?: string | null;
    })[],
    snapshots: ReadonlyMap<string, readonly RatingSnapshot[]>,
  ) {
    let ratingWrites = this.query``;
    if (players.length > 0) {
      // Preserve the existing last-input-wins rule for account aliases. Roster
      // propagation must also run when the account itself is already current.
      const accountMap = new Map<string, { rating: number; ratedGamesPlayed: number }>();
      const guestAccountMap = new Map<string, { rating: number; ratedGamesPlayed: number }>();
      for (const player of players) {
        if (player.accountId) accountMap.set(player.accountId, player);
        if (player.guestAccountId) guestAccountMap.set(player.guestAccountId, player);
      }
      const accountIds = [...accountMap.keys()];
      const guestAccountIds = [...guestAccountMap.keys()];
      ratingWrites = this.query`
        desired_players as (
          select * from unnest(
            ${players.map(player => player.id)}::text[],
            ${players.map(player => player.rating)}::float8[],
            ${players.map(player => player.ratedGamesPlayed)}::int[]
          ) as v(id, rating, games)
        ), desired_accounts as (
          select * from unnest(
            ${accountIds}::text[],
            ${accountIds.map(id => accountMap.get(id)!.rating)}::float8[],
            ${accountIds.map(id => accountMap.get(id)!.ratedGamesPlayed)}::int[]
          ) as v(account_id, rating, games)
        ), desired_guest_accounts as (
          select * from unnest(
            ${guestAccountIds}::text[],
            ${guestAccountIds.map(id => guestAccountMap.get(id)!.rating)}::float8[],
            ${guestAccountIds.map(id => guestAccountMap.get(id)!.ratedGamesPlayed)}::int[]
          ) as v(guest_account_id, rating, games)
        ), updated_accounts as (
          update player_accounts as a
          set rating = v.rating, rated_games_played = v.games
          from desired_accounts v
          where a.id = v.account_id
            and (a.rating, a.rated_games_played) is distinct from (v.rating, v.games)
          returning a.id
        ), updated_guest_accounts as (
          update guest_accounts as ga
          set rating = v.rating, rated_games_played = v.games
          from desired_guest_accounts v
          where ga.id = v.guest_account_id
            and (ga.rating, ga.rated_games_played) is distinct from (v.rating, v.games)
          returning ga.id
        ), desired_rosters as (
          select p.id,
                 coalesce(a.rating, ga.rating, d.rating) as rating,
                 coalesce(a.games, ga.games, d.games) as games
          from players p
          left join desired_players d on d.id = p.id
          left join desired_accounts a on a.account_id = p.account_id
          left join desired_guest_accounts ga on ga.guest_account_id = p.guest_account_id
          where d.id is not null or a.account_id is not null or ga.guest_account_id is not null
        ), updated_rosters as (
          update players as p
          set rating = v.rating, rated_games_played = v.games
          from desired_rosters v
          where p.id = v.id
            and (p.rating, p.rated_games_played) is distinct from (v.rating, v.games)
          returning p.id
        ),
      `;
    }

    const snapshotMatchIds: string[] = [];
    const snapshotPlayerIds: string[] = [];
    const snapshotRatingBefores: (number | null)[] = [];
    const snapshotRatingAfters: (number | null)[] = [];
    for (const [matchId, entries] of snapshots) {
      for (const entry of entries) {
        snapshotMatchIds.push(matchId);
        snapshotPlayerIds.push(entry.playerId);
        snapshotRatingBefores.push(entry.ratingBefore);
        snapshotRatingAfters.push(entry.ratingAfter);
      }
    }

    // One command reconciles ratings and snapshots from the same replay values.
    // They modify separate tables and do not read each other's writes. An empty
    // player list still requires only snapshot-table write permissions.
    // Scoped rows absent from replay become null; supplied snapshots apply globally.
    await this.query`
      with ${ratingWrites} desired_snapshots as (
        select * from unnest(
          ${snapshotMatchIds}::text[],
          ${snapshotPlayerIds}::text[],
          ${snapshotRatingBefores}::float8[],
          ${snapshotRatingAfters}::float8[]
        ) as v(match_id, player_id, rating_before, rating_after)
      ), targets as (
        select mp.match_id, mp.player_id
        from match_players mp
        join matches m on m.id = mp.match_id
        join rounds r on r.id = m.round_id
        join sessions s on s.id = r.session_id
        where ${groupId ? this.query`s.group_id = ${groupId}` : this.query`1=1`}
        union
        select match_id, player_id from desired_snapshots
      )
      update match_players as mp
      set rating_before = v.rating_before, rating_after = v.rating_after
      from targets t
      left join desired_snapshots v on v.match_id = t.match_id and v.player_id = t.player_id
      where mp.match_id = t.match_id and mp.player_id = t.player_id
        and (mp.rating_before, mp.rating_after) is distinct from (v.rating_before, v.rating_after)
    `;
  }
}
