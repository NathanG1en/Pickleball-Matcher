import postgres from "postgres";
import { afterAll, describe } from "vitest";

import { PostgresMcpConnectionRepository } from "@/lib/mcp/postgres-connection-repository";
import { mcpConnectionContract } from "../fixtures/mcp-connection-contract";

const testDbUrl = process.env.TEST_DATABASE_URL;
if (!testDbUrl) throw new Error("TEST_DATABASE_URL is required to run the connected apps contract.");

const sql = postgres(testDbUrl, { prepare: false, onnotice: () => undefined });

describe("PostgresMcpConnectionRepository (#318)", () => {
  afterAll(async () => {
    await sql.end();
  });

  mcpConnectionContract(async () => {
    await sql`truncate groups, player_accounts, guest_accounts, competitors cascade`;
    for (const id of ["acc-1", "acc-2"]) {
      const competitor = `cmp-${id}`;
      await sql`insert into competitors (id, initial_rating, rating) values (${competitor}, 1000, 1000)`;
      await sql`
        insert into player_accounts (id, username, name, skill_level, password_hash, competitor_id)
        values (${id}, ${`example${id.slice(-1)}`}, 'Example Player', 'beginner', 'x', ${competitor})
      `;
    }
    return new PostgresMcpConnectionRepository(sql);
  });
});
