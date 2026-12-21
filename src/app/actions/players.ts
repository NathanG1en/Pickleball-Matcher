"use server";

import { publicErrorMessage } from "@/lib/errors/public-error";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  getActionRepository,
  getActiveOrganizerSession,
  getActivePlayerAccountId,
  requireOrganizer,
} from "@/app/actions/action-context";
import type { ActionResult } from "@/app/actions/auth";
import type {
  PlayerGender,
  PlayerRecord,
  ProfileVisibilitySettings,
  SharedGroupGuestSummary,
} from "@/lib/domain/types";
import { normalizePlayerNameKey } from "@/lib/domain/player-import";
import { replayRatings } from "@/lib/domain/rating-replay";
import { resolveProfileVisibility, type SanitizedProfileView } from "@/lib/privacy/profile-visibility";
import {
  addGuestAccountToGroupSchema,
  claimGuestProfileSchema,
  createPlayerSchema,
  deletePlayerSchema,
  getImportableGroupPlayersSchema,
  importPlayersSchema,
  linkGuestPlayerSchema,
  linkGuestToGuestAccountSchema,
  mergeGuestPlayersSchema,
  resolveGuestShareLinkSchema,
  resolveImportUsernamesSchema,
  updatePlayerSchema,
} from "@/lib/validation/group";

export interface SearchPlayerResult extends SanitizedProfileView {
  readonly alreadyInGroup: boolean;
}

const searchPlayersSchema = z.object({
  query: z.string().trim().min(2, "Search query must be at least 2 characters"),
  groupId: z.string(),
});

const visibilityLevelSchema = z.enum(["everyone", "group_members", "only_you"]);

const visibilitySettingsSchema = z.object({
  profile: visibilityLevelSchema.default("everyone"),
  activities: visibilityLevelSchema.default("everyone"),
  ratingStats: visibilityLevelSchema.default("everyone"),
  chemistry: visibilityLevelSchema.default("everyone"),
  groups: visibilityLevelSchema.default("everyone"),
});

const updatePrivacySchema = z.union([
  z.boolean().transform((isPublic) => ({
    isPublic,
    visibilitySettings: {
      profile: isPublic ? "everyone" : "only_you",
      activities: isPublic ? "everyone" : "only_you",
      ratingStats: isPublic ? "everyone" : "only_you",
      chemistry: isPublic ? "everyone" : "only_you",
      groups: isPublic ? "everyone" : "only_you",
    } as ProfileVisibilitySettings,
  })),
  z.object({
    isPublic: z.boolean().optional(),
    visibilitySettings: visibilitySettingsSchema.optional(),
  }).refine((data) => data.isPublic !== undefined || data.visibilitySettings !== undefined, {
    message: "Either isPublic or visibilitySettings must be provided",
  }).transform((data) => {
    let visibilitySettings: ProfileVisibilitySettings | undefined;
    let isPublic = data.isPublic;

    if (data.visibilitySettings) {
      visibilitySettings = data.visibilitySettings as ProfileVisibilitySettings;
      if (isPublic === undefined) {
        isPublic = visibilitySettings.profile !== "only_you";
      }
    } else if (isPublic !== undefined) {
      const level = isPublic ? "everyone" : "only_you";
      visibilitySettings = {
        profile: level,
        activities: level,
        ratingStats: level,
        chemistry: level,
        groups: level,
      };
    }

    return {
      isPublic: isPublic ?? true,
      visibilitySettings,
    };
  }),
]);

const addPlayerByAccountSchema = z.object({
  groupId: z.string(),
  accountId: z.string(),
});

