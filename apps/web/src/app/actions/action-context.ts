import "server-only";

import { cache } from "react";
import { cookies, headers } from "next/headers";
import {
  extractBearerToken,
  PLAYER_SESSION_COOKIE,
  readPlayerSession,
  type PlayerSessionClaims,
} from "@/lib/auth/player-session";
import { AccountRecovery } from "@/lib/auth/account-recovery";
import type { LoginThrottle } from "@/lib/auth/login-throttle";

import { AuthorizationError } from "@/lib/auth/authorize";
import { can, GroupAccess, type OrganizerPermission } from "@/lib/auth/group-access";
import type { DomainRepository } from "@/lib/domain/repositories";
import { serverDependencies } from "@/lib/server/dependencies";
import { SessionService } from "@/lib/domain/session-service";
import { TrainingService } from "@/lib/domain/training-service";
import { TournamentService } from "@/lib/domain/tournament-service";
import { PlayerAccountService } from "@/lib/domain/player-account-service";
import { McpConnectionService } from "@/lib/mcp/connection-service";
import { QuickSessionService } from "@/lib/domain/quick-session-service";
import { RosterService } from "@/lib/domain/roster-service";
import { GroupAdminService } from "@/lib/domain/group-admin-service";
import { SessionAdminService } from "@/lib/domain/session-admin-service";
import type {
  GroupRecord,
  PlayerAccountRecord,
  SessionServiceDependencies,
} from "@/lib/domain/types";

// Dependencies are chosen in the composition root (#232); these are views of it.

/** Where failed player sign-ins are counted (#220). */
export function getLoginThrottle(): LoginThrottle {
  return serverDependencies().loginThrottle();
}

export function getActionRepository(): DomainRepository {
  return serverDependencies().repository();
}

/** Clock, ids and seeds for the domain services; reads the root on every call. */
export const defaultDependencies: SessionServiceDependencies = {
  now: () => serverDependencies().session.now(),
  nextId: (kind) => serverDependencies().session.nextId(kind),
  nextSeed: () => serverDependencies().session.nextSeed(),
};

export function getActionSessionService(): SessionService {
  return new SessionService(getActionRepository(), defaultDependencies);
}

export function getTrainingService(): TrainingService {
  return new TrainingService(getActionRepository(), {
    now: () => serverDependencies().session.now(),
    nextId: (prefix) => `${prefix}_${serverDependencies().uuid().slice(0, 12)}`,
  });
}

export function getTournamentService(): TournamentService {
  return new TournamentService(getActionRepository(), {
    now: () => serverDependencies().session.now(),
    nextId: (prefix, length) => `${prefix}_${serverDependencies().uuid().slice(0, length)}`,
  });
}

export function getPlayerAccountService(): PlayerAccountService {
  return new PlayerAccountService(getActionRepository(), {
    now: () => serverDependencies().session.now(),
    nextId: (prefix) => `${prefix}_${serverDependencies().uuid().replace(/-/g, "").slice(0, 16)}`,
    passwords: serverDependencies().passwords,
  });
}

/** Recovery email codes and password resets, with their limits (#352). */
export function getAccountRecovery(): AccountRecovery {
  return new AccountRecovery(getPlayerAccountService(), getActionRepository(), getLoginThrottle());
}

export function getRosterService(): RosterService {
  return new RosterService(getActionRepository(), {
    nextId: (prefix) => `${prefix}_${serverDependencies().uuid().slice(0, 10)}`,
  });
}

/** Saves a session played on one device into a group (#354). */
export function getQuickSessionService(): QuickSessionService {
  return new QuickSessionService(getActionRepository(), {
    now: () => serverDependencies().session.now(),
    nextId: (prefix) => `${prefix}_${serverDependencies().uuid().replace(/-/g, "").slice(0, 12)}`,
  });
}

export function getGroupAdminService(): GroupAdminService {
  return new GroupAdminService(getActionRepository());
}

export function getSessionAdminService(): SessionAdminService {
  return new SessionAdminService(getActionRepository(), {
    ...defaultDependencies,
    nextRecordId: (prefix) => `${prefix}_${serverDependencies().uuid().slice(0, 10)}`,
  });
}

/** A record id made from a whole random UUID. */
export const nextRecordId = (prefix: string): string => `${prefix}_${serverDependencies().uuid().replace(/-/g, "")}`;

