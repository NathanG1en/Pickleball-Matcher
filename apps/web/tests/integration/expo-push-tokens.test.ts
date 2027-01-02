import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { PostgresCourtPollRepository } from "@/lib/polls/postgres-court-poll-repository";
import { insertCompetitors } from "../fixtures/competitors";
import { DEVICE, expoPushTokenContract, PHONE } from "../fixtures/expo-push-token-contract";

const sql = postgres(process.env.TEST_DATABASE_URL!, { prepare: false, onnotice: () => undefined });
const repo = new PostgresCourtPollRepository(sql);
const ACCOUNTS = ["acc_host", "acc_p1", "acc_p2"];

describe("Expo push tokens in Postgres", () => {
  beforeEach(async () => {
    await sql`truncate groups, player_accounts, competitors cascade`;
    await insertCompetitors(sql, ACCOUNTS.map((id) => `cmp_${id}`));
    for (const id of ACCOUNTS) {
      await sql`
        insert into player_accounts (id, username, name, password_hash, skill_level, competitor_id)
        values (${id}, ${id.replace("_", "")}, ${id}, 'hash', 'intermediate', ${`cmp_${id}`})
      `;
    }
    await sql`insert into groups (id, name, owner_account_id) values ('grp_1', 'Dumbledore''s Army', 'acc_host')`;
  });
  afterAll(() => sql.end());

  expoPushTokenContract(async () => {
    const { poll } = await repo.createPoll({
      groupId: "grp_1", createdByAccountId: "acc_host", title: null,
      playAt: new Date("2027-01-05T18:00:00Z"), votingDeadline: new Date("2027-01-04T18:00:00Z"),
      options: [{ courtName: "Quidditch Pitch" }, { courtName: "Great Hall" }],
      audienceAccountIds: ACCOUNTS,
    });
    return { repo, pollId: poll.id };
  });

  it("removes a phone with its account, and still requires keys for browsers", async () => {
    await repo.saveExpoPushToken({ accountId: "acc_p1", token: PHONE, deviceId: DEVICE });
    await sql`delete from player_accounts where id = 'acc_p1'`;
    expect(await sql`select 1 from push_subscriptions`).toHaveLength(0);
    await expect(sql`
      insert into push_subscriptions (id, account_id, endpoint) values ('psub_x', 'acc_p2', 'https://web.push.apple.com/x')
    `).rejects.toMatchObject({ code: "23514" });
  });
});
