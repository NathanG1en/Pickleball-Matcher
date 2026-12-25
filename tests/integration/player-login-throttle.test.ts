import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import {
  AUTH_LIMITS,
  PLAYER_LOGIN_LOCK_SECONDS,
  PLAYER_LOGIN_MAX_FAILURES,
  PLAYER_LOGIN_WINDOW_SECONDS,
  PostgresLoginThrottle,
} from "@/lib/auth/login-throttle";
import { PostgresRepositories } from "@/lib/db/postgres-repositories";

const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 1, prepare: false, onnotice: () => {} });
afterAll(async () => { await sql.end(); });

const subject = () => randomBytes(32).toString("hex");
const at = (base: Date, seconds: number) => new Date(base.getTime() + seconds * 1_000);

describe("check_auth_rate_limit (#220)", () => {
  const throttle = new PostgresLoginThrottle(sql);

  it("locks after the maximum failures, refuses checks while locked, and unlocks later", async () => {
    const key = subject();
    const start = new Date("2026-12-20T12:00:00Z");
    expect(await throttle.record(key, "check", start)).toEqual({ allowed: true, retryAfterSeconds: 0 });
    for (let attempt = 1; attempt < PLAYER_LOGIN_MAX_FAILURES; attempt += 1) {
      expect((await throttle.record(key, "failure", at(start, attempt))).allowed).toBe(true);
    }
    const locked = await throttle.record(key, "failure", at(start, PLAYER_LOGIN_MAX_FAILURES));
    expect(locked).toEqual({ allowed: false, retryAfterSeconds: PLAYER_LOGIN_LOCK_SECONDS });
    expect((await throttle.record(key, "check", at(start, 60))).allowed).toBe(false);
    expect((await throttle.record(key, "check", at(start, PLAYER_LOGIN_MAX_FAILURES + PLAYER_LOGIN_LOCK_SECONDS + 1))).allowed).toBe(true);
  });

  it("forgets failures outside the window and on success", async () => {
    const key = subject();
    const start = new Date("2026-12-20T13:00:00Z");
    for (let attempt = 1; attempt < PLAYER_LOGIN_MAX_FAILURES; attempt += 1) await throttle.record(key, "failure", start);
    // A new window starts fresh, so one more failure does not lock.
    expect((await throttle.record(key, "failure", at(start, PLAYER_LOGIN_WINDOW_SECONDS + 1))).allowed).toBe(true);
    await throttle.record(key, "success", at(start, PLAYER_LOGIN_WINDOW_SECONDS + 2));
    expect(await sql`select 1 from auth_rate_limits where subject_hash = ${key}`).toHaveLength(0);
  });

  it("counts parallel attempts one by one, apart from the sign-in limit (#310)", async () => {
    const pool = postgres(process.env.TEST_DATABASE_URL!, { max: 6, prepare: false, onnotice: () => {} });
    try {
      const parallel = new PostgresLoginThrottle(pool);
      const key = subject();
      const start = new Date("2026-12-24T12:00:00Z");
      const limit = AUTH_LIMITS.resetRequestTarget;
      const results = await Promise.all(Array.from({ length: 12 }, () => parallel.record(key, "failure", start, limit)));
      expect(results.filter((result) => result.allowed)).toHaveLength(5);
      expect((await parallel.record(key, "check", start)).allowed).toBe(true);
      expect((await parallel.record(key, "failure", at(start, limit.lockSeconds + 1), limit)).allowed).toBe(true);
    } finally {
      await pool.end();
    }
  });

  it("never stores a row for a plain check", async () => {
    const key = subject();
    await throttle.record(key, "check");
    expect(await sql`select 1 from auth_rate_limits where subject_hash = ${key}`).toHaveLength(0);
  });
});

describe("player session version (#220)", () => {
  it("starts at 0 and moves on with each password change", async () => {
    class Rollback extends Error {}
    await sql.begin(async (tx) => {
      const repository = new PostgresRepositories(sql, tx);
      await repository.createPlayerAccount({
        id: "usr_session_version", username: "session_version_fixture", name: "Fixture",
        passwordHash: "x", skillLevel: "beginner", initialRating: 900, createdAt: new Date(),
      });
      expect(await repository.getPlayerSessionVersion("usr_session_version")).toBe(0);
      await repository.updatePlayerAccountPassword("usr_session_version", "y");
      expect(await repository.getPlayerSessionVersion("usr_session_version")).toBe(1);
      expect(await repository.getPlayerSessionVersion("usr_missing")).toBeNull();
      throw new Rollback();
    }).catch((error) => { if (!(error instanceof Rollback)) throw error; });
  });
});
