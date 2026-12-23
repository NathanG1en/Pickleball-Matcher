import type postgres from "postgres";

/**
 * A competitor id for a new owner (#229): the usual `cmp_a_` / `cmp_g_` id, or that id with a
 * random suffix when it is already taken. A deleted owner's competitor can outlive it while
 * roster rows still use it, and a re-created owner must not share it. Same rule as the
 * step 1 triggers in migrations/202612230004_competitors.sql.
 */
export function freshCompetitorId(query: postgres.Sql, preferredId: string) {
  return query`(
    select case when exists (select 1 from competitors where id = ${preferredId})
      then ${preferredId} || '_' || replace(gen_random_uuid()::text, '-', '')
      else ${preferredId} end
  )`;
}
