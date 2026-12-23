import type postgres from "postgres";

/**
 * #229 step 1: every rating copy agrees with its competitor. Returns one line per problem,
 * so an empty list means the competitors are a faithful copy. Reads the public schema only.
 *
 * Checked:
 * - every account, guest profile and roster row has a competitor;
 * - a roster row uses its owner's competitor;
 * - each competitor's three values equal its owner's (or, for a roster row with no owner,
 *   the row's), and every roster row's copy equals them too;
 * - a competitor belongs to one account or guest profile at most;
 * - with `includeUnused`, no competitor is left with nothing using it. Off by default:
 *   `truncate ... cascade` fires no delete triggers, so tests that clear data that way
 *   leave harmless unused competitors behind.
 */
export async function competitorMismatches(sql: postgres.Sql, options: { includeUnused?: boolean } = {}): Promise<string[]> {
  const rows = await sql<{ problem: string }[]>`
    select 'account ' || a.id || ' has no competitor' as problem
    from player_accounts a where a.competitor_id is null
    union all
    select 'guest profile ' || g.id || ' has no competitor'
    from guest_accounts g where g.competitor_id is null
    union all
    select 'roster row ' || p.id || ' has no competitor'
    from players p where p.competitor_id is null
    union all
    select 'roster row ' || p.id || ' uses ' || p.competitor_id || ', not its owner''s ' || coalesce(a.competitor_id, g.competitor_id)
    from players p
    left join player_accounts a on a.id = p.account_id
    left join guest_accounts g on g.id = p.guest_account_id
    where coalesce(a.competitor_id, g.competitor_id) is not null
      and p.competitor_id is distinct from coalesce(a.competitor_id, g.competitor_id)
    union all
    select 'account ' || a.id || ' differs from competitor ' || c.id
    from player_accounts a join competitors c on c.id = a.competitor_id
    where (a.initial_rating, a.rating, a.rated_games_played) is distinct from (c.initial_rating, c.rating, c.rated_games_played)
    union all
    select 'guest profile ' || g.id || ' differs from competitor ' || c.id
    from guest_accounts g join competitors c on c.id = g.competitor_id
    where (g.initial_rating, g.rating, g.rated_games_played) is distinct from (c.initial_rating, c.rating, c.rated_games_played)
    union all
    select 'roster row ' || p.id || ' differs from competitor ' || c.id
    from players p join competitors c on c.id = p.competitor_id
    where (p.initial_rating, p.rating, p.rated_games_played) is distinct from (c.initial_rating, c.rating, c.rated_games_played)
    union all
    select 'competitor ' || c.id || ' has two owners'
    from competitors c
    where exists (select 1 from player_accounts a where a.competitor_id = c.id)
      and exists (select 1 from guest_accounts g where g.competitor_id = c.id)
    union all
    select 'competitor ' || c.id || ' is unused'
    from competitors c
    where ${options.includeUnused ?? false}
      and not exists (select 1 from player_accounts a where a.competitor_id = c.id)
      and not exists (select 1 from guest_accounts g where g.competitor_id = c.id)
      and not exists (select 1 from players p where p.competitor_id = c.id)
    order by 1
  `;
  return rows.map((row) => row.problem);
}
