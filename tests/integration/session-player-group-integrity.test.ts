import postgres from "postgres";
import { afterAll, expect, it } from "vitest";
import { insertRosterRows } from "../fixtures/competitors";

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

it("rejects attendance, match players and sits for a player from another group (#218)", async () => {
  await inRolledBackTransaction(async (tx) => {
    await tx`insert into groups (id, name) values
      ('grp_int_a', 'Integrity A'), ('grp_int_b', 'Integrity B')`;
    await insertRosterRows(tx, "grp_int_a", [["ply_int_a", "In Group"]]);
    await insertRosterRows(tx, "grp_int_b", [["ply_int_b", "Other Group"]]);
    await tx`insert into sessions (id, group_id, court_count, status) values ('ses_int_a', 'grp_int_a', 1, 'active')`;
    await tx`insert into rounds (id, session_id, round_number, status, seed, score_breakdown, started_at)
      values ('rnd_int_a', 'ses_int_a', 1, 'started', 1, '{}', now())`;
    await tx`insert into matches (id, round_id, court_number, status) values ('mat_int_a', 'rnd_int_a', 1, 'pending')`;

    // Same-group rows are accepted.
    await tx`insert into session_attendance (session_id, player_id, joined_round) values ('ses_int_a', 'ply_int_a', 1)`;
    await tx`insert into match_players (match_id, player_id, team) values ('mat_int_a', 'ply_int_a', 1)`;

    for (const statement of [
      () => tx`insert into session_attendance (session_id, player_id, joined_round) values ('ses_int_a', 'ply_int_b', 1)`,
      () => tx`insert into match_players (match_id, player_id, team) values ('mat_int_a', 'ply_int_b', 2)`,
      () => tx`insert into round_sits (round_id, player_id) values ('rnd_int_a', 'ply_int_b')`,
      () => tx`update session_attendance set player_id = 'ply_int_b' where session_id = 'ses_int_a'`,
    ]) {
      await tx`savepoint attempt`;
      await expect(statement()).rejects.toThrow(/does not belong to the session's group/);
      await tx`rollback to savepoint attempt`;
    }
  });
});
