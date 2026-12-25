import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { PostgresMcpConnectionRepository } from "@/lib/mcp/postgres-connection-repository";
import { mcpConnectionContract } from "../fixtures/mcp-connection-contract";

const testDbUrl = process.env.TEST_DATABASE_URL;
if (!testDbUrl) throw new Error("TEST_DATABASE_URL is required to run the connected apps contract.");

const sql = postgres(testDbUrl, { prepare: false, onnotice: () => undefined });

async function resetRepository() {
  await sql`truncate groups, player_accounts, guest_accounts, competitors cascade`;
  for (const id of ["acc-1", "acc-2"]) {
    const competitor = `cmp-${id}`;
    await sql`insert into competitors (id, initial_rating, rating) values (${competitor}, 1000, 1000)`;
    await sql`
      insert into player_accounts (id, username, name, skill_level, password_hash, competitor_id, email_verified, session_version)
      values (${id}, ${`example${id.slice(-1)}`}, 'Example Player', 'beginner', 'x', ${competitor}, true, 3)
    `;
  }
  return new PostgresMcpConnectionRepository(sql);
}

describe("PostgresMcpConnectionRepository (#318)", () => {
  afterAll(async () => {
    await sql.end();
  });

  mcpConnectionContract(resetRepository);

  it("resolves an open connection in one query only while email is verified and session version matches", async () => {
    const repo = await resetRepository();
    const key = { authUserId: "user-1", authSessionId: "sid-1", clientId: "app-1" };
    await repo.saveConnection({
      id: "mcp-1", accountId: "acc-1", ...key, clientName: "Example App", redirectHost: "app.example.test",
      sessionVersion: 3, createdAt: new Date("2026-12-25T18:00:00.000Z"), lastUsedAt: null, disconnectedAt: null,
    });
    expect((await repo.resolveConnection(key))?.id).toBe("mcp-1");
    await sql`update player_accounts set session_version = 4 where id = 'acc-1'`;
    expect(await repo.resolveConnection(key)).toBeNull();
    await sql`update player_accounts set session_version = 3, email_verified = false where id = 'acc-1'`;
    expect(await repo.resolveConnection(key)).toBeNull();
  });
});
