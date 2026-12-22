import "server-only";

import { AppError } from "@/lib/errors/app-error";

export class AuthorizationError extends AppError {
  readonly code = "NOT_AUTHORIZED";

  constructor() {
    super("Not authorized", 403);
    this.name = "AuthorizationError";
  }
}
