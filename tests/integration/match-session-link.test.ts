import postgres from "postgres";
import { afterAll, expect, it } from "vitest";

/**
 * #230: every game names its session. During a Netlify deploy the build still live writes
 * games through their round only, so the database fills the session in for it.
 */

const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 1, prepare: false, onnotice: () => {} });
afterAll(async () => { await sql.end(); });

class Rollback extends Error {}

/** Runs the body against real public tables and always rolls back. */
async function inRolledBackTransaction(body: (tx: postgres.Sql) => Promise<void>) {
  await sql.begin(async (tx) => {
    await body(tx as unknown as postgres.Sql);
    throw new Rollback();
  }).catch((error) => {
    if (!(error instanceof Rollback)) throw error;
  });
}

async function seed(tx: postgres.Sql) {
  await tx`insert into groups (id, name) values ('grp_link', 'Link')`;
  await tx`insert into sessions (id, group_id, court_count, status) values
    ('ses_link_a', 'grp_link', 1, 'active'), ('ses_link_b', 'grp_link', 1, 'active')`;
  await tx`insert into rounds (id, session_id, round_number, status, seed, score_breakdown, started_at)
    values ('rnd_link_a', 'ses_link_a', 1, 'started', 1, '{}', now())`;
}

const sessionOf = async (tx: postgres.Sql, matchId: string) =>
  (await tx<{ session_id: string | null }[]>`select session_id from matches where id = ${matchId}`)[0]?.session_id;

it("fills in the session of a game written through its round only", async () => {
  await inRolledBackTransaction(async (tx) => {
    await seed(tx);
    await tx`insert into matches (id, round_id, court_number, status) values ('mat_link_1', 'rnd_link_a', 1, 'pending')`;
    expect(await sessionOf(tx, "mat_link_1")).toBe("ses_link_a");
  });
});

it("fills it in when the round and its games are inserted in one statement", async () => {
  await inRolledBackTransaction(async (tx) => {
    await seed(tx);
    // The shape the previous build's round start uses: the round isn't visible to a before-row trigger yet.
    await tx`
      with inserted_round as (
        insert into rounds (id, session_id, round_number, status, seed, score_breakdown, started_at)
        values ('rnd_link_b', 'ses_link_b', 1, 'started', 1, '{}', now())
        returning id
      )
      insert into matches (id, round_id, court_number, status)
      select 'mat_link_2', 'rnd_link_b', 1, 'pending' where exists (select 1 from inserted_round)
    `;
    expect(await sessionOf(tx, "mat_link_2")).toBe("ses_link_b");
  });
});

it("refuses a game whose session isn't its round's", async () => {
  await inRolledBackTransaction(async (tx) => {
    await seed(tx);
    await expect(tx`insert into matches (id, round_id, session_id, court_number, status)
      values ('mat_link_3', 'rnd_link_a', 'ses_link_b', 1, 'pending')`).rejects.toMatchObject({ code: "23514" });
  });
});
