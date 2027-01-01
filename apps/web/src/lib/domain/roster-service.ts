import type { z } from "zod";

import { can, type GroupAccess } from "@/lib/auth/group-access";
import { invalid, notAllowed, notFound } from "@/lib/domain/errors";
import { GuestIdentityService, type GuestIdentitySteps } from "@/lib/domain/guest-identity-service";
import { normalizePlayerNameKey } from "@/lib/domain/player-import";
import { replayRatings } from "@/lib/domain/rating-replay";
import type { GroupRepository, IdentityRepository, PlayRepository, Transactional } from "@/lib/domain/repositories";
import type {
  NewRosterEntry,
  PlayerAccountRecord,
  PlayerGender,
  PlayerRecord,
  SharedGroupGuestSummary,
} from "@/lib/domain/types";
import { publicErrorMessage } from "@/lib/errors/public-error";
import { resolveProfileVisibility, type SanitizedProfileView } from "@/lib/privacy/profile-visibility";
import type { importPlayersSchema } from "@/lib/validation/group";

/**
 * Group roster use cases (#288): adding, editing and removing players, importing them from
 * usernames, other groups or guest profiles, the lookups those screens make, and the checks
 * around linking and merging guests. The guest identity rules themselves stay in
 * GuestIdentityService (#224); this service checks the request and then calls it.
 *
 * The caller has already checked organizer access where an action needs it (requireOrganizer);
 * methods that take a GroupAccess check it themselves, with their own messages.
 * Refusals throw DomainError (#289) with the messages the actions have always shown.
 */

export interface RosterServiceDependencies {
  /** A new record id that starts with `prefix`, such as `p_…`. */
  nextId(prefix: string): string;
}

export interface SearchPlayerResult extends SanitizedProfileView {
  readonly alreadyInGroup: boolean;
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

export interface ResolvedGuestProfileSummary {
  readonly guestAccountId: string;
  readonly name: string;
  readonly gender: PlayerGender | null;
  readonly initialRating: number;
  readonly rating: number;
  readonly ratedGamesPlayed: number;
  readonly shareToken: string;
}

/** Who wants to use a guest profile, and the share link they hold for it, if any. */
export interface GuestProfileCaller {
  readonly accountId: string | null;
  readonly shareToken?: string;
}

export type ImportEntry = z.output<typeof importPlayersSchema>["entries"][number];

export interface PlayerUpdate {
  readonly groupId: string;
  readonly playerId: string;
  readonly name?: string;
  readonly gender?: PlayerGender | null;
  readonly active?: boolean;
  readonly initialRating?: number;
  readonly confirmInitialRating?: number;
}

/** Accepts a guest profile link or its bare token. */
function guestShareToken(rawInput: string): string {
  const trimmed = rawInput.trim();
  return trimmed.match(/\/guests\/([A-Za-z0-9_-]+)/i)?.[1] ?? trimmed;
}

/** What roster changes use (#290): the guest rules, roster writes, account lookups and attendance. */
export type RosterServiceRepository = Transactional<
  GuestIdentitySteps &
    Pick<
      GroupRepository,
      | "listPlayers"
      | "createPlayer"
      | "updatePlayer"
      | "deletePlayer"
      | "setStartingRating"
      | "addPlayerToGroup"
      | "addGuestAccountToGroup"
      | "listAccountGroups"
      | "listGuestAccountGroups"
      | "listSharedGroupGuests"
      | "getGuestAccountByShareToken"
      | "countGuestAccountRatedGroups"
    > &
    Pick<IdentityRepository, "getPlayerAccount" | "getPlayerAccountByUsername" | "searchPlayerAccounts" | "listPlayerAccounts"> &
    Pick<PlayRepository, "getSession" | "listAttendance" | "saveAttendance">
>;

export class RosterService {
  constructor(
    private readonly repository: RosterServiceRepository,
    private readonly dependencies: RosterServiceDependencies,
  ) {}

  private guests(): GuestIdentityService {
    return new GuestIdentityService(this.repository);
  }

  private async rosterPlayer(groupId: string, playerId: string): Promise<PlayerRecord | undefined> {
    const players = await this.repository.listPlayers(groupId, { includeInactive: true });
    return players.find((p) => p.id === playerId);
  }

