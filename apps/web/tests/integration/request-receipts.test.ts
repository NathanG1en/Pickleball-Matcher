import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { PostgresRepositories } from "@/lib/db/postgres-repositories";
import { GAME_INPUT, HARRY, QUICK_SESSION, requestReceiptsContract, seedReceipts } from "../fixtures/request-receipts-contract";

const sql = postgres(process.env.TEST_DATABASE_URL!, { prepare: false, onnotice: () => undefined });

async function emptyRepository() {
  await sql`truncate groups, player_accounts, guest_accounts, competitors cascade`;
  return new PostgresRepositories(sql);
}

describe("idempotency keys in Postgres (#354)", () => {
  afterAll(() => sql.end());

  requestReceiptsContract(emptyRepository);

  it("saves one of several copies sent at the same time, and answers them all with it", async () => {
    const repository = await emptyRepository();
    const { openPlay, sessions, quick, access, round, score, sessionId } = await seedReceipts(repository);
    const copies = <T>(send: () => Promise<T>) => Promise.all([send(), send(), send()]);

    const games = await copies(() => openPlay.submitGame(access("acc_harry"), GAME_INPUT, HARRY("game")));
    expect(new Set(games.map(({ match }) => match.id)).size).toBe(1);
    expect(await sql`select 1 from matches where session_id = 'open'`).toHaveLength(1);

    const rounds = await copies(() =>
      sessions.saveAndStartNextRound({ sessionId, roundId: round.id, results: [score], request: HARRY("round") }));
    expect(new Set(rounds.map(({ startedRound }) => startedRound.round.id)).size).toBe(1);
    expect(await sql`select 1 from rounds where session_id = ${sessionId}`).toHaveLength(2);

    const groups = await copies(() => quick.save("acc_harry", null, QUICK_SESSION, HARRY("quick")));
    expect(new Set(groups).size).toBe(1);
    expect(await sql`select 1 from request_receipts`).toHaveLength(3);
  });

  it("removes an account's keys with the account", async () => {
    const repository = await emptyRepository();
    const { openPlay, access } = await seedReceipts(repository);
    await openPlay.submitGame(access("acc_hermione"), GAME_INPUT, { accountId: "acc_hermione", key: "k1" });
    await sql`delete from player_accounts where id = 'acc_hermione'`;
    expect(await sql`select 1 from request_receipts`).toHaveLength(0);
  });
});
