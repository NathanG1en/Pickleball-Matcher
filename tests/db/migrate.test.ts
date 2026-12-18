import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MIGRATION_LOCK_KEY,
  resolveMigrationConnectionString,
  runMigrations,
} from "../../scripts/migrate.js";

function createFakeSql({
  initiallyApplied = [],
  existingGroupsTable = false,
  concurrentlyAppliedOnRecheck = new Set<string>(),
  failOnSqlSubstring,
}: {
  initiallyApplied?: string[];
  existingGroupsTable?: boolean;
  concurrentlyAppliedOnRecheck?: Set<string>;
  failOnSqlSubstring?: string;
} = {}) {
  const applied = new Set<string>(initiallyApplied);
  const transactions: Array<{ committed: boolean; queries: string[] }> = [];

  const begin = async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
    const txRecord = { committed: false, queries: [] as string[] };
    transactions.push(txRecord);
    const pendingInserts: string[] = [];

    const tx = Object.assign(
      async (strings: TemplateStringsArray, ...values: unknown[]) => {
        const query = strings.reduce(
          (acc, part, idx) => acc + part + (idx < values.length ? String(values[idx]) : ""),
          ""
        );
        txRecord.queries.push(query.trim());

        if (query.includes("pg_advisory_xact_lock")) {
          return [{ pg_advisory_xact_lock: "" }];
        }
        if (query.includes("select name from _migrations")) {
          return [...applied].map((name) => ({ name }));
        }
        if (query.includes("to_regclass('public.groups')")) {
          return [{ exists: existingGroupsTable ? "groups" : null }];
        }
        if (query.includes("select 1 from _migrations where name =")) {
          const name = String(values[0]);
          if (applied.has(name) || concurrentlyAppliedOnRecheck.has(name)) {
            return [{ "?column?": 1 }];
          }
          return [];
        }
        if (query.includes("insert into _migrations")) {
          pendingInserts.push(String(values[0]));
          return [];
        }
        return [];
      },
      {
        unsafe: async (rawSql: string) => {
          txRecord.queries.push(`UNSAFE:${rawSql.trim()}`);
          if (failOnSqlSubstring && rawSql.includes(failOnSqlSubstring)) {
            throw new Error(`Simulated SQL failure for ${failOnSqlSubstring}`);
          }
          return [];
        },
      }
    );

    const result = await fn(tx);
    for (const name of pendingInserts) {
      applied.add(name);
    }
    txRecord.committed = true;
    return result;
  };

  return { sql: { begin }, applied, transactions };
}

describe("scripts/migrate.js", () => {
  const tempDirs: string[] = [];

  function makeTempMigrationsDir(files: Record<string, string>) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pickleball-migrate-test-"));
    tempDirs.push(dir);
    for (const [name, content] of Object.entries(files)) {
      fs.writeFileSync(path.join(dir, name), content, "utf-8");
    }
    return dir;
  }

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  describe("resolveMigrationConnectionString", () => {
    it("prefers DATABASE_URL_UNPOOLED over DATABASE_URL", () => {
      expect(
        resolveMigrationConnectionString({
          DATABASE_URL: "postgres://pooled",
          DATABASE_URL_UNPOOLED: "postgres://direct",
        })
      ).toBe("postgres://direct");
    });

    it("falls back to DATABASE_URL when DATABASE_URL_UNPOOLED is unset", () => {
      expect(
        resolveMigrationConnectionString({
          DATABASE_URL: "postgres://pooled",
        })
      ).toBe("postgres://pooled");
    });

    it("uses TEST_DATABASE_URL when isTest is true", () => {
      expect(
        resolveMigrationConnectionString(
          {
            DATABASE_URL: "postgres://prod",
            TEST_DATABASE_URL: "postgres://test",
          },
          { isTest: true }
        )
      ).toBe("postgres://test");
    });

    it("throws a clear error when required URL is missing", () => {
      expect(() => resolveMigrationConnectionString({})).toThrow(/DATABASE_URL/);
      expect(() => resolveMigrationConnectionString({}, { isTest: true })).toThrow(
        /TEST_DATABASE_URL/
      );
    });
  });

  describe("runMigrations", () => {
    it("runs each pending migration in its own locked transaction", async () => {
      const dir = makeTempMigrationsDir({
        "202610060001_initial_schema.sql": "create table groups (id text);",
        "202612150001_add_col.sql": "alter table players add column foo boolean;",
        "README.md": "ignored",
      });
      const fake = createFakeSql({
        initiallyApplied: ["202610060001_initial_schema.sql"],
      });
      const logger = { log: vi.fn() };

      const result = await runMigrations({
        sql: fake.sql,
        migrationsDir: dir,
        logger,
      });

      expect(result).toEqual({
        appliedCount: 1,
        appliedFiles: ["202612150001_add_col.sql"],
      });
      expect(fake.applied.has("202612150001_add_col.sql")).toBe(true);
      // 1 bootstrap tx + 1 migration tx
      expect(fake.transactions).toHaveLength(2);
      expect(fake.transactions[0]?.queries[0]).toBe(
        `select pg_advisory_xact_lock(${MIGRATION_LOCK_KEY})`
      );
      expect(fake.transactions[1]?.queries[0]).toBe(
        `select pg_advisory_xact_lock(${MIGRATION_LOCK_KEY})`
      );
      expect(fake.transactions[1]?.committed).toBe(true);
    });

    it("skips a migration if a concurrent deploy applied it before lock acquisition", async () => {
      const dir = makeTempMigrationsDir({
        "202612150001_add_col.sql": "alter table players add column foo boolean;",
      });
      const fake = createFakeSql({
        concurrentlyAppliedOnRecheck: new Set(["202612150001_add_col.sql"]),
      });
      const logger = { log: vi.fn() };

      const result = await runMigrations({
        sql: fake.sql,
        migrationsDir: dir,
        logger,
      });

      expect(result).toEqual({ appliedCount: 0, appliedFiles: [] });
      expect(
        fake.transactions[1]?.queries.some((q) => q.startsWith("UNSAFE:"))
      ).toBe(false);
    });

    it("does not record a migration when its SQL throws inside the transaction", async () => {
      const dir = makeTempMigrationsDir({
        "202612150001_broken.sql": "alter table players add column broken_col boolean;",
      });
      const fake = createFakeSql({
        failOnSqlSubstring: "broken_col",
      });
      const logger = { log: vi.fn() };

      await expect(
        runMigrations({
          sql: fake.sql,
          migrationsDir: dir,
          logger,
        })
      ).rejects.toThrow(/Simulated SQL failure/);

      expect(fake.applied.has("202612150001_broken.sql")).toBe(false);
      expect(fake.transactions[1]?.committed).toBe(false);
    });
  });
});
