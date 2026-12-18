import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import nextEnv from "@next/env";

export const MIGRATION_LOCK_KEY = 7249103821;

export function resolveMigrationConnectionString(env, { isTest = false } = {}) {
  const connectionString = isTest
    ? env.TEST_DATABASE_URL
    : env.DATABASE_URL_UNPOOLED || env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      isTest
        ? "TEST_DATABASE_URL is required when running migrations with --test. Add it to .env or export it."
        : "DATABASE_URL (or DATABASE_URL_UNPOOLED) is required. Add it to .env or export it before running migrations."
    );
  }

  return connectionString;
}

export async function runMigrations({
  sql,
  migrationsDir = path.resolve(process.cwd(), "migrations"),
  isReset = false,
  logger = console,
}) {
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  // Bootstrap schema/metadata under a transaction-scoped advisory lock so
  // concurrent deploys work safely on both direct and PgBouncer-pooled URLs.
  const appliedSet = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${MIGRATION_LOCK_KEY})`;

    if (isReset) {
      logger.log("Resetting database schema...");
      await tx.unsafe("drop schema if exists public cascade; create schema public;");
    }

    await tx.unsafe(`
      do $$
      begin
        if not exists (select from pg_roles where rolname = 'anon') then
          create role anon;
        end if;
      end
      $$;
      create table if not exists _migrations (name text primary key, applied_at timestamptz default now());
    `);

    const applied = await tx`select name from _migrations`;
    const names = new Set(applied.map((r) => r.name));

    // If tables already exist without _migrations record, only mark the initial
    // schema as applied. Later migrations must still run against that schema.
    if (!isReset && !names.has("202610060001_initial_schema.sql")) {
      const tableCheck = await tx`
        select to_regclass('public.groups') as exists;
      `;
      if (tableCheck[0]?.exists) {
        logger.log("Existing schema detected; marking initial migrations as applied.");
        const initialSchema = "202610060001_initial_schema.sql";
        await tx`insert into _migrations (name) values (${initialSchema}) on conflict do nothing`;
        names.add(initialSchema);
      }
    }

    return names;
  });

  const appliedFiles = [];
  for (const file of files) {
    if (appliedSet.has(file)) {
      continue;
    }

    const content = fs.readFileSync(path.join(migrationsDir, file), "utf-8");
    const didApply = await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(${MIGRATION_LOCK_KEY})`;
      const existing = await tx`select 1 from _migrations where name = ${file}`;
      if (existing.length > 0) {
        return false;
      }
      logger.log(`Running migration: ${file}`);
      await tx.unsafe(content);
      await tx`insert into _migrations (name) values (${file})`;
      return true;
    });

    if (didApply) {
      appliedFiles.push(file);
    }
  }

  if (appliedFiles.length === 0) {
    logger.log("Database is up to date (0 pending migrations).");
  } else {
    logger.log(`Migrations complete (${appliedFiles.length} applied).`);
  }

  return { appliedCount: appliedFiles.length, appliedFiles };
}

async function runCli() {
  nextEnv.loadEnvConfig(process.cwd());

  const isTest = process.argv.includes("--test");
  const isReset = process.argv.includes("--reset");
  const connectionString = resolveMigrationConnectionString(process.env, { isTest });

  if (isTest) {
    console.log("Running migrations against TEST database...");
  }

  const sql = postgres(connectionString, { prepare: false, max: 1 });
  try {
    await runMigrations({ sql, isReset });
  } finally {
    await sql.end();
  }
}

const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  runCli().catch((err) => {
    console.error("Migration failed:", err);
    process.exit(1);
  });
}