export async function createPlayerAction(input: unknown): Promise<ActionResult<PlayerRecord>> {
  const parsed = createPlayerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid player data",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await requireOrganizer(parsed.data.groupId);
    const repository = getActionRepository();
    const newPlayer: PlayerRecord = {
      id: `p_${randomUUID().slice(0, 10)}`,
      groupId: parsed.data.groupId,
      name: parsed.data.name,
      gender: parsed.data.gender ?? null,
      initialRating: parsed.data.initialRating,
      rating: parsed.data.initialRating,
      ratedGamesPlayed: 0,
      active: true,
    };
    await repository.createPlayer(newPlayer);
    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/players`);
    revalidatePath("/players");
    return { ok: true, data: newPlayer };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to create player");
    return { ok: false, error: message };
  }
}

export async function updatePlayerAction(input: unknown): Promise<ActionResult> {
  const parsed = updatePlayerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid player update data",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await requireOrganizer(parsed.data.groupId);
    const repository = getActionRepository();
    const players = await repository.listPlayers(parsed.data.groupId, { includeInactive: true });
    const target = players.find((p) => p.id === parsed.data.playerId);
    if (!target) {
      return { ok: false, error: "Player not found in group" };
    }
    if (parsed.data.name !== undefined && target.accountId) {
      return { ok: false, error: "Cannot edit the name of a registered player account" };
    }
    if (parsed.data.gender !== undefined && target.accountId) {
      return { ok: false, error: "Cannot edit the gender of a registered player account" };
    }
    if (parsed.data.initialRating !== undefined) {
      if (target.accountId) {
        return { ok: false, error: "Cannot edit the starting rating of a registered player account." };
      }
      if (target.initialRatingEdited) {
        return {
          ok: false,
          error: "This guest's starting rating has already been edited once and cannot be changed again.",
        };
      }
      if (target.guestAccountId) {
        const ratedGroupCount = await repository.countGuestAccountRatedGroups(target.guestAccountId);
        if (ratedGroupCount > 1) {
          return {
            ok: false,
            error: "Starting rating cannot be edited after a guest has played rated matches in multiple groups.",
          };
        }
      }
      if (parsed.data.confirmInitialRating !== parsed.data.initialRating) {
        return { ok: false, error: "Type the new starting rating twice to confirm." };
      }
    }

    await repository.updatePlayer({
      id: parsed.data.playerId,
      groupId: parsed.data.groupId,
      name: parsed.data.name,
      gender: parsed.data.gender,
      active: parsed.data.active,
      ...(parsed.data.initialRating !== undefined
        ? {
            initialRating: parsed.data.initialRating,
            initialRatingEdited: true,
          }
        : {}),
    });

    if (parsed.data.initialRating !== undefined) {
      await replayRatings(parsed.data.groupId, repository);
    }

    try {
      revalidatePath(`/g/${parsed.data.groupId}`);
      revalidatePath(`/g/${parsed.data.groupId}/players`);
      revalidatePath("/players");
    } catch {
      // Non-request test contexts.
    }
    return { ok: true, data: undefined };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to update player");
    return { ok: false, error: message };
  }
}

export async function deletePlayerAction(input: unknown): Promise<ActionResult> {
  const parsed = deletePlayerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid player delete data",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await requireOrganizer(parsed.data.groupId);
    const repository = getActionRepository();
    await repository.deletePlayer(parsed.data.playerId, parsed.data.groupId);
    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/players`);
    revalidatePath(`/g/${parsed.data.groupId}/sessions`);
    return { ok: true, data: undefined };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to delete player");
    return { ok: false, error: message };
  }
}

async function buildSearchPlayerResults(
  repository: ReturnType<typeof getActionRepository>,
  accounts: readonly import("@/lib/domain/types").PlayerAccountRecord[],
  groupId: string,
  viewerAccountId: string | null,
): Promise<SearchPlayerResult[]> {
  const groupPlayers = await repository.listPlayers(groupId);
  const groupAccountIds = new Set(
    groupPlayers.map((p) => p.accountId).filter(Boolean) as string[],
  );

  return Promise.all(
    accounts.map(async (account) => {
      const [bestPartner, pairSynergy] = await Promise.all([
        repository.getBestPartner(account.id),
        viewerAccountId && viewerAccountId !== account.id
          ? repository.getPairSynergy(viewerAccountId, account.id)
          : Promise.resolve(null),
      ]);

      const inGroup = groupAccountIds.has(account.id);
      const sanitized = resolveProfileVisibility(
        viewerAccountId,
        account,
        {
          bestPartner,
          viewerSynergyScore: pairSynergy?.synergyScore ?? null,
        },
        {
          isGroupMember: inGroup,
        },
      );

      return {
        ...sanitized,
        alreadyInGroup: inGroup,
      };
    }),
  );
}

