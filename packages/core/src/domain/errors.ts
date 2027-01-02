import { AppError } from "../errors/app-error";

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
  | "NO_ALTERNATIVE"
  | "RATE_LIMITED";

const HTTP_STATUS: Partial<Record<DomainErrorCode, number>> = {
  NOT_FOUND: 404,
  NOT_ALLOWED: 403,
  CONFLICT: 409,
  RATE_LIMITED: 429,
};

export class DomainError extends AppError {
  readonly code: DomainErrorCode;
  /** The form field the refusal is about; server actions show the message beside it too (#288). */
  readonly field?: string;

  constructor(code: DomainErrorCode, message: string, options: { readonly field?: string } = {}) {
    super(message, HTTP_STATUS[code] ?? 400);
    this.name = "DomainError";
    this.code = code;
    if (options.field !== undefined) this.field = options.field;
  }
}

/**
 * Shorthands for the refusals every service needs. Each throws; none returns. They are
 * function declarations so TypeScript narrows after a bare call such as `if (!x) notFound(...)`.
 */
export function notFound(message: string): never { throw new DomainError("NOT_FOUND", message); }
export function notAllowed(message: string): never { throw new DomainError("NOT_ALLOWED", message); }
/** `field` names the form field the message belongs beside, when there is one. */
export function invalid(message: string, field?: string): never { throw new DomainError("INVALID_STATE", message, { field }); }
export function conflict(message: string, field?: string): never { throw new DomainError("CONFLICT", message, { field }); }
/** Too many attempts; the message says when to try again. */
export function rateLimited(message: string): never { throw new DomainError("RATE_LIMITED", message); }
