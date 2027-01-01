import { normalizePlayerNameKey, type ParsedImportRow } from "@/lib/domain/player-import";
import { eloToDupr } from "@/lib/domain/rating-display";
import type { PlayerGender, PlayerRecord } from "@/lib/domain/types";

/**
 * The import panel's preview (#291): each pasted or uploaded row checked against the roster,
 * the session and the rest of the list, before anyone is added.
 */

export interface ImportPreviewRow {
  readonly id: string;
  readonly kind: "account" | "guest";
  readonly accountId: string | null;
  readonly username: string | null;
  readonly name: string;
  readonly rating: number;
  readonly gender: PlayerGender | null;
  readonly isRestricted: boolean;
  readonly status: "ready" | "already_in_roster" | "duplicate_in_list" | "invalid";
  readonly statusMessage: string | null;
  readonly existingGroupMatch?: boolean;
  readonly reusesExistingGuest?: boolean;
  readonly selected: boolean;
}

/** An @username the server found, with whether that account is in the group already. */
export interface ResolvedImportAccount {
  readonly username: string;
  readonly accountId: string;
  readonly name: string;
  readonly rating?: number;
  readonly gender?: PlayerGender | null;
  readonly alreadyInGroup: boolean;
  readonly isRestricted: boolean;
}

/** Who is on the roster and in the session already, looked up by account and by guest name. */
export interface ImportRosterIndex {
  readonly existingAccountIds: ReadonlySet<string>;
  readonly existingGuestByNameKey: ReadonlyMap<string, PlayerRecord>;
  readonly existingMemberByNameKey: ReadonlyMap<string, PlayerRecord>;
  readonly sessionAccountIds: ReadonlySet<string>;
  readonly sessionGuestNameKeys: ReadonlySet<string>;
}

export function buildImportRosterIndex(
  existingPlayers: readonly PlayerRecord[],
  sessionPlayerIds?: ReadonlySet<string>,
): ImportRosterIndex {
  const existingAccountIds = new Set(existingPlayers.map((p) => p.accountId).filter(Boolean) as string[]);
  const existingGuestByNameKey = new Map<string, PlayerRecord>();
  const existingMemberByNameKey = new Map<string, PlayerRecord>();
  const sessionAccountIds = new Set<string>();
  const sessionGuestNameKeys = new Set<string>();
  for (const p of existingPlayers) {
    const key = normalizePlayerNameKey(p.name);
    const byName = p.accountId ? existingMemberByNameKey : existingGuestByNameKey;
    if (key && !byName.has(key)) byName.set(key, p);
    if (sessionPlayerIds?.has(p.id)) {
      if (p.accountId) sessionAccountIds.add(p.accountId);
      else if (key) sessionGuestNameKeys.add(key);
    }
  }
  return { existingAccountIds, existingGuestByNameKey, existingMemberByNameKey, sessionAccountIds, sessionGuestNameKeys };
}

/** Whether a player from another group is already here: in the group, or for a session import, in the session. */
export function isAlreadyImported(
  player: { readonly accountId: string | null; readonly name: string; readonly alreadyInGroup: boolean },
  index: ImportRosterIndex,
  isSessionImport: boolean,
): boolean {
  if (!isSessionImport) return player.alreadyInGroup;
  if (player.accountId) return index.sessionAccountIds.has(player.accountId);
  return index.sessionGuestNameKeys.has(normalizePlayerNameKey(player.name));
}

export interface ImportPreviewContext {
  readonly index: ImportRosterIndex;
  readonly isSessionImport: boolean;
  /** Ratings and genders for rows that give none. */
  readonly fallbackRating: number;
  readonly fallbackGender: PlayerGender | null;
}

