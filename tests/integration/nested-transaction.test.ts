import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { PostgresRepositories } from "@/lib/db/postgres-repositories";
import type { GroupRecord } from "@/lib/domain/types";

const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 2, prepare: false, onnotice: () => {} });
afterAll(async () => { await sql.end(); });

const group = (label: string): GroupRecord => ({
  id: `grp_nested_${label}_${randomUUID()}`,
  name: `Nested transaction ${label} ${randomUUID()}`,
  organizerPinHash: "not-a-real-hash",
  createdAt: new Date("2026-12-20T12:00:00Z"),
});

class RollbackEverything extends Error {}

describe("nested repository transactions (#228)", () => {
  it("run as a savepoint that sees outer writes and rolls back only the inner work", async () => {
    const repository = new PostgresRepositories(sql);
    const outer = group("outer");
    const inner = group("inner");

    await expect(repository.transaction(async tx => {
      await tx.insertGroup(outer);

      // The nested call shares the outer connection, so it sees the uncommitted row.
      expect(await tx.transaction(nested => nested.getGroup(outer.id))).toMatchObject({ id: outer.id });

      // A failure inside the nested call undoes only its own writes.
      await expect(tx.transaction(async nested => {
        await nested.insertGroup(inner);
        throw new Error("inner failure");
      })).rejects.toThrow("inner failure");
      expect(await tx.getGroup(inner.id)).toBeNull();
      expect(await tx.getGroup(outer.id)).toMatchObject({ id: outer.id });

      throw new RollbackEverything();
    })).rejects.toBeInstanceOf(RollbackEverything);

    expect(await repository.getGroup(outer.id)).toBeNull();
  });
});
