/**
 * True when a write failed because a unique constraint already holds the value: Postgres
 * SQLSTATE 23505, or SQLite's equivalent in the simulation repositories (#227).
 */
export function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return error.code === "23505" || error.code === "SQLITE_CONSTRAINT_UNIQUE";
}
