import { AppError } from "@/lib/errors/app-error";

/**
 * An expected refusal from a domain service (#289): not found, not allowed, invalid input or
 * state, or a conflict. Its message is written for players and server actions show it as-is
 * (through runAction / guardAction). Throwing it inside a repository transaction rolls the
 * transaction back, so a refused write leaves nothing behind.
 */
export type DomainErrorCode =
  | "NOT_FOUND"
  | "NOT_ALLOWED"
  | "CONFLICT"
  | "INVALID_STATE"
  | "INSUFFICIENT_PLAYERS"
  | "INVALID_COURT_COUNT"
  | "INCOMPATIBLE_PARTNERS"
  | "INVALID_RESULT"
  | "UNRESOLVED_MATCHES"
  | "NO_ALTERNATIVE";

const HTTP_STATUS: Partial<Record<DomainErrorCode, number>> = {
  NOT_FOUND: 404,
  NOT_ALLOWED: 403,
  CONFLICT: 409,
};

export class DomainError extends AppError {
  readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode, message: string) {
    super(message, HTTP_STATUS[code] ?? 400);
    this.name = "DomainError";
    this.code = code;
  }
}

/**
 * Shorthands for the refusals every service needs. Each throws; none returns. They are
 * function declarations so TypeScript narrows after a bare call such as `if (!x) notFound(...)`.
 */
export function notFound(message: string): never { throw new DomainError("NOT_FOUND", message); }
export function notAllowed(message: string): never { throw new DomainError("NOT_ALLOWED", message); }
export function invalid(message: string): never { throw new DomainError("INVALID_STATE", message); }
export function conflict(message: string): never { throw new DomainError("CONFLICT", message); }
