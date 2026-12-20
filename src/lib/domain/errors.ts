import { AppError } from "@/lib/errors/app-error";

export type DomainErrorCode =
  | "NOT_FOUND"
  | "INVALID_STATE"
  | "INSUFFICIENT_PLAYERS"
  | "INVALID_COURT_COUNT"
  | "INCOMPATIBLE_PARTNERS"
  | "INVALID_RESULT"
  | "UNRESOLVED_MATCHES"
  | "NO_ALTERNATIVE";

export class DomainError extends AppError {
  readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode, message: string) {
    super(message, code === "NOT_FOUND" ? 404 : 400);
    this.name = "DomainError";
    this.code = code;
  }
}
