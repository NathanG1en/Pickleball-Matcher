import postgres from "postgres";
import { afterAll, expect, it } from "vitest";
import { PostgresRepositories } from "@/lib/db/postgres-repositories";
import { buildSessionLiveStamp } from "@/lib/sessions/live-stamp";
import { buildOpenPlaySyncStamp } from "@/lib/sessions/open-play-sync-stamp";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";

const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 1, prepare: false, onnotice: () => {} });
afterAll(async () => { await sql.end(); });

class Rollback extends Error {}

it("builds the same live-session fingerprint from the narrow query as from full rounds (#234)", async () => {
  await sql.begin(async (transaction) => {
    // TransactionSql isn't callable in postgres.js types; it is at runtime.
    const tx = transaction as unknown as postgres.Sql;
    await tx`insert into groups (id, name) values ('grp_stamp', 'Stamp group')`;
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

it("builds the same Open Play sync stamp and inactivity view from the lean query as from full games (#234, #230)", async () => {
  await sql.begin(async (transaction) => {
    const tx = transaction as unknown as postgres.Sql;
    await tx`insert into groups (id, name) values ('grp_ops', 'Open play stamp group')`;
    await tx`insert into players (id, group_id, name) values
      ('p_a', 'grp_ops', 'A'), ('p_b', 'grp_ops', 'B'), ('p_c', 'grp_ops', 'C'), ('p_d', 'grp_ops', 'D')`;
    // Started five hours ago with its last game four and a half hours ago: past the inactivity window.
    await tx`insert into sessions (id, group_id, court_count, status, type, started_at, recorded_at)
      values ('ses_ops', 'grp_ops', 2, 'active', 'open_play', now() - interval '5 hours', now() - interval '5 hours')`;
    await tx`insert into session_attendance (session_id, player_id, joined_round, left_round) values
      ('ses_ops', 'p_a', 1, null), ('ses_ops', 'p_b', 1, null), ('ses_ops', 'p_c', 1, 1), ('ses_ops', 'p_d', 1, null)`;
    // A session from before #230 keeps its old round's games; newer games have no round.
    await tx`insert into rounds (id, session_id, round_number, status, seed, score_breakdown, created_at, started_at, completed_at) values
      ('rnd_ops_1', 'ses_ops', 1, 'started', 1, '{}', now() - interval '5 hours', now() - interval '5 hours', null)`;
    await tx`insert into matches (id, round_id, court_number, status, team1_score, team2_score, completed_at) values
      ('mat_ops_a', 'rnd_ops_1', 1, 'completed', 8, 11, now() - interval '280 minutes'),
      ('mat_ops_b', 'rnd_ops_1', 2, 'cancelled', null, null, null)`;
    // Doubles and singles games, a cancelled game, a game with nobody on it, out-of-order courts.
    await tx`insert into matches (id, round_id, session_id, court_number, status, team1_score, team2_score, completed_at) values
      ('mat_ops_c', null, 'ses_ops', 3, 'completed', 11, 7, now() - interval '270 minutes'),
      ('mat_ops_e', null, 'ses_ops', 4, 'pending', null, null, null)`;
    await tx`insert into match_players (match_id, player_id, team) values
      ('mat_ops_a', 'p_d', 2), ('mat_ops_a', 'p_a', 1), ('mat_ops_a', 'p_b', 1), ('mat_ops_a', 'p_c', 2),
      ('mat_ops_c', 'p_b', 2), ('mat_ops_c', 'p_a', 1), ('mat_ops_b', 'p_c', 1), ('mat_ops_b', 'p_d', 2)`;

    const repository = new PostgresRepositories(sql, transaction);
    const session = (await repository.getSession("ses_ops"))!;
    const players = await repository.listPlayers("grp_ops", { includeInactive: false });
    const attendance = await repository.listAttendance("ses_ops");
    const lean = await repository.listOpenPlaySyncGames("ses_ops");
    const full = await repository.listSessionGames("ses_ops");
    const stamp = (games: Parameters<typeof buildOpenPlaySyncStamp>[3], s = session) => buildOpenPlaySyncStamp(s, players, attendance, games);

    expect(stamp(lean)).toBe(stamp(full));
    expect(full.map((g) => g.game.id)).toEqual(["mat_ops_a", "mat_ops_b", "mat_ops_c", "mat_ops_e"]);
    expect(full.every((g) => g.game.sessionId === "ses_ops")).toBe(true);
    expect(lean.flatMap((g) => g.matchPlayers)).toHaveLength(8);
    expect(full.find((g) => g.game.id === "mat_ops_e")?.matchPlayers).toEqual([]);
    expect(session.recordedAt).toBeInstanceOf(Date);

    // Both reads see the session as inactive and close it the same way.
    const now = new Date();
    const leanView = viewOpenPlaySession(session, lean, now);
    const fullView = viewOpenPlaySession(session, full, now);
    expect(leanView).toEqual(fullView);
    expect(leanView.status).toBe("completed");
    expect(stamp(lean, leanView)).toBe(stamp(full, fullView));
    throw new Rollback();
  }).catch((error) => { if (!(error instanceof Rollback)) throw error; });
});
