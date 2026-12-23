import postgres from "postgres";
import { afterAll, afterEach, expect } from "vitest";

import { competitorMismatches } from "../fixtures/competitor-parity";

/**
 * #229: after every integration test, every account, guest profile and roster row must
 * point at the right competitor. Files run one at a time, so the public schema holds only
 * the finished test's data.
 */
const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 1, prepare: false, onnotice: () => {} });

afterEach(async () => {
  expect(await competitorMismatches(sql)).toEqual([]);
});

afterAll(async () => {
  await sql.end();
});
