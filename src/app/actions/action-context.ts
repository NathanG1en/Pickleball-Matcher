import "server-only";

import { randomUUID } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { PLAYER_SESSION_COOKIE, readPlayerSession, type PlayerSessionClaims } from "@/lib/auth/player-session";
import { InMemoryLoginThrottle, PostgresLoginThrottle, type LoginThrottle } from "@/lib/auth/login-throttle";

import { AuthorizationError, requireGroupOrganizer } from "@/lib/auth/authorize";
import { parseGroupOrganizerPermissions } from "@/lib/auth/group-permissions";
import {
  getOrganizerSessionSecret,
  ORGANIZER_SESSION_COOKIE,
  readOrganizerSession,
  type OrganizerSession,
} from "@/lib/auth/session";
import { PostgresRepositories } from "@/lib/db/postgres-repositories";
import { getDatabase } from "@/lib/db/server-database";
import type { DomainRepository } from "@/lib/domain/repositories";
import { SessionService } from "@/lib/domain/session-service";
import type {
  GroupRecord,
  GroupOrganizerPermissionKey,
  PlayerAccountRecord,
  SessionServiceDependencies,
} from "@/lib/domain/types";

let testRepository: DomainRepository | null = null;
let testLoginThrottle: InMemoryLoginThrottle | null = null;

export function setActionRepository(repo: DomainRepository | null): void {
  testRepository = repo;
  // Tests running on an in-memory repository get a fresh in-memory sign-in throttle too.
  testLoginThrottle = repo ? new InMemoryLoginThrottle() : null;
}

/** Where failed player sign-ins are counted (#220). */
export function getLoginThrottle(): LoginThrottle {
  if (testLoginThrottle) return testLoginThrottle;
  return new PostgresLoginThrottle(getDatabase());
}

export function getActionRepository(): DomainRepository {
  if (testRepository) return testRepository;
  return new PostgresRepositories(getDatabase());
}

export const defaultDependencies: SessionServiceDependencies = {
  now: () => new Date(),
  nextId: (kind) => `${kind}_${randomUUID().slice(0, 12)}`,
  nextSeed: () => Math.floor(Math.random() * 0xffff_ffff),
};

export function getActionSessionService(): SessionService {
  return new SessionService(getActionRepository(), defaultDependencies);
}

export const getActiveOrganizerSession = cache(async (): Promise<OrganizerSession | null> => {
  try {
    const secret = getOrganizerSessionSecret();
    const cookieStore = await cookies();
    const token = cookieStore.get(ORGANIZER_SESSION_COOKIE)?.value;
    if (!token) return null;
    return await readOrganizerSession(token, { secret });
  } catch {
    return null;
  }
});

export async function requireOrganizer(groupId: string): Promise<OrganizerSession | null> {
  const [accountId, session] = await Promise.all([
    getActivePlayerAccountId(),
    getActiveOrganizerSession(),
  ]);
  if (session && session.groupId === groupId) return session;
  if (accountId && (await getActionRepository().isGroupOrganizer(groupId, accountId))) return null;
  return requireGroupOrganizer(groupId, session);
}

export async function requireGroupPermission(
  groupId: string,
  permission: GroupOrganizerPermissionKey,
): Promise<{ group: GroupRecord; accountId: string | null; isHost: boolean }> {
  const repository = getActionRepository();
  const [group, accountId, session] = await Promise.all([
    repository.getGroup(groupId),
    getActivePlayerAccountId().catch(() => null),
    getActiveOrganizerSession(),
  ]);
  if (!group) throw new Error("Group not found");

  const isHost = Boolean(accountId && group.ownerAccountId === accountId);
  if (isHost) {
    return { group, accountId, isHost: true };
  }

  const isSessionOrg = Boolean(session && session.groupId === groupId);
  const isAccountOrg = isSessionOrg
    ? false
    : Boolean(accountId && (await repository.isGroupOrganizer(groupId, accountId)));

  if (!isAccountOrg && !isSessionOrg) {
    throw new AuthorizationError();
  }

  const perms = parseGroupOrganizerPermissions(group.organizerPermissions);
  if (!perms[permission]) {
    throw new AuthorizationError();
  }

  return { group, accountId, isHost: false };
}

export async function requireGroupHost(
  groupId: string,
): Promise<{ group: GroupRecord; accountId: string }> {
  const repository = getActionRepository();
  const [accountId, group] = await Promise.all([
    requirePlayer(),
    repository.getGroup(groupId),
  ]);
  if (!group) throw new Error("Group not found");
  if (group.ownerAccountId !== accountId) {
    throw new AuthorizationError();
  }
  return { group, accountId };
}

export const getActivePlayerAccountId = cache(async (): Promise<string | null> => {
  try {
    const cookieStore = await cookies();
    const session = await readPlayerSession(cookieStore.get(PLAYER_SESSION_COOKIE)?.value);
    if (!session) return null;
    return (await isCurrentPlayerSession(session)) ? session.accountId : null;
  } catch {
    return null;
  }
});

/**
 * A signed cookie is only current while its session version matches the account's: changing
 * or resetting the password moves the version on and signs other devices out (#220). A missing
 * account is left to the pages, as before.
 */
export async function isCurrentPlayerSession(session: PlayerSessionClaims): Promise<boolean> {
  const currentVersion = await getActionRepository().getPlayerSessionVersion(session.accountId);
  return currentVersion === null || currentVersion === session.sessionVersion;
}

/** Deduplicates player account lookups shared between RootLayout and page components in a single RSC render. */
export const getCachedPlayerAccount = cache(async (accountId: string): Promise<PlayerAccountRecord | null> => {
  return getActionRepository().getPlayerAccount(accountId);
});

export async function requirePlayer(): Promise<string> {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) throw new Error("Not signed in");
  return accountId;
}

export async function getActiveGuestPlayerId(groupId: string): Promise<string | null> {
  try {
    const { getGuestPlayerIdForGroup } = await import("@/lib/auth/guest-session");
    return await getGuestPlayerIdForGroup(groupId);
  } catch {
    return null;
  }
}
