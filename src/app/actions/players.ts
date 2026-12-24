"use server";

import { getGroupAccess } from "@/app/actions/group-access";
import { guardAction, runAction } from "@/app/actions/action-result";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  getActivePlayerAccountId,
  getPlayerAccountService,
  getRosterService,
  requireOrganizer,
} from "@/app/actions/action-context";
import type { ActionResult } from "@/app/actions/action-result";
import type {
  PlayerRecord,
  ProfileVisibilitySettings,
  SharedGroupGuestSummary,
} from "@/lib/domain/types";
import type {
  ImportableGroupPlayer,
  ImportableGroupSummary,
  ImportPlayersResult,
  ResolvedGuestProfileSummary,
  ResolvedImportUsername,
  SearchPlayerResult,
} from "@/lib/domain/roster-service";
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

// The roster rules live in lib/domain/roster-service.ts (#288), and the guest identity rules
// it calls in guest-identity-service.ts (#224). These actions parse input, check organizer
// access and refresh pages; a service refusal throws DomainError and runAction shows it (#289).

export type {
  ImportableGroupPlayer,
  ImportableGroupSummary,
  ImportPlayersResult,
  ResolvedGuestProfileSummary,
  ResolvedImportUsername,
  SearchPlayerResult,
};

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

function revalidateRoster(groupId: string, ...more: readonly string[]): void {
  try {
    revalidatePath(`/g/${groupId}`);
    revalidatePath(`/g/${groupId}/players`);
    for (const path of more) revalidatePath(path);
  } catch {
    // Non-request test contexts.
  }
}

export async function createPlayerAction(input: unknown): Promise<ActionResult<PlayerRecord>> {
  return runAction(input, {
    schema: createPlayerSchema,
    invalid: { message: "Invalid player data", fieldErrors: true },
    fallback: "Failed to create player",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    const player = await getRosterService().createGuest(values.groupId, values);
    revalidateRoster(values.groupId, "/players");
    return { ok: true, data: player };
  });
}

export async function updatePlayerAction(input: unknown): Promise<ActionResult> {
  return runAction(input, {
    schema: updatePlayerSchema,
    invalid: { message: "Invalid player update data", fieldErrors: true },
    fallback: "Failed to update player",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    await getRosterService().updatePlayer(values);
    revalidateRoster(values.groupId, "/players");
    return { ok: true, data: undefined };
  });
}

export async function deletePlayerAction(input: unknown): Promise<ActionResult> {
  return runAction(input, {
    schema: deletePlayerSchema,
    invalid: { message: "Invalid player delete data", fieldErrors: true },
    fallback: "Failed to delete player",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    await getRosterService().deletePlayer(values.groupId, values.playerId);
    revalidateRoster(values.groupId, `/g/${values.groupId}/sessions`);
    return { ok: true, data: undefined };
  });
}

export async function listSuggestedPlayersForGroupAction(
  groupId: string,
): Promise<ActionResult<readonly SearchPlayerResult[]>> {
  return guardAction({ fallback: "Failed to load suggested players" }, async () => {
    const data = await getRosterService().suggestAccounts(groupId, await getActivePlayerAccountId());
    return { ok: true, data };
  });
}

export async function searchPlayersByUsernameAction(
  input: unknown,
): Promise<ActionResult<readonly SearchPlayerResult[]>> {
  return runAction(input, {
    schema: searchPlayersSchema,
    invalid: { message: "Invalid search query", fieldErrors: true },
    fallback: "Failed to search players",
  }, async (values) => {
    const data = await getRosterService().searchAccounts(values.groupId, await getActivePlayerAccountId(), values.query);
    return { ok: true, data };
  });
}

export async function updatePlayerPrivacyAction(
  input: unknown,
): Promise<ActionResult<void>> {
  return runAction(input, {
    schema: updatePrivacySchema,
    invalid: { message: "Invalid privacy setting", fieldErrors: true },
    fallback: "Failed to update privacy",
  }, async (values) => {
    const account = await getPlayerAccountService().updatePrivacy(
      await getActivePlayerAccountId(),
      values.isPublic,
      values.visibilitySettings,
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
  });
}

export async function addPlayerByAccountIdAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  return runAction(input, {
    schema: addPlayerByAccountSchema,
    invalid: { message: "Invalid parameters", fieldErrors: true },
    fallback: "Failed to add player to group",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    const player = await getRosterService().addAccount(values.groupId, values.accountId);
    revalidateRoster(values.groupId, "/players", "/players/groups");
    return { ok: true, data: player };
  });
}

export async function linkGuestPlayerAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  return runAction(input, {
    schema: linkGuestPlayerSchema,
    invalid: { message: "Invalid parameters", fieldErrors: true },
    fallback: "Failed to link guest player",
  }, async (values) => {
    const access = await getGroupAccess(values.groupId);
    const linked = await getRosterService().linkGuestToAccount(access, values.playerId, values.targetAccountId);
    revalidateRoster(values.groupId, "/players", "/players/groups");
    return { ok: true, data: linked };
  });
}

export async function mergeGuestPlayersAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  return runAction(input, {
    schema: mergeGuestPlayersSchema,
    invalid: { firstIssue: "Invalid parameters", fieldErrors: true },
    fallback: "Failed to merge guest players",
  }, async (values) => {
    const access = await getGroupAccess(values.groupId);
    const merged = await getRosterService().mergeGuests(access, values.targetPlayerId, values.sourcePlayerIds, values.mergedName);
    revalidateRoster(values.groupId, "/players", "/players/groups");
    return { ok: true, data: merged };
  });
}