export async function listSuggestedPlayersForGroupAction(
  groupId: string,
): Promise<ActionResult<readonly SearchPlayerResult[]>> {
  try {
    const repository = getActionRepository();
    const viewerAccountId = await getActivePlayerAccountId();
    const accounts = await repository.listPlayerAccounts("", 30);
    const results = await buildSearchPlayerResults(repository, accounts, groupId, viewerAccountId);
    const available = results
      .filter((r) => !r.alreadyInGroup && !r.isRestricted)
      .slice(0, 15);
    return { ok: true, data: available };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to load suggested players");
    return { ok: false, error: message };
  }
}

export async function searchPlayersByUsernameAction(
  input: unknown,
): Promise<ActionResult<readonly SearchPlayerResult[]>> {
  const parsed = searchPlayersSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid search query",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const repository = getActionRepository();
    const viewerAccountId = await getActivePlayerAccountId();
    const matchingAccounts = await repository.searchPlayerAccounts(parsed.data.query, 10);
    const results = await buildSearchPlayerResults(
      repository,
      matchingAccounts,
      parsed.data.groupId,
      viewerAccountId,
    );
    return { ok: true, data: results };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to search players");
    return { ok: false, error: message };
  }
}

export async function updatePlayerPrivacyAction(
  input: unknown,
): Promise<ActionResult<void>> {
  const parsed = updatePrivacySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid privacy setting",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const accountId = await getActivePlayerAccountId();
    if (!accountId) {
      return { ok: false, error: "You must be signed in to change privacy settings." };
    }
    const repository = getActionRepository();
    const account = await repository.getPlayerAccount(accountId);
    await repository.updatePlayerPrivacy(
      accountId,
      parsed.data.isPublic,
      parsed.data.visibilitySettings,
    );
    try {
      revalidatePath("/players");
      revalidatePath("/players/find");
      if (account?.username) {
        revalidatePath(`/players/${encodeURIComponent(account.username)}`);
      }
    } catch {
      // Non-request test contexts.
    }
    return { ok: true, data: undefined };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to update privacy");
    return { ok: false, error: message };
  }
}

export async function addPlayerByAccountIdAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  const parsed = addPlayerByAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid parameters",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await requireOrganizer(parsed.data.groupId);
    const repository = getActionRepository();
    const player = await repository.addPlayerToGroup(parsed.data.accountId, parsed.data.groupId);
    if (!player) {
      return { ok: false, error: "Failed to add player to group roster." };
    }
    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/players`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true, data: player };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to add player to group");
    return { ok: false, error: message };
  }
}

export async function linkGuestPlayerAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  const parsed = linkGuestPlayerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid parameters",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const repository = getActionRepository();
    const group = await repository.getGroup(parsed.data.groupId);
    if (!group) return { ok: false, error: "Group not found." };

    const callerAccountId = await getActivePlayerAccountId();
    const isHost = Boolean(callerAccountId && group.ownerAccountId === callerAccountId);
    const isAccountOrganizer = Boolean(
      callerAccountId && (await repository.isGroupOrganizer(parsed.data.groupId, callerAccountId)),
    );
    const organizerSession = await getActiveOrganizerSession();
    const isSessionOrganizer = Boolean(
      organizerSession && organizerSession.groupId === parsed.data.groupId,
    );

    if (!isHost && !isAccountOrganizer && !isSessionOrganizer) {
      return { ok: false, error: "Only the host or a group organizer can link players." };
    }

    const groupPlayers = await repository.listPlayers(parsed.data.groupId, { includeInactive: true });
    const targetPlayer = groupPlayers.find((p) => p.id === parsed.data.playerId);
    if (!targetPlayer) {
      return { ok: false, error: "Player not found." };
    }
    if (targetPlayer.accountId) {
      return { ok: false, error: "This player is already linked to an account." };
    }
    const targetAccount = await repository.getPlayerAccount(parsed.data.targetAccountId);
    if (!targetAccount) {
      return { ok: false, error: "Player account not found." };
    }

    const linked = await repository.linkGuestPlayer(
      parsed.data.groupId,
      parsed.data.playerId,
      parsed.data.targetAccountId,
    );

    if (!linked) {
      return { ok: false, error: "Unable to link guest player to that account." };
    }

    try {
      await replayRatings(parsed.data.groupId, repository);
    } catch {
      // Replay rating fallback
    }

    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/players`);
    revalidatePath("/players");
    revalidatePath("/players/groups");

    return { ok: true, data: linked };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to link guest player");
    return { ok: false, error: message };
  }
}