/** The preview rows for parsed lines, given the accounts their @usernames resolved to. */
export function buildImportPreviewRows(
  parsedRows: readonly ParsedImportRow[],
  resolvedMap: Readonly<Record<string, ResolvedImportAccount | null>>,
  { index, isSessionImport, fallbackRating, fallbackGender }: ImportPreviewContext,
): ImportPreviewRow[] {
  const seenAccountIds = new Set<string>();
  const seenGuestKeys = new Set<string>();

  return parsedRows.map((row): ImportPreviewRow => {
    if (row.error) {
      return {
        id: row.id,
        kind: "guest",
        accountId: null,
        username: row.username,
        name: row.name || (row.username ? `@${row.username}` : row.rawLine),
        rating: row.rating ?? fallbackRating,
        gender: row.gender ?? fallbackGender,
        isRestricted: false,
        status: "invalid",
        statusMessage: row.error,
        selected: false,
      };
    }

    if (row.username) {
      const resolved = resolvedMap[row.username.toLowerCase()];
      if (!resolved) {
        return {
          id: row.id,
          kind: "account",
          accountId: null,
          username: row.username,
          name: row.name || `@${row.username}`,
          rating: row.rating ?? fallbackRating,
          gender: row.gender ?? fallbackGender,
          isRestricted: false,
          status: "invalid",
          statusMessage: `Account @${row.username} not found`,
          selected: false,
        };
      }

      const inGroup = resolved.alreadyInGroup || index.existingAccountIds.has(resolved.accountId);
      const accountRow = {
        id: row.id,
        kind: "account" as const,
        accountId: resolved.accountId,
        username: resolved.username,
        name: resolved.name || `@${resolved.username}`,
        rating: resolved.rating !== undefined ? eloToDupr(resolved.rating) : fallbackRating,
        gender: resolved.gender ?? null,
        isRestricted: resolved.isRestricted,
      };
      if (isSessionImport) {
        if (index.sessionAccountIds.has(resolved.accountId)) {
          return { ...accountRow, status: "already_in_roster", statusMessage: "Already in session", selected: false };
        }
      } else if (inGroup) {
        return { ...accountRow, status: "already_in_roster", statusMessage: "Already on roster", selected: false };
      }

      if (seenAccountIds.has(resolved.accountId)) {
        return { ...accountRow, status: "duplicate_in_list", statusMessage: "Duplicate in list", selected: false };
      }

      seenAccountIds.add(resolved.accountId);
      return {
        ...accountRow,
        status: "ready",
        statusMessage: isSessionImport && inGroup ? "In group · will check in" : null,
        existingGroupMatch: isSessionImport && inGroup,
        selected: true,
      };
    }

    const nameKey = normalizePlayerNameKey(row.name);
    const existingGuest = index.existingGuestByNameKey.get(nameKey);
    const existingMember = index.existingMemberByNameKey.get(nameKey);
    const guestRow = {
      id: row.id,
      kind: "guest" as const,
      accountId: null,
      username: null,
      name: row.name,
      rating: row.rating ?? fallbackRating,
      gender: row.gender ?? fallbackGender,
      isRestricted: false,
    };

    if (seenGuestKeys.has(nameKey)) {
      return { ...guestRow, status: "duplicate_in_list", statusMessage: "Duplicate in list", selected: false };
    }

    if (existingGuest) {
      if (isSessionImport) {
        // The guest is checked in as the roster entry they already have.
        const reusedGuest = {
          ...guestRow,
          name: existingGuest.name,
          rating: eloToDupr(existingGuest.rating),
          gender: existingGuest.gender ?? null,
          existingGroupMatch: true,
          reusesExistingGuest: true,
        };
        if (index.sessionGuestNameKeys.has(nameKey)) {
          return { ...reusedGuest, status: "already_in_roster", statusMessage: "Already in session", selected: false };
        }
        seenGuestKeys.add(nameKey);
        return { ...reusedGuest, status: "ready", statusMessage: "Guest already in group · will check in", selected: true };
      }

      return {
        ...guestRow,
        status: "already_in_roster",
        statusMessage: "Guest already in group",
        existingGroupMatch: true,
        selected: false,
      };
    }

    seenGuestKeys.add(nameKey);
    return {
      ...guestRow,
      status: "ready",
      statusMessage: existingMember ? "Same name as group member" : null,
      existingGroupMatch: Boolean(existingMember),
      selected: true,
    };
  });
}

/** The summary shown after an import, for the roster or a session. */
export function formatImportResultMessage(addedCount: number, skippedCount: number, isSessionImport: boolean): string {
  if (addedCount === 0) {
    return isSessionImport
      ? "All selected players are already in this session."
      : "All selected players are already on the roster.";
  }
  const label = addedCount === 1 ? "player" : "players";
  if (skippedCount > 0) {
    return isSessionImport
      ? `Added ${addedCount} ${label} to session (${skippedCount} skipped).`
      : `Imported ${addedCount} ${label} (${skippedCount} skipped).`;
  }
  return isSessionImport
    ? `Added ${addedCount} ${label} to session.`
    : `Imported ${addedCount} ${label}.`;
}
