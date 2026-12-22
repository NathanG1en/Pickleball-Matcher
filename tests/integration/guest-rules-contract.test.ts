import postgres from "postgres";
import { afterAll, describe } from "vitest";

import { PostgresRepositories } from "@/lib/db/postgres-repositories";
import { guestRulesContract } from "../fixtures/guest-rules-contract";

const testDbUrl = process.env.TEST_DATABASE_URL;
if (!testDbUrl) throw new Error("TEST_DATABASE_URL is required to run the guest rules contract.");

const sql = postgres(testDbUrl, { prepare: false, onnotice: () => undefined });

describe("PostgresRepositories guest rules (#224)", () => {
  afterAll(async () => {
    await sql.end();
  });

  guestRulesContract(async () => {
    await sql`truncate groups, player_accounts, guest_accounts cascade`;
    return new PostgresRepositories(sql);
  });
});