export async function mergeGuestPlayersAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  const parsed = mergeGuestPlayersSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid parameters",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const repository = getActionRepository();
    const group = await repository.getGroup(parsed.data.groupId);
    if (!group) return { ok: false, error: "Group not found." };

    const callerAccountId = await getActivePlayerAccountId();
    const isHost = Boolean(callerAccountId && group.ownerAccountId === callerAccountId);
    const isAccountOrganizer = Boolean(
      callerAccountId && (await repository.isGroupOrganizer(parsed.data.groupId, callerAccountId)),
    );
    const organizerSession = await getActiveOrganizerSession();
    const isSessionOrganizer = Boolean(
      organizerSession && organizerSession.groupId === parsed.data.groupId,
    );

    if (!isHost && !isAccountOrganizer && !isSessionOrganizer) {
      return { ok: false, error: "Only the host or a group organizer can merge guest players." };
    }

    const groupPlayers = await repository.listPlayers(parsed.data.groupId, { includeInactive: true });
    const targetPlayer = groupPlayers.find((p) => p.id === parsed.data.targetPlayerId);
    if (!targetPlayer) {
      return { ok: false, error: "Target player not found." };
    }
    if (targetPlayer.accountId) {
      return { ok: false, error: "Registered account players cannot be merged as guests." };
    }

    for (const sourceId of parsed.data.sourcePlayerIds) {
      if (sourceId === targetPlayer.id) continue;
      const sourcePlayer = groupPlayers.find((p) => p.id === sourceId);
      if (!sourcePlayer) {
        return { ok: false, error: `Guest player with ID ${sourceId} not found.` };
      }
      if (sourcePlayer.accountId) {
        return { ok: false, error: "Registered account players cannot be merged as guests." };
      }
    }

    const merged = await repository.mergeGuestPlayers(
      parsed.data.groupId,
      parsed.data.targetPlayerId,
      parsed.data.sourcePlayerIds,
      parsed.data.mergedName,
    );

    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/players`);
    revalidatePath("/players");
    revalidatePath("/players/groups");

    return { ok: true, data: merged };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to merge guest players");
    return { ok: false, error: message };
  }
}

export interface ResolvedImportUsername {
  readonly username: string;
  readonly accountId: string;
  readonly name: string;
  readonly rating?: number;
  readonly gender?: PlayerGender | null;
  readonly alreadyInGroup: boolean;
  readonly isRestricted: boolean;
}

export interface ImportableGroupSummary {
  readonly id: string;
  readonly name: string;
  readonly playerCount: number;
}

export interface ImportableGroupPlayer {
  readonly sourcePlayerId: string;
  readonly accountId: string | null;
  readonly guestAccountId?: string | null;
  readonly username: string | null;
  readonly name: string;
  readonly gender: PlayerGender | null;
  readonly rating: number | null;
  readonly isRestricted: boolean;
  readonly alreadyInGroup: boolean;
}

export interface ImportPlayersResult {
  readonly addedPlayers: readonly PlayerRecord[];
  readonly addedCount: number;
  readonly skippedCount: number;
  readonly errors: readonly string[];
}

export async function resolveImportUsernamesAction(
  input: unknown,
): Promise<ActionResult<Readonly<Record<string, ResolvedImportUsername | null>>>> {
  const parsed = resolveImportUsernamesSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid username lookup request.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await requireOrganizer(parsed.data.groupId);
    const repository = getActionRepository();
    const viewerAccountId = await getActivePlayerAccountId();
    const groupPlayers = await repository.listPlayers(parsed.data.groupId);
    const groupAccountIds = new Set(
      groupPlayers.map((p) => p.accountId).filter(Boolean) as string[],
    );

    const uniqueUsernames = Array.from(
      new Set(
        parsed.data.usernames
          .map((u) => u.replace(/^@/, "").trim().toLowerCase())
          .filter(Boolean),
      ),
    );

    const resolvedEntries = await Promise.all(
      uniqueUsernames.map(async (username): Promise<readonly [string, ResolvedImportUsername | null]> => {
        const account = await repository.getPlayerAccountByUsername(username);
        if (!account) {
          return [username, null];
        }
        const alreadyInGroup = groupAccountIds.has(account.id);
        const sanitized = resolveProfileVisibility(
          viewerAccountId,
          account,
          { bestPartner: null, viewerSynergyScore: null },
          { isGroupMember: alreadyInGroup },
        );
        return [
          username,
          {
            username: account.username,
            accountId: account.id,
            name: sanitized.name,
            rating: sanitized.rating,
            gender: sanitized.isRestricted ? null : (account.gender ?? null),
            alreadyInGroup,
            isRestricted: sanitized.isRestricted,
          },
        ];
      }),
    );

    return { ok: true, data: Object.fromEntries(resolvedEntries) };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to look up usernames");
    return { ok: false, error: message };
  }
}

export async function listImportableGroupsAction(
  targetGroupId: string,
): Promise<ActionResult<readonly ImportableGroupSummary[]>> {
  try {
    await requireOrganizer(targetGroupId);
    const accountId = await getActivePlayerAccountId();
    if (!accountId) {
      return { ok: true, data: [] };
    }
    const repository = getActionRepository();
    const groups = await repository.listAccountGroups(accountId);
    const summaries: ImportableGroupSummary[] = groups
      .filter((g) => g.id !== targetGroupId)
      .map((g) => ({
        id: g.id,
        name: g.name,
        playerCount: g.playerCount,
      }));
    return { ok: true, data: summaries };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to load your groups");
    return { ok: false, error: message };
  }
}

export async function getImportableGroupPlayersAction(
  input: unknown,
): Promise<ActionResult<readonly ImportableGroupPlayer[]>> {
  const parsed = getImportableGroupPlayersSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid group selection.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await requireOrganizer(parsed.data.targetGroupId);
    const callerAccountId = await getActivePlayerAccountId();
    if (!callerAccountId) {
      return { ok: false, error: "Sign in to a player account to import from another group." };
    }

    const repository = getActionRepository();
    const [sourceGroup, sourcePlayers, targetPlayers, isSourceOrganizer] = await Promise.all([
      repository.getGroup(parsed.data.sourceGroupId),
      repository.listPlayers(parsed.data.sourceGroupId),
      repository.listPlayers(parsed.data.targetGroupId),
      repository.isGroupOrganizer(parsed.data.sourceGroupId, callerAccountId),
    ]);

    if (!sourceGroup) {
      return { ok: false, error: "Source group not found." };
    }

    const isSourceMember =
      isSourceOrganizer ||
      sourceGroup.ownerAccountId === callerAccountId ||
      sourcePlayers.some((p) => p.accountId === callerAccountId && p.active);

    if (!isSourceMember) {
      return { ok: false, error: "You can only import players from groups you belong to." };
    }

    const targetAccountIds = new Set(
      targetPlayers.map((p) => p.accountId).filter(Boolean) as string[],
    );
    const targetGuestAccountIds = new Set(
      targetPlayers.map((p) => p.guestAccountId).filter(Boolean) as string[],
    );
    const targetGuestNameKeys = new Set(
      targetPlayers.filter((p) => !p.accountId).map((p) => normalizePlayerNameKey(p.name)),
    );

    const items: ImportableGroupPlayer[] = await Promise.all(
      sourcePlayers.map(async (player) => {
        if (player.accountId) {
          const alreadyInGroup = targetAccountIds.has(player.accountId);
          const account = await repository.getPlayerAccount(player.accountId);
          if (account) {
            const sanitized = resolveProfileVisibility(
              callerAccountId,
              account,
              { bestPartner: null, viewerSynergyScore: null },
              { isGroupMember: true },
            );
            return {
              sourcePlayerId: player.id,
              accountId: player.accountId,
              username: account.username,
              name: sanitized.name || player.name,
              gender: sanitized.isRestricted ? null : (account.gender ?? null),
              rating: sanitized.isRestricted ? null : (sanitized.rating ?? player.rating),
              isRestricted: sanitized.isRestricted,
              alreadyInGroup,
            };
          }
          return {
            sourcePlayerId: player.id,
            accountId: player.accountId,
            username: player.username ?? null,
            name: player.name,
            gender: player.gender ?? null,
            rating: player.rating,
            isRestricted: false,
            alreadyInGroup,
          };
        }

        const alreadyInGroup = Boolean(
          (player.guestAccountId && targetGuestAccountIds.has(player.guestAccountId)) ||
            targetGuestNameKeys.has(normalizePlayerNameKey(player.name)),
        );
        return {
          sourcePlayerId: player.id,
          accountId: null,
          guestAccountId: player.guestAccountId ?? null,
          username: null,
          name: player.name,
          gender: player.gender ?? null,
          rating: player.rating,
          isRestricted: false,
          alreadyInGroup,
        };
      }),
    );

    return { ok: true, data: items };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to load group players");
    return { ok: false, error: message };
  }
}

export async function importPlayersAction(
  input: unknown,
): Promise<ActionResult<ImportPlayersResult>> {
  const parsed = importPlayersSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid import data.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await requireOrganizer(parsed.data.groupId);
    const repository = getActionRepository();
    const existingPlayers = await repository.listPlayers(parsed.data.groupId);

    let targetSessionId: string | null = null;
    const checkedInPlayerIds = new Set<string>();
    if (parsed.data.sessionId) {
      const session = await repository.getSession(parsed.data.sessionId);
      if (!session || session.groupId !== parsed.data.groupId) {
        return { ok: false, error: "Session not found." };
      }
      if (session.status !== "active" && session.status !== "completed") {
        return { ok: false, error: "Session is not available for importing players." };
      }
      targetSessionId = session.id;
      const existingAttendance = await repository.listAttendance(session.id);
      for (const rec of existingAttendance) {
        if (rec.leftRound === null) {
          checkedInPlayerIds.add(rec.playerId);
        }
      }
    }

    const existingAccountById = new Map<string, PlayerRecord>();
    const existingGuestAccountById = new Map<string, PlayerRecord>();
    for (const p of existingPlayers) {
      if (p.accountId) existingAccountById.set(p.accountId, p);
      if (p.guestAccountId) existingGuestAccountById.set(p.guestAccountId, p);
    }
    const existingGuestByNameKey = new Map<string, PlayerRecord>();
    for (const p of existingPlayers) {
      if (!p.accountId) {
        const key = normalizePlayerNameKey(p.name);
        if (key && !existingGuestByNameKey.has(key)) {
          existingGuestByNameKey.set(key, p);
        }
      }
    }

    const addedPlayers: PlayerRecord[] = [];
    let skippedCount = 0;
    const errors: string[] = [];

    for (const entry of parsed.data.entries) {
      if (entry.kind === "account") {
        let player = existingAccountById.get(entry.accountId) ?? null;
        if (player && !targetSessionId) {
          skippedCount += 1;
          continue;
        }
        if (!player) {
          try {
            const added = await repository.addPlayerToGroup(entry.accountId, parsed.data.groupId);
            if (added) {
              existingAccountById.set(entry.accountId, added);
              player = added;
            } else {
              skippedCount += 1;
              continue;
            }
          } catch (err) {
            errors.push(publicErrorMessage(err, "Failed to add registered player."));
            continue;
          }
        }

        if (targetSessionId) {
          if (checkedInPlayerIds.has(player.id)) {
            skippedCount += 1;
            continue;
          }
          try {
            await repository.saveAttendance({
              sessionId: targetSessionId,
              playerId: player.id,
              joinedRound: 1,
              leftRound: null,
            });
            checkedInPlayerIds.add(player.id);
            addedPlayers.push(player);
          } catch (err) {
            errors.push(publicErrorMessage(err, "Failed to check player into session."));
          }
        } else {
          addedPlayers.push(player);
        }
      } else if (entry.kind === "guest_account") {
        let player = existingGuestAccountById.get(entry.guestAccountId) ?? null;
        if (player && !targetSessionId) {
          skippedCount += 1;
          continue;
        }
        if (!player) {
          try {
            const added = await repository.addGuestAccountToGroup(
              entry.guestAccountId,
              parsed.data.groupId,
            );
            if (added) {
              existingGuestAccountById.set(entry.guestAccountId, added);
              player = added;
            } else {
              skippedCount += 1;
              continue;
            }
          } catch (err) {
            errors.push(publicErrorMessage(err, "Failed to add guest profile."));
            continue;
          }
        }

        if (targetSessionId) {
          if (checkedInPlayerIds.has(player.id)) {
            skippedCount += 1;
            continue;
          }
          try {
            await repository.saveAttendance({
              sessionId: targetSessionId,
              playerId: player.id,
              joinedRound: 1,
              leftRound: null,
            });
            checkedInPlayerIds.add(player.id);
            addedPlayers.push(player);
          } catch (err) {
            errors.push(publicErrorMessage(err, "Failed to check guest into session."));
          }
        } else {
          addedPlayers.push(player);
        }
      } else {
        const nameKey = normalizePlayerNameKey(entry.name);
        if (!nameKey) {
          skippedCount += 1;
          continue;
        }
        const existingGuest = existingGuestByNameKey.get(nameKey);
        if (existingGuest) {
          if (!targetSessionId || checkedInPlayerIds.has(existingGuest.id)) {
            skippedCount += 1;
            continue;
          }
          try {
            await repository.saveAttendance({
              sessionId: targetSessionId,
              playerId: existingGuest.id,
              joinedRound: 1,
              leftRound: null,
            });
            checkedInPlayerIds.add(existingGuest.id);
            addedPlayers.push(existingGuest);
          } catch (err) {
            errors.push(
              publicErrorMessage(err, `Failed to check in guest "${existingGuest.name}".`),
            );
          }
          continue;
        }

        const newPlayer: PlayerRecord = {
          id: `p_${randomUUID().slice(0, 10)}`,
          groupId: parsed.data.groupId,
          name: entry.name.replace(/\s+/g, " ").trim(),
          gender: entry.gender ?? null,
          initialRating: entry.initialRating,
          rating: entry.initialRating,
          ratedGamesPlayed: 0,
          active: true,
        };
        try {
          await repository.createPlayer(newPlayer);
          existingGuestByNameKey.set(nameKey, newPlayer);
          if (targetSessionId) {
            await repository.saveAttendance({
              sessionId: targetSessionId,
              playerId: newPlayer.id,
              joinedRound: 1,
              leftRound: null,
            });
            checkedInPlayerIds.add(newPlayer.id);
          }
          addedPlayers.push(newPlayer);
        } catch (err) {
          errors.push(
            publicErrorMessage(err, `Failed to add guest "${newPlayer.name}".`),
          );
        }
      }
    }

    try {
      revalidatePath(`/g/${parsed.data.groupId}`);
      revalidatePath(`/g/${parsed.data.groupId}/players`);
      if (targetSessionId) {
        revalidatePath(`/g/${parsed.data.groupId}/sessions/${targetSessionId}`);
      }
      revalidatePath("/players");
      revalidatePath("/players/groups");
    } catch {
      // Non-request test contexts.
    }

    return {
      ok: true,
      data: {
        addedPlayers,
        addedCount: addedPlayers.length,
        skippedCount,
        errors,
      },
    };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to import players");
    return { ok: false, error: message };
  }
}

function extractGuestShareToken(rawInput: string): string {
  const trimmed = rawInput.trim();
  const match = trimmed.match(/\/guests\/([A-Za-z0-9_-]+)/i);
  if (match?.[1]) {
    return match[1];
  }
  return trimmed;
}

export interface ResolvedGuestProfileSummary {
  readonly guestAccountId: string;
  readonly name: string;
  readonly gender: PlayerGender | null;
  readonly initialRating: number;
  readonly rating: number;
  readonly ratedGamesPlayed: number;
  readonly shareToken: string;
}

export async function listSharedGroupGuestsAction(
  groupId: string,
): Promise<ActionResult<readonly SharedGroupGuestSummary[]>> {
  try {
    await requireOrganizer(groupId);
    const callerAccountId = await getActivePlayerAccountId();
    if (!callerAccountId) {
      return { ok: true, data: [] };
    }
    const repository = getActionRepository();
    const guests = await repository.listSharedGroupGuests(callerAccountId, groupId);
    return { ok: true, data: guests };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to load shared guests");
    return { ok: false, error: message };
  }
}

export async function resolveGuestShareLinkAction(
  input: unknown,
): Promise<ActionResult<ResolvedGuestProfileSummary>> {
  const parsed = resolveGuestShareLinkSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Paste a valid guest profile link.",
    };
  }

  try {
    const token = extractGuestShareToken(parsed.data.input);
    const repository = getActionRepository();
    const guest = await repository.getGuestAccountByShareToken(token);
    if (!guest) {
      return { ok: false, error: "No guest profile found for that link." };
    }
    return {
      ok: true,
      data: {
        guestAccountId: guest.id,
        name: guest.name,
        gender: guest.gender ?? null,
        initialRating: guest.initialRating,
        rating: guest.rating,
        ratedGamesPlayed: guest.ratedGamesPlayed,
        shareToken: guest.shareToken,
      },
    };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to look up guest profile");
    return { ok: false, error: message };
  }
}

export async function addGuestAccountToGroupAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  const parsed = addGuestAccountToGroupSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid parameters",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await requireOrganizer(parsed.data.groupId);
    const repository = getActionRepository();
    const added = await repository.addGuestAccountToGroup(
      parsed.data.guestAccountId,
      parsed.data.groupId,
    );
    if (!added) {
      return { ok: false, error: "Guest profile not found." };
    }

    try {
      revalidatePath(`/g/${parsed.data.groupId}`);
      revalidatePath(`/g/${parsed.data.groupId}/players`);
      if (added.guestShareToken) {
        revalidatePath(`/guests/${added.guestShareToken}`);
      }
    } catch {
      // Non-request test contexts.
    }

    return { ok: true, data: added };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to add guest profile");
    return { ok: false, error: message };
  }
}

export async function linkGuestToGuestAccountAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  const parsed = linkGuestToGuestAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid parameters",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await requireOrganizer(parsed.data.groupId);
    const repository = getActionRepository();
    const groupPlayers = await repository.listPlayers(parsed.data.groupId, { includeInactive: true });
    const sourcePlayer = groupPlayers.find((p) => p.id === parsed.data.playerId);
    if (!sourcePlayer) {
      return { ok: false, error: "Guest player not found." };
    }
    if (sourcePlayer.accountId) {
      return { ok: false, error: "This player is already linked to a claimed account." };
    }
    if (sourcePlayer.guestAccountId === parsed.data.targetGuestAccountId) {
      return { ok: false, error: "These players already share the same guest profile." };
    }

    const affectedGroupIds = new Set([parsed.data.groupId]);
    const guestAccountIds = [sourcePlayer.guestAccountId, parsed.data.targetGuestAccountId].filter(
      (id): id is string => Boolean(id),
    );
    for (const guestAccountId of new Set(guestAccountIds)) {
      const groups = await repository.listGuestAccountGroups(guestAccountId);
      for (const group of groups) affectedGroupIds.add(group.groupId);
    }

    const linked = await repository.linkGuestToGuestAccount(
      parsed.data.groupId,
      parsed.data.playerId,
      parsed.data.targetGuestAccountId,
      parsed.data.startingRatingSource
        ? { startingRatingSource: parsed.data.startingRatingSource }
        : undefined,
    );
    if (!linked) {
      return { ok: false, error: "Unable to link to that guest profile." };
    }

    try {
      for (const groupId of affectedGroupIds) {
        revalidatePath(`/g/${groupId}`);
        revalidatePath(`/g/${groupId}/players`);
      }
      if (linked.guestShareToken) {
        revalidatePath(`/guests/${linked.guestShareToken}`);
      }
    } catch {
      // Non-request test contexts.
    }

    return { ok: true, data: linked };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to link guest profiles");
    return { ok: false, error: message };
  }
}

export async function claimGuestProfileAction(
  input: unknown,
): Promise<ActionResult<{ username: string; mergedGroupCount: number }>> {
  const parsed = claimGuestProfileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid guest profile link.",
    };
  }

  try {
    const callerAccountId = await getActivePlayerAccountId();
    if (!callerAccountId) {
      return { ok: false, error: "Sign in or create an account to claim this guest profile." };
    }

    const repository = getActionRepository();
    const guest = await repository.getGuestAccountByShareToken(parsed.data.shareToken);
    if (!guest) {
      return { ok: false, error: "This guest profile has already been claimed or no longer exists." };
    }

    const result = await repository.claimGuestAccount(guest.id, callerAccountId);
    if (!result) {
      return { ok: false, error: "Unable to claim this guest profile." };
    }

    try {
      for (const groupId of result.mergedGroupIds) {
        revalidatePath(`/g/${groupId}`);
        revalidatePath(`/g/${groupId}/players`);
      }
      revalidatePath(`/guests/${parsed.data.shareToken}`);
      revalidatePath("/players");
      revalidatePath("/players/groups");
      revalidatePath(`/players/${result.username}`);
    } catch {
      // Non-request test contexts.
    }

    return {
      ok: true,
      data: {
        username: result.username,
        mergedGroupCount: result.mergedGroupIds.length,
      },
    };
  } catch (err) {
    const message = publicErrorMessage(err, "Failed to claim guest profile");
    return { ok: false, error: message };
  }
}