  /** Refuses a caller who isn't the host or an organizer, after checking the group exists. */
  private async requireOrganizing(access: GroupAccess, refused: string): Promise<void> {
    if (!(await access.group())) notFound("Group not found.");
    if (!(await can(access, "organize")).allowed) notAllowed(refused);
  }

  /** Adds a guest player with a starting rating. */
  async createGuest(groupId: string, values: { readonly name: string; readonly gender?: PlayerGender | null; readonly initialRating: number }): Promise<PlayerRecord> {
    const entry: NewRosterEntry = {
      id: this.dependencies.nextId("p"),
      groupId,
      name: values.name,
      gender: values.gender ?? null,
      active: true,
    };
    await this.repository.createPlayer(entry, { initialRating: values.initialRating });
    return { ...entry, initialRating: values.initialRating, rating: values.initialRating, ratedGamesPlayed: 0 };
  }

  /**
   * Edits a roster row. Registered players' names, genders and starting ratings are theirs;
   * a guest's starting rating changes once, confirmed twice, and then ratings replay in one transaction (#328).
   */
  async updatePlayer(values: PlayerUpdate): Promise<void> {
    await this.repository.transaction(async (transaction) => {
      if (values.initialRating !== undefined) {
        await transaction.lockSynergyState();
      }
      const target = (await transaction.listPlayers(values.groupId, { includeInactive: true }))
        .find((p) => p.id === values.playerId);
      if (!target) notFound("Player not found in group");
      if (values.name !== undefined && target.accountId) invalid("Cannot edit the name of a registered player account");
      if (values.gender !== undefined && target.accountId) invalid("Cannot edit the gender of a registered player account");
      if (values.initialRating !== undefined) {
        if (target.accountId) invalid("Cannot edit the starting rating of a registered player account.");
        if (target.initialRatingEdited) {
          invalid("This guest's starting rating has already been edited once and cannot be changed again.");
        }
        if (target.guestAccountId && (await transaction.countGuestAccountRatedGroups(target.guestAccountId)) > 1) {
          invalid("Starting rating cannot be edited after a guest has played rated matches in multiple groups.");
        }
        if (values.confirmInitialRating !== values.initialRating) invalid("Type the new starting rating twice to confirm.");
      }

      await transaction.updatePlayer({
        id: values.playerId,
        groupId: values.groupId,
        name: values.name,
        gender: values.gender,
        active: values.active,
        ...(values.initialRating !== undefined ? { initialRatingEdited: true } : {}),
      });
      if (values.initialRating !== undefined) {
        await transaction.setStartingRating(values.groupId, values.playerId, values.initialRating);
        await replayRatings(values.groupId, transaction);
      }
    });
  }

  async deletePlayer(groupId: string, playerId: string): Promise<void> {
    await this.repository.deletePlayer(playerId, groupId);
  }

  async addAccount(groupId: string, accountId: string): Promise<PlayerRecord> {
    return (await this.repository.addPlayerToGroup(accountId, groupId)) ?? invalid("Failed to add player to group roster.");
  }

  /**
   * Refuses a guest profile the caller has no claim to. Guest ids appear on every roster, and
   * having a guest on your group shows you its share link, so an id alone isn't enough: the
   * caller must organize a group the guest is on, or hold the guest's share link.
   */
  private async requireGuestProfileAccess(guestAccountId: string, caller: GuestProfileCaller): Promise<void> {
    if (caller.shareToken) {
      const shared = await this.repository.getGuestAccountByShareToken(caller.shareToken);
      if (shared?.id === guestAccountId) return;
    }
    if (caller.accountId) {
      const [mine, theirs] = await Promise.all([
        this.repository.listAccountGroups(caller.accountId),
        this.repository.listGuestAccountGroups(guestAccountId),
      ]);
      const organized = new Set(mine.filter((g) => g.isHost || g.isOrganizer).map((g) => g.id));
      if (theirs.some((g) => organized.has(g.groupId))) return;
    }
    notAllowed("Ask an organizer of this guest's group for their share link first.");
  }

  async addGuestProfile(groupId: string, guestAccountId: string, caller: GuestProfileCaller): Promise<PlayerRecord> {
    await this.requireGuestProfileAccess(guestAccountId, caller);
    return (await this.repository.addGuestAccountToGroup(guestAccountId, groupId)) ?? notFound("Guest profile not found.");
  }

