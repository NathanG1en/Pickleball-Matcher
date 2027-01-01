import { AppError } from "@/lib/errors/app-error";

/**
 * Turns a thrown value into a message that is safe to send to the browser (#221).
 *
 * Application errors (DomainError, AuthorizationError, PollError, RepositoryConflictError and
 * plain `new Error("...")` messages written for players) are returned unchanged, exactly as
 * before. Database, driver and system errors (Postgres errors, connection failures, Node
 * system errors) can name tables, constraints, hosts or SQL, so they are logged on the server
 * and replaced with the caller's fallback.
 */

/**
 * Errors this app throws on purpose; their `code` is a domain code, not a driver code. They
 * all extend AppError (#227); the names stay as a backstop for a duplicated module copy.
 */
const APPLICATION_ERROR_NAMES = new Set([
  "DomainError",
  "AuthorizationError",
  "PollError",
  "RepositoryConflictError",
]);

export function isInfrastructureError(error: Error): boolean {
  if (error instanceof AppError || APPLICATION_ERROR_NAMES.has(error.name)) return false;
  if (error.name === "PostgresError") return true;
  const details = error as Error & { code?: unknown; errno?: unknown; syscall?: unknown };
  // postgres.js connection errors (CONNECT_TIMEOUT, CONNECTION_CLOSED, ...), SQLSTATE codes,
  // and Node system errors (ECONNREFUSED, ...) all carry a driver/system code.
  return typeof details.code === "string" || details.errno !== undefined || details.syscall !== undefined;
}

export function publicErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  if (isInfrastructureError(error)) {
    console.error("[server] Hid an internal error from the client:", error);
    return fallback;
  }
  return error.message;
}