export async function resolveImportUsernamesAction(
  input: unknown,
): Promise<ActionResult<Readonly<Record<string, ResolvedImportUsername | null>>>> {
  return runAction(input, {
    schema: resolveImportUsernamesSchema,
    invalid: { message: "Invalid username lookup request.", fieldErrors: true },
    fallback: "Failed to look up usernames",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    const data = await getRosterService().resolveImportUsernames(values.groupId, await getActivePlayerAccountId(), values.usernames);
    return { ok: true, data };
  });
}

export async function listImportableGroupsAction(
  targetGroupId: string,
): Promise<ActionResult<readonly ImportableGroupSummary[]>> {
  return guardAction({ fallback: "Failed to load your groups" }, async () => {
    await requireOrganizer(targetGroupId);
    const data = await getRosterService().importableGroups(targetGroupId, await getActivePlayerAccountId());
    return { ok: true, data };
  });
}

export async function getImportableGroupPlayersAction(
  input: unknown,
): Promise<ActionResult<readonly ImportableGroupPlayer[]>> {
  return runAction(input, {
    schema: getImportableGroupPlayersSchema,
    invalid: { message: "Invalid group selection.", fieldErrors: true },
    fallback: "Failed to load group players",
  }, async (values) => {
    await requireOrganizer(values.targetGroupId);
    const source = await getGroupAccess(values.sourceGroupId, { accountId: await getActivePlayerAccountId() });
    const data = await getRosterService().importableGroupPlayers(source, values.targetGroupId);
    return { ok: true, data };
  });
}

export async function importPlayersAction(
  input: unknown,
): Promise<ActionResult<ImportPlayersResult>> {
  return runAction(input, {
    schema: importPlayersSchema,
    invalid: { firstIssue: "Invalid import data.", fieldErrors: true },
    fallback: "Failed to import players",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    const { sessionId, ...result } = await getRosterService().importPlayers(values.groupId, values.sessionId, values.entries, await getActivePlayerAccountId());
    revalidateRoster(
      values.groupId,
      ...(sessionId ? [`/g/${values.groupId}/sessions/${sessionId}`] : []),
      "/players",
      "/players/groups",
    );
    return { ok: true, data: result };
  });
}

export async function listSharedGroupGuestsAction(
  groupId: string,
): Promise<ActionResult<readonly SharedGroupGuestSummary[]>> {
  return guardAction({ fallback: "Failed to load shared guests" }, async () => {
    await requireOrganizer(groupId);
    const data = await getRosterService().sharedGroupGuests(groupId, await getActivePlayerAccountId());
    return { ok: true, data };
  });
}

export async function resolveGuestShareLinkAction(
  input: unknown,
): Promise<ActionResult<ResolvedGuestProfileSummary>> {
  return runAction(input, {
    schema: resolveGuestShareLinkSchema,
    invalid: { firstIssue: "Paste a valid guest profile link." },
    fallback: "Failed to look up guest profile",
  }, async (values) => {
    return { ok: true, data: await getRosterService().resolveGuestShareLink(values.input) };
  });
}

export async function addGuestAccountToGroupAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  return runAction(input, {
    schema: addGuestAccountToGroupSchema,
    invalid: { message: "Invalid parameters", fieldErrors: true },
    fallback: "Failed to add guest profile",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    const added = await getRosterService().addGuestProfile(values.groupId, values.guestAccountId, {
      accountId: await getActivePlayerAccountId(),
      shareToken: values.shareToken,
    });
    revalidateRoster(values.groupId, ...(added.guestShareToken ? [`/guests/${added.guestShareToken}`] : []));
    return { ok: true, data: added };
  });
}

export async function linkGuestToGuestAccountAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  return runAction(input, {
    schema: linkGuestToGuestAccountSchema,
    invalid: { message: "Invalid parameters", fieldErrors: true },
    fallback: "Failed to link guest profiles",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    const { player, affectedGroupIds } = await getRosterService().linkGuestProfiles(
      values.groupId,
      values.playerId,
      values.targetGuestAccountId,
      await getActivePlayerAccountId(),
      values.startingRatingSource,
    );
    try {
      for (const groupId of affectedGroupIds) {
        revalidatePath(`/g/${groupId}`);
        revalidatePath(`/g/${groupId}/players`);
      }
      if (player.guestShareToken) {
        revalidatePath(`/guests/${player.guestShareToken}`);
      }
    } catch {
      // Non-request test contexts.
    }
    return { ok: true, data: player };
  });
}

export async function claimGuestProfileAction(
  input: unknown,
): Promise<ActionResult<{ username: string; mergedGroupCount: number }>> {
  return runAction(input, {
    schema: claimGuestProfileSchema,
    invalid: { firstIssue: "Invalid guest profile link." },
    fallback: "Failed to claim guest profile",
  }, async (values) => {
    const result = await getRosterService().claimGuestProfile(await getActivePlayerAccountId(), values.shareToken);
    try {
      for (const groupId of result.mergedGroupIds) {
        revalidatePath(`/g/${groupId}`);
        revalidatePath(`/g/${groupId}/players`);
      }
      revalidatePath(`/guests/${values.shareToken}`);
      revalidatePath(`/guests/${values.shareToken}/claim`);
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
  });
}
