import type postgres from "postgres";
import type { DomainRepository } from "@/lib/domain/repositories";
import { batchNow, seedBatchScores } from "./batch-scores";

/** Connection-local shadow tables; all writes disappear when this connection closes. */
export async function createReplayTables(sql: postgres.Sql) {
  const tables = ["groups", "competitors", "player_accounts", "guest_accounts", "players", "group_organizers", "sessions", "session_attendance", "rounds", "matches", "match_players", "round_sits", "player_synergy"];
  for (const table of tables) await sql.unsafe(`create temporary table ${table} (like public.${table} including all)`);
  const namespaces = await sql<{ name: string; isolated: boolean }[]>`
    select name, (select relnamespace = pg_my_temp_schema() from pg_class where oid = to_regclass(name)) as isolated
    from unnest(${tables}::text[]) as names(name)
  `;
  if (namespaces.length !== tables.length || namespaces.some(row => !row.isolated)) throw new Error("Temporary replay table isolation failed; refusing fixture writes");
}

export async function seedReplayHistory(repository: DomainRepository, roundCount = 3, courts = 4) {
  const { matches, round } = await seedBatchScores(repository, courts);
  const first = await repository.listStartedRounds("batch-session");
  for (let index = 0; index < roundCount; index++) {
    const time = new Date(batchNow.getTime() + index * 60_000);
    const roundId = index === 0 ? round.id : `replay-round-${index}`;
    const saved = matches.map((match, court) => {
      const cancelled = index % 7 === 1 && court === 3;
      return { ...match,
        id: index === 0 ? match.id : `replay-match-${index}-${court}`, roundId,
        status: cancelled ? "cancelled" as const : "completed" as const,
        rated: !(index === 0 && court === 2), team1Score: cancelled ? null : index % 2 ? 5 : 11,
        team2Score: cancelled ? null : index % 2 ? 11 : 5, completedAt: time, version: 2,
      };
    });
    const updatedRound = { ...round, id: roundId, roundNumber: index + 1, status: "completed" as const, completedAt: time, version: 2 };
    if (index === 0) {
      await repository.updateMatches(saved.map(match => ({ record: match, expectedVersion: 1 })));
      await repository.updateRound(updatedRound, 1);
    } else {
      await repository.insertStartedRound({ round: updatedRound, matches: saved,
        matchPlayers: first[0].matchPlayers.map(member => ({ ...member, matchId: saved[matches.findIndex(match => match.id === member.matchId)].id })), sits: [] });
    }
  }
  const session = await repository.getSession("batch-session");
  await repository.updateSession({ ...session!, currentRoundNumber: roundCount }, 1);
}

/**
 * Full persisted replay outputs/source matches, sorted deterministically. No data is logged.
 * Ratings live on the competitor (#229). `withCopies` is for the frozen session oracle, which
 * predates competitors: it writes the old rating columns, which its shadow tables restore, so a
 * row without a competitor reports those instead.
 */
export async function persistedReplayState(sql: postgres.Sql, options: { withCopies?: boolean } = {}) {
  const rating = (row: string, column: string) =>
    sql.unsafe(options.withCopies ? `coalesce(c.${column}, ${row}.${column}) as ${column}` : `c.${column}`);
  const players = await sql`select p.id, p.account_id, p.group_id, p.active,
      ${rating("p", "initial_rating")}, ${rating("p", "rating")}, ${rating("p", "rated_games_played")}
    from players p left join competitors c on c.id = p.competitor_id order by p.id`;
  const accounts = await sql`select a.id,
      ${rating("a", "initial_rating")}, ${rating("a", "rating")}, ${rating("a", "rated_games_played")}
    from player_accounts a left join competitors c on c.id = a.competitor_id order by a.id`;
  const matches = await sql`select id, round_id, court_number, status, team1_score, team2_score, completed_at, version, rated from matches order by id`;
  const snapshots = await sql`select match_id, player_id, team, rating_before, rating_after from match_players order by match_id, team, player_id`;
  const chemistry = await sql`select * from player_synergy order by account_id_1, account_id_2`;
  return { players, accounts, matches, snapshots, chemistry };
}
