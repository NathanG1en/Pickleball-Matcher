import postgres from "postgres";
import { afterAll, describe } from "vitest";

import { PostgresRepositories } from "@/lib/db/postgres-repositories";
import { openPlayStoreContract } from "../fixtures/open-play-store-contract";

const testDbUrl = process.env.TEST_DATABASE_URL;
if (!testDbUrl) throw new Error("TEST_DATABASE_URL is required to run the open play store contract.");

const sql = postgres(testDbUrl, { prepare: false, onnotice: () => undefined });

describe("PostgresRepositories open play store (#230)", () => {
  afterAll(async () => {
    await sql.end();
  });

  openPlayStoreContract(async () => {
    await sql`truncate groups, player_accounts, guest_accounts cascade`;
    return new PostgresRepositories(sql);
  });
});
