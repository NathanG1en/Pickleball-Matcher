import type postgres from "postgres";

/**
 * Rows inserted with raw SQL need their competitor first (#229): accounts, guest profiles and
 * roster rows all require `competitor_id`. Inserts one competitor per id, all with the same values.
 */
export async function insertCompetitors(
  sql: postgres.Sql | postgres.TransactionSql,
  ids: readonly string[],
  values: { initialRating?: number; rating?: number; ratedGamesPlayed?: number } = {},
): Promise<void> {
  const initialRating = values.initialRating ?? 1000;
  const rating = values.rating ?? initialRating;
  const games = values.ratedGamesPlayed ?? 0;
  await (sql as postgres.Sql)`
    insert into competitors (id, initial_rating, rating, rated_games_played)
    select id, ${initialRating}, ${rating}, ${games} from unnest(${ids as string[]}::text[]) as id
  `;
}

/** Inserts roster rows with no owner, each with its own competitor (`cmp_p_<id>`). */
export async function insertRosterRows(
  sql: postgres.Sql | postgres.TransactionSql,
  groupId: string,
  rows: readonly (readonly [id: string, name: string])[],
): Promise<void> {
  await insertCompetitors(sql, rows.map(([id]) => `cmp_p_${id}`));
  await (sql as postgres.Sql)`
    insert into players (id, group_id, name, competitor_id)
    select id, ${groupId}, name, 'cmp_p_' || id
    from unnest(${rows.map(([id]) => id)}::text[], ${rows.map(([, name]) => name)}::text[]) as v(id, name)
  `;
}
