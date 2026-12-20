import "server-only";

import type { OrganizerSession } from "@/lib/auth/session";
import { AppError } from "@/lib/errors/app-error";

export class AuthorizationError extends AppError {
  readonly code = "NOT_AUTHORIZED";

  constructor() {
    super("Not authorized", 403);
    this.name = "AuthorizationError";
  }
}

export function requireGroupOrganizer(
  groupId: string,
  session: OrganizerSession | null,
  now = new Date(),
): OrganizerSession {
  if (
    !session ||
    session.groupId !== groupId ||
    session.expiresAt.getTime() <= now.getTime()
  ) {
    throw new AuthorizationError();
  }

  return session;
}