/** Which apps a player connected (#318). */
export function getMcpConnectionService(): McpConnectionService {
  return new McpConnectionService(serverDependencies().mcpConnections(), getActionRepository(), {
    now: () => serverDependencies().session.now(),
    nextId: nextRecordId,
  });
}

/**
 * The guards below are the policy in lib/auth/group-access.ts (#226) applied to the current
 * request. Code outside this module should use getGroupAccess from ./group-access.
 */
function requestGroupAccess(groupId: string, accountId: string | null, group?: GroupRecord | null): GroupAccess {
  return new GroupAccess(
    getActionRepository(),
    groupId,
    { accountId, guestPlayerId: () => getActiveGuestPlayerId(groupId) },
    group === undefined ? {} : { group },
  );
}

/** Throws AuthorizationError unless the signed-in player hosts or organizes the group. */
export async function requireOrganizer(groupId: string): Promise<void> {
  const access = requestGroupAccess(groupId, await getActivePlayerAccountId());
  if (!(await can(access, "organize")).allowed) throw new AuthorizationError();
}

/** Throws unless the player is the host, or an organizer the group grants `permission` to. */
export async function requireGroupPermission(
  groupId: string,
  permission: OrganizerPermission,
): Promise<{ group: GroupRecord; accountId: string | null; isHost: boolean }> {
  const [group, accountId] = await Promise.all([
    getActionRepository().getGroup(groupId),
    getActivePlayerAccountId().catch(() => null),
  ]);
  if (!group) throw new Error("Group not found");
  const access = requestGroupAccess(groupId, accountId, group);
  if (!(await can(access, permission)).allowed) throw new AuthorizationError();
  return { group, accountId, isHost: await access.isHost() };
}

/** Throws unless the signed-in player hosts the group. */
export async function requireGroupHost(
  groupId: string,
): Promise<{ group: GroupRecord; accountId: string }> {
  const [accountId, group] = await Promise.all([
    requirePlayer(),
    getActionRepository().getGroup(groupId),
  ]);
  if (!group) throw new Error("Group not found");
  if (!(await can(requestGroupAccess(groupId, accountId, group), "host")).allowed) {
    throw new AuthorizationError();
  }
  return { group, accountId };
}

async function readRequestSessionToken(): Promise<string | undefined> {
  try {
    const headerStore = await headers();
    const bearer = extractBearerToken(headerStore.get("authorization"));
    if (bearer) return bearer;
  } catch {
    // headers() may be unavailable in non-request test harnesses
  }
  const cookieStore = await cookies();
  return cookieStore.get(PLAYER_SESSION_COOKIE)?.value;
}

export const getActivePlayerAccountId = cache(async (): Promise<string | null> => {
  try {
    const session = await readPlayerSession(await readRequestSessionToken());
    if (!session) return null;
    return (await isCurrentPlayerSession(session)) ? session.accountId : null;
  } catch {
    return null;
  }
});

/** Deduplicates session version lookups shared between RootLayout and page components in a single RSC render (#331). */
export const getCachedPlayerSessionVersion = cache(async (accountId: string): Promise<number | null> => {
  return getActionRepository().getPlayerSessionVersion(accountId);
});

/**
 * A signed cookie is only current while the account still exists and its session version
 * matches the cookie's (#220, #324).
 */
export async function isCurrentPlayerSession(session: PlayerSessionClaims): Promise<boolean> {
  const currentVersion = await getCachedPlayerSessionVersion(session.accountId);
  return currentVersion !== null && currentVersion === session.sessionVersion;
}

/** Deduplicates player account lookups shared between RootLayout and page components in a single RSC render. */
export const getCachedPlayerAccount = cache(async (accountId: string): Promise<PlayerAccountRecord | null> => {
  return getActionRepository().getPlayerAccount(accountId);
});

/**
 * Loads and validates the active player account in parallel (session version + account row)
 * to avoid a sequential round-trip waterfall during initial page render.
 */
export const getActivePlayerAccount = cache(async (): Promise<PlayerAccountRecord | null> => {
  try {
    const session = await readPlayerSession(await readRequestSessionToken());
    if (!session) return null;
    const [currentVersion, account] = await Promise.all([
      getCachedPlayerSessionVersion(session.accountId),
      getCachedPlayerAccount(session.accountId),
    ]);
    if (currentVersion === null || currentVersion !== session.sessionVersion) return null;
    return account;
  } catch {
    return null;
  }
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
