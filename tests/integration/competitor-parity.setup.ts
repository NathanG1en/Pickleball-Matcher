import postgres from "postgres";
import { afterAll, afterEach, expect } from "vitest";

import { competitorMismatches } from "../fixtures/competitor-parity";

/**
 * #229 step 1: after every integration test, whatever the app wrote to the rating copies
 * must have reached the competitors through the triggers. Files run one at a time, so the
 * public schema holds only the finished test's data.
 */
const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 1, prepare: false, onnotice: () => {} });

afterEach(async () => {
  expect(await competitorMismatches(sql)).toEqual([]);
});

afterAll(async () => {
  await sql.end();
});