  /** Players whose profiles the viewer may see, marked when they're already in the group. */
  async searchAccounts(access: GroupAccess, query: string): Promise<SearchPlayerResult[]> {
    const roster = await this.authorizedSearchRoster(access);
    return this.searchResults(await this.repository.searchPlayerAccounts(query, 10), roster, access.accountId);
  }

  /** Up to 15 visible players who aren't in the group yet. */
  async suggestAccounts(access: GroupAccess): Promise<SearchPlayerResult[]> {
    const roster = await this.authorizedSearchRoster(access);
    const results = await this.searchResults(await this.repository.listPlayerAccounts("", 30), roster, access.accountId);
    return results.filter((r) => !r.alreadyInGroup && !r.isRestricted).slice(0, 15);
  }

  /** Private groups never reveal membership (`alreadyInGroup`) to outsiders (#324). */
  private async authorizedSearchRoster(access: GroupAccess): Promise<readonly PlayerRecord[]> {
    const group = await access.group();
    if (!group) notFound("Group not found.");
    if (!group.isPublic && !(await can(access, "belong")).allowed) {
      notAllowed("You don't have access to this group.");
    }
    return (await access.roster()).filter((p) => p.active);
  }

  private async searchResults(
    accounts: readonly PlayerAccountRecord[],
    roster: readonly PlayerRecord[],
    viewerAccountId: string | null,
  ): Promise<SearchPlayerResult[]> {
    const groupAccountIds = new Set(roster.map((p) => p.accountId).filter(Boolean));
    // "Group members" details need both people in the group: the player and the viewer.
    const viewerInGroup = Boolean(viewerAccountId && groupAccountIds.has(viewerAccountId));
    return Promise.all(
      accounts.map(async (account) => {
        const [bestPartner, pairSynergy] = await Promise.all([
          this.repository.getBestPartner(account.id),
          viewerAccountId && viewerAccountId !== account.id
            ? this.repository.getPairSynergy(viewerAccountId, account.id)
            : Promise.resolve(null),
        ]);
        const inGroup = groupAccountIds.has(account.id);
        const sanitized = resolveProfileVisibility(
          viewerAccountId,
          account,
          { bestPartner, viewerSynergyScore: pairSynergy?.synergyScore ?? null },
          { isGroupMember: inGroup && viewerInGroup },
        );
        return { ...sanitized, alreadyInGroup: inGroup };
      }),
    );
  }

  /** Looks up pasted usernames (with or without @); unknown ones map to null. */
  async resolveImportUsernames(
    groupId: string,
    viewerAccountId: string | null,
    usernames: readonly string[],
  ): Promise<Record<string, ResolvedImportUsername | null>> {
    const groupAccountIds = new Set((await this.repository.listPlayers(groupId)).map((p) => p.accountId).filter(Boolean));
    const viewerInGroup = Boolean(viewerAccountId && groupAccountIds.has(viewerAccountId));
    const unique = Array.from(new Set(usernames.map((u) => u.replace(/^@/, "").trim().toLowerCase()).filter(Boolean)));
    const entries = await Promise.all(
      unique.map(async (username): Promise<readonly [string, ResolvedImportUsername | null]> => {
        const account = await this.repository.getPlayerAccountByUsername(username);
        if (!account) return [username, null];
        const alreadyInGroup = groupAccountIds.has(account.id);
        const sanitized = resolveProfileVisibility(
          viewerAccountId,
          account,
          { bestPartner: null, viewerSynergyScore: null },
          { isGroupMember: alreadyInGroup && viewerInGroup },
        );
        return [username, {
          username: account.username,
          accountId: account.id,
          name: sanitized.name,
          rating: sanitized.rating,
          gender: sanitized.isRestricted ? null : (account.gender ?? null),
          alreadyInGroup,
          isRestricted: sanitized.isRestricted,
        }];
      }),
    );
    return Object.fromEntries(entries);
  }

  /** The caller's other groups, to import players from. */
  async importableGroups(targetGroupId: string, accountId: string | null): Promise<ImportableGroupSummary[]> {
    if (!accountId) return [];
    const groups = await this.repository.listAccountGroups(accountId);
    return groups.filter((g) => g.id !== targetGroupId).map((g) => ({ id: g.id, name: g.name, playerCount: g.playerCount }));
  }

