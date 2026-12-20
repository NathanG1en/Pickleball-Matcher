import postgres from "postgres";
import { afterAll, expect, it } from "vitest";
import { PostgresRepositories } from "@/lib/db/postgres-repositories";
import { buildSessionLiveStamp } from "@/lib/sessions/live-stamp";

const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 1, prepare: false, onnotice: () => {} });
afterAll(async () => { await sql.end(); });

class Rollback extends Error {}

it("builds the same live-session fingerprint from the narrow query as from full rounds (#234)", async () => {
  await sql.begin(async (transaction) => {
    // TransactionSql isn't callable in postgres.js types; it is at runtime.
    const tx = transaction as unknown as postgres.Sql;
    await tx`insert into groups (id, name, organizer_pin_hash) values ('grp_stamp', 'Stamp group', 'x')`;
    await tx`insert into sessions (id, group_id, court_count, status) values ('ses_stamp', 'grp_stamp', 3, 'active')`;
    await tx`insert into rounds (id, session_id, round_number, status, seed, score_breakdown, started_at, completed_at) values
      ('rnd_stamp_2', 'ses_stamp', 2, 'started', 2, '{}', now(), null),
      ('rnd_stamp_1', 'ses_stamp', 1, 'completed', 1, '{}', now(), now()),
      ('rnd_stamp_3', 'ses_stamp', 3, 'started', 3, '{}', now(), null)`;
    // Courts inserted out of order, unscored and cancelled matches, and round 3 has none.
    await tx`insert into matches (id, round_id, court_number, status, team1_score, team2_score, completed_at) values
      ('mat_stamp_c', 'rnd_stamp_1', 3, 'completed', 11, 4, now()),
      ('mat_stamp_a', 'rnd_stamp_1', 1, 'completed', 9, 11, now()),
      ('mat_stamp_b', 'rnd_stamp_1', 2, 'cancelled', null, null, null),
      ('mat_stamp_e', 'rnd_stamp_2', 2, 'pending', null, null, null),
      ('mat_stamp_d', 'rnd_stamp_2', 1, 'completed', 11, 0, now())`;

    const repository = new PostgresRepositories(sql, transaction);
    const session = (await repository.getSession("ses_stamp"))!;
    const full = buildSessionLiveStamp(session, await repository.listStartedRounds("ses_stamp"));
    const narrow = buildSessionLiveStamp(session, await repository.listLiveStampRounds("ses_stamp"));

    expect(narrow).toBe(full);
    expect(narrow).toContain("rnd_stamp_1:completed[mat_stamp_a:completed:9:11,mat_stamp_b:cancelled:-:-,mat_stamp_c:completed:11:4]");
    expect(narrow).toMatch(/rnd_stamp_3:started\[\]$/);
    throw new Rollback();
  }).catch((error) => { if (!(error instanceof Rollback)) throw error; });
});
