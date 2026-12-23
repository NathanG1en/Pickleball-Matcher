import postgres from "postgres";
import { afterAll, expect, it } from "vitest";
import { PostgresRepositories } from "@/lib/db/postgres-repositories";
import type { PlayerSynergyRecord } from "@/lib/domain/types";
import { insertCompetitors } from "../fixtures/competitors";

const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 1, prepare: false, onnotice: () => {} });
afterAll(async () => { await sql.end(); });

class Rollback extends Error {}

const at = new Date("2026-12-20T12:00:00Z");
const pair = (a: string, b: string, matchesPlayed: number, synergyScore: number): PlayerSynergyRecord => ({
  accountId1: a, accountId2: b, matchesPlayed, wins: 1, synergyScore,
  weightSum: 1.5, contributionSum: 0.25, weightSqSum: 2.25, updatedAt: at,
});

it("replaces chemistry by writing only the pairs that changed (#223)", async () => {
  await sql.begin(async (transaction) => {
    // TransactionSql isn't callable in postgres.js types; it is at runtime.
    const tx = transaction as unknown as postgres.Sql;
    for (const id of ["acc_syn_a", "acc_syn_b", "acc_syn_c", "acc_syn_d"]) {
      await insertCompetitors(tx, [`cmp_a_${id}`]);
      await tx`insert into player_accounts (id, username, name, password_hash, skill_level, competitor_id)
        values (${id}, ${id}, ${id}, 'not-a-real-hash', 'intermediate', ${`cmp_a_${id}`})`;
    }
    const repository = new PostgresRepositories(sql, transaction);
    const kept = pair("acc_syn_a", "acc_syn_b", 3, 61);
    const changedBefore = pair("acc_syn_a", "acc_syn_c", 2, 40);
    const dropped = pair("acc_syn_b", "acc_syn_c", 1, 50);
    await repository.replaceSynergyState([kept, changedBefore, dropped]);

    const xmin = async () => new Map((await tx<{ key: string; xmin: string }[]>`
      select account_id_1 || '/' || account_id_2 as key, xmin::text from player_synergy`).map((r: { key: string; xmin: string }) => [r.key, r.xmin]));
    // Each statement in one transaction shares an xid, so force a new one for the second write.
    await tx`savepoint before_second_write`;
    const before = await xmin();

    const changedAfter = pair("acc_syn_a", "acc_syn_c", 3, 47);
    const added = pair("acc_syn_c", "acc_syn_d", 1, 55);
    await repository.replaceSynergyState([kept, changedAfter, added]);

    const rows = await tx<{ account_id_1: string; account_id_2: string; matches_played: number; synergy_score: number }[]>`
      select account_id_1, account_id_2, matches_played, synergy_score from player_synergy order by 1, 2`;
    expect(rows).toEqual([
      { account_id_1: "acc_syn_a", account_id_2: "acc_syn_b", matches_played: 3, synergy_score: 61 },
      { account_id_1: "acc_syn_a", account_id_2: "acc_syn_c", matches_played: 3, synergy_score: 47 },
      { account_id_1: "acc_syn_c", account_id_2: "acc_syn_d", matches_played: 1, synergy_score: 55 },
    ]);
    const after = await xmin();
    expect(after.get("acc_syn_a/acc_syn_b")).toBe(before.get("acc_syn_a/acc_syn_b"));
    expect(after.get("acc_syn_a/acc_syn_c")).not.toBe(before.get("acc_syn_a/acc_syn_c"));
    throw new Rollback();
  }).catch((error) => { if (!(error instanceof Rollback)) throw error; });
});