  /**
   * The players of another group the caller belongs to, each marked when the target group
   * already has them (the same account, guest profile or guest name). Only the source group's
   * organizers can carry a guest's shared profile over; members import guests as new guests.
   */
  async importableGroupPlayers(
    source: GroupAccess,
    targetGroupId: string,
  ): Promise<ImportableGroupPlayer[]> {
    const callerAccountId = source.accountId;
    if (!callerAccountId) invalid("Sign in to a player account to import from another group.");
    const [sourceGroup, sourcePlayers, targetPlayers] = await Promise.all([
      source.group(),
      this.repository.listPlayers(source.groupId),
      this.repository.listPlayers(targetGroupId),
    ]);
    if (!sourceGroup) notFound("Source group not found.");
    if (!(await can(source, "belong")).allowed) notAllowed("You can only import players from groups you belong to.");

    const organizesSource = (await can(source, "organize")).allowed;

    const targetAccountIds = new Set(targetPlayers.map((p) => p.accountId).filter(Boolean));
    const targetGuestAccountIds = new Set(targetPlayers.map((p) => p.guestAccountId).filter(Boolean));
    const targetGuestNameKeys = new Set(targetPlayers.filter((p) => !p.accountId).map((p) => normalizePlayerNameKey(p.name)));

    return Promise.all(
      sourcePlayers.map(async (player): Promise<ImportableGroupPlayer> => {
        if (player.accountId) {
          const alreadyInGroup = targetAccountIds.has(player.accountId);
          const account = await this.repository.getPlayerAccount(player.accountId);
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
          guestAccountId: organizesSource ? (player.guestAccountId ?? null) : null,
          username: null,
          name: player.name,
          gender: player.gender ?? null,
          rating: player.rating,
          isRestricted: false,
          alreadyInGroup,
        };
      }),
    );
  }

