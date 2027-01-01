import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { PostgresRepositories } from "@/lib/db/postgres-repositories";
import { expectDeactivationClosesAttendance } from "../support/attendance-on-deactivation-scenario";

const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 2, prepare: false, onnotice: () => {} });
afterAll(async () => { await sql.end(); });

class RollBack extends Error {}

describe("players_close_attendance_on_deactivation trigger (#231)", () => {
  it("ends open attendance in active sessions only", async () => {
    await expect(new PostgresRepositories(sql).transaction(async tx => {
      await expectDeactivationClosesAttendance(tx);
      throw new RollBack();
    })).rejects.toBeInstanceOf(RollBack);
  });
});