  /**
   * Adds accounts, guest profiles and new guests to the roster, and with a session also
   * checks them in. Players already there are skipped (or only checked in); a failure for
   * one entry is reported in `errors` and the rest go on.
   */
  async importPlayers(
    groupId: string,
    sessionId: string | null | undefined,
    entries: readonly ImportEntry[],
    callerAccountId: string | null,
  ): Promise<ImportPlayersResult & { readonly sessionId: string | null }> {
    const repository = this.repository;
    const existingPlayers = await repository.listPlayers(groupId);

    let targetSessionId: string | null = null;
    const checkedInPlayerIds = new Set<string>();
    if (sessionId) {
      const session = await repository.getSession(sessionId);
      if (!session || session.groupId !== groupId) notFound("Session not found.");
      if (session.status !== "active" && session.status !== "completed") {
        invalid("Session is not available for importing players.");
      }
      targetSessionId = session.id;
      for (const rec of await repository.listAttendance(session.id)) {
        if (rec.leftRound === null) checkedInPlayerIds.add(rec.playerId);
      }
    }

    const existingAccountById = new Map<string, PlayerRecord>();
    const existingGuestAccountById = new Map<string, PlayerRecord>();
    const existingGuestByNameKey = new Map<string, PlayerRecord>();
    for (const p of existingPlayers) {
      if (p.accountId) existingAccountById.set(p.accountId, p);
      if (p.guestAccountId) existingGuestAccountById.set(p.guestAccountId, p);
      if (!p.accountId) {
        const key = normalizePlayerNameKey(p.name);
        if (key && !existingGuestByNameKey.has(key)) existingGuestByNameKey.set(key, p);
      }
    }

    const addedPlayers: PlayerRecord[] = [];
    let skippedCount = 0;
    const errors: string[] = [];

    const checkIn = async (player: PlayerRecord, failure: string): Promise<void> => {
      try {
        await repository.saveAttendance({ sessionId: targetSessionId!, playerId: player.id, joinedRound: 1, leftRound: null });
        checkedInPlayerIds.add(player.id);
        addedPlayers.push(player);
      } catch (err) {
        errors.push(publicErrorMessage(err, failure));
      }
    };

    /** An account or guest profile: add it unless the roster has it, then check it in atomically (#328). */
    const addKnown = async (
      existing: Map<string, PlayerRecord>,
      key: string,
      add: (tx: RosterServiceRepository) => Promise<PlayerRecord | null>,
      addFailure: string,
      checkInFailure: string,
    ): Promise<void> => {
      const existingPlayer = existing.get(key) ?? null;
      if (existingPlayer && !targetSessionId) {
        skippedCount += 1;
        return;
      }
      if (existingPlayer) {
        if (checkedInPlayerIds.has(existingPlayer.id)) {
          skippedCount += 1;
        } else {
          await checkIn(existingPlayer, checkInFailure);
        }
        return;
      }

      try {
        const sessionIdForKnown = targetSessionId;
        const added = await repository.transaction(async (transaction) => {
          const inserted = await add(transaction);
          if (!inserted) return null;
          if (sessionIdForKnown && !checkedInPlayerIds.has(inserted.id)) {
            await transaction.saveAttendance({
              sessionId: sessionIdForKnown,
              playerId: inserted.id,
              joinedRound: 1,
              leftRound: null,
            });
          }
          return inserted;
        });
        if (!added) {
          skippedCount += 1;
          return;
        }
        existing.set(key, added);
        if (targetSessionId) checkedInPlayerIds.add(added.id);
        addedPlayers.push(added);
      } catch (err) {
        errors.push(publicErrorMessage(err, targetSessionId ? checkInFailure : addFailure));
      }
    };

    for (const entry of entries) {
      if (entry.kind === "account") {
        await addKnown(
          existingAccountById, entry.accountId,
          (tx) => tx.addPlayerToGroup(entry.accountId, groupId),
          "Failed to add registered player.", "Failed to check player into session.",
        );
        continue;
      }
      if (entry.kind === "guest_account") {
        await addKnown(
          existingGuestAccountById, entry.guestAccountId,
          async (tx) => {
            await this.requireGuestProfileAccess(entry.guestAccountId, { accountId: callerAccountId });
            return (await tx.addGuestAccountToGroup(entry.guestAccountId, groupId)) ?? notFound("Guest profile not found.");
          },
          "Failed to add guest profile.", "Failed to check guest into session.",
        );
        continue;
      }

      const nameKey = normalizePlayerNameKey(entry.name);
      if (!nameKey) {
        skippedCount += 1;
        continue;
      }
      const existingGuest = existingGuestByNameKey.get(nameKey);
      if (existingGuest) {
        if (!targetSessionId || checkedInPlayerIds.has(existingGuest.id)) skippedCount += 1;
        else await checkIn(existingGuest, `Failed to check in guest "${existingGuest.name}".`);
        continue;
      }

      const rosterEntry: NewRosterEntry = {
        id: this.dependencies.nextId("p"),
        groupId,
        name: entry.name.replace(/\s+/g, " ").trim(),
        gender: entry.gender ?? null,
        active: true,
      };
      const newPlayer: PlayerRecord = {
        ...rosterEntry,
        initialRating: entry.initialRating,
        rating: entry.initialRating,
        ratedGamesPlayed: 0,
      };
      try {
        // Add the guest and check them in together (#225), so a failed check-in
        // reports an error without leaving the guest on the roster.
        const sessionIdForGuest = targetSessionId;
        await repository.transaction(async (transaction) => {
          await transaction.createPlayer(rosterEntry, { initialRating: entry.initialRating });
          if (sessionIdForGuest) {
            await transaction.saveAttendance({ sessionId: sessionIdForGuest, playerId: newPlayer.id, joinedRound: 1, leftRound: null });
          }
        });
        existingGuestByNameKey.set(nameKey, newPlayer);
        if (targetSessionId) checkedInPlayerIds.add(newPlayer.id);
        addedPlayers.push(newPlayer);
      } catch (err) {
        errors.push(publicErrorMessage(err, `Failed to add guest "${newPlayer.name}".`));
      }
    }

    return { addedPlayers, addedCount: addedPlayers.length, skippedCount, errors, sessionId: targetSessionId };
  }

  /** Guest profiles from the caller's other groups that this group doesn't have yet. */
  async sharedGroupGuests(groupId: string, accountId: string | null): Promise<readonly SharedGroupGuestSummary[]> {
    return accountId ? this.repository.listSharedGroupGuests(accountId, groupId) : [];
  }

  async resolveGuestShareLink(input: string): Promise<ResolvedGuestProfileSummary> {
    const guest = await this.repository.getGuestAccountByShareToken(guestShareToken(input));
    if (!guest) notFound("No guest profile found for that link.");
    return {
      guestAccountId: guest.id,
      name: guest.name,
      gender: guest.gender ?? null,
      initialRating: guest.initialRating,
      rating: guest.rating,
      ratedGamesPlayed: guest.ratedGamesPlayed,
      shareToken: guest.shareToken,
    };
  }

  /** An organizer links a guest roster row to a player account (GuestIdentityService rules). */
  async linkGuestToAccount(access: GroupAccess, playerId: string, accountId: string): Promise<PlayerRecord> {
    const { groupId } = access;
    await this.requireOrganizing(access, "Only the host or a group organizer can link players.");
    const target = await this.rosterPlayer(groupId, playerId);
    if (!target) notFound("Player not found.");
    if (target.accountId) invalid("This player is already linked to an account.");
    if (!(await this.repository.getPlayerAccount(accountId))) notFound("Player account not found.");

    const linked = await this.guests().linkGuestPlayer(groupId, playerId, accountId);
    try {
      await replayRatings(groupId, this.repository);
    } catch {
      // The link already replayed inside its transaction; this is a best-effort refresh.
    }
    return linked;
  }

  /** An organizer folds guest duplicates into one guest row (GuestIdentityService rules). */
  async mergeGuests(
    access: GroupAccess,
    targetPlayerId: string,
    sourcePlayerIds: readonly string[],
    mergedName: string,
  ): Promise<PlayerRecord> {
    const { groupId } = access;
    await this.requireOrganizing(access, "Only the host or a group organizer can merge guest players.");
    const groupPlayers = await this.repository.listPlayers(groupId, { includeInactive: true });
    const target = groupPlayers.find((p) => p.id === targetPlayerId);
    if (!target) notFound("Target player not found.");
    if (target.accountId) invalid("Registered account players cannot be merged as guests.");
    for (const sourceId of sourcePlayerIds) {
      if (sourceId === target.id) continue;
      const source = groupPlayers.find((p) => p.id === sourceId);
      if (!source) notFound(`Guest player with ID ${sourceId} not found.`);
      if (source.accountId) invalid("Registered account players cannot be merged as guests.");
    }
    return this.guests().mergeGuestPlayers(groupId, targetPlayerId, sourcePlayerIds, mergedName);
  }

  /**
   * Moves a guest row onto another guest profile (GuestIdentityService rules). Answers the
   * linked row and every group whose roster the change touches.
   */
  async linkGuestProfiles(
    groupId: string,
    playerId: string,
    targetGuestAccountId: string,
    callerAccountId: string | null,
    startingRatingSource?: "source" | "target",
  ): Promise<{ player: PlayerRecord; affectedGroupIds: readonly string[] }> {
    const source = await this.rosterPlayer(groupId, playerId);
    if (!source) notFound("Guest player not found.");
    if (source.accountId) invalid("This player is already linked to a claimed account.");
    if (source.guestAccountId === targetGuestAccountId) invalid("These players already share the same guest profile.");
    await this.requireGuestProfileAccess(targetGuestAccountId, { accountId: callerAccountId });

    const affectedGroupIds = new Set([groupId]);
    const guestAccountIds = [source.guestAccountId, targetGuestAccountId].filter((id): id is string => Boolean(id));
    for (const guestAccountId of new Set(guestAccountIds)) {
      for (const group of await this.repository.listGuestAccountGroups(guestAccountId)) affectedGroupIds.add(group.groupId);
    }

    const player = await this.guests().linkGuestToGuestAccount(
      groupId,
      playerId,
      targetGuestAccountId,
      startingRatingSource ? { startingRatingSource } : undefined,
    );
    return { player, affectedGroupIds: [...affectedGroupIds] };
  }

  /** The signed-in player claims a guest profile from its share link (GuestIdentityService rules). */
  async claimGuestProfile(
    accountId: string | null,
    shareToken: string,
  ): Promise<{ username: string; mergedGroupIds: readonly string[] }> {
    if (!accountId) notAllowed("Sign in or create an account to claim this guest profile.");
    const guest = await this.repository.getGuestAccountByShareToken(shareToken);
    if (!guest) notFound("This guest profile has already been claimed or no longer exists.");
    return this.guests().claimGuestAccount(guest.id, accountId);
  }
}
