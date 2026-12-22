import type { DomainRepository } from "@/lib/domain/repositories";
import { replayRatings } from "@/lib/domain/rating-replay";
import { replayRatingsAndSynergies } from "@/lib/domain/synergy-replay";
import type { PlayerRecord } from "@/lib/domain/types";

const SHARED_GAME_LINK = "Cannot link: these players played in the same match.";
const SHARED_GAME_CLAIM = "Cannot claim: this guest and your account played in the same match.";

/**
 * The rules for linking, claiming and merging guests (#224), in one place for every
 * repository. The repository only loads and saves; this decides whose name, gender and
 * rating win, when a guest's history folds into another roster row and when the row
 * converts, which guest profiles go away, and what to replay. Each method is one
 * transaction. tests/fixtures/guest-rules-contract.ts pins the results.
 */
export class GuestIdentityService {
  constructor(private readonly repository: DomainRepository) {}

  /**
   * Links a guest roster row to a player account. If the account already has a row in the
   * group, the guest's history folds into it; otherwise the guest row becomes the account's.
   * Null when the account or guest row is missing, or the row already has an account.
   */
  linkGuestPlayer(groupId: string, playerId: string, accountId: string): Promise<PlayerRecord | null> {
    return this.repository.transaction(async (tx) => {
      // Keep the rating baseline stable through linking and replay, including maintenance corrections.
      await tx.lockSynergyState();
      const account = await tx.lockPlayerAccount(accountId);
      if (!account) return null;
      const guest = await tx.getRosterEntry(groupId, playerId);
      if (!guest || guest.accountId) return null;
      const oldGuestAccountId = guest.guestAccountId ?? null;

      if (await tx.sharedAGame([playerId], { accountId })) throw new Error(SHARED_GAME_LINK);

      const existing = await tx.findRosterEntry(groupId, { accountId });
      if (existing) {
        await tx.foldPlayerInto(playerId, existing.id);
        await tx.updateRosterEntry(existing.id, {
          active: true,
          gender: existing.gender ?? guest.gender ?? account.gender ?? null,
          name: account.name,
        });
        if (oldGuestAccountId) await tx.deleteGuestAccount(oldGuestAccountId, { onlyIfUnused: true });
        await replayRatingsAndSynergies(groupId, tx);
        const linked = await tx.getRosterEntry(groupId, existing.id);
        return linked && { ...linked, username: account.username };
      }

      const converted = await tx.updateRosterEntry(playerId, {
        accountId,
        guestAccountId: null,
        name: account.name,
        gender: guest.gender ?? account.gender ?? null,
        initialRating: account.initialRating,
        // The account's rating, or the guest row's starting rating as it stood before the link.
        rating: account.rating ?? guest.initialRating,
        ratedGamesPlayed: account.ratedGamesPlayed ?? 0,
        active: true,
      }, { onlyIfGuest: true });
      if (!converted) return null;
      if (oldGuestAccountId) await tx.deleteGuestAccount(oldGuestAccountId, { onlyIfUnused: true });
      await replayRatingsAndSynergies(groupId, tx);
      return {
        ...converted,
        username: account.username,
        isPublic: account.isPublic,
        visibilitySettings: account.visibilitySettings,
      };
    });
  }

  /**
   * Claims a guest profile for a player account in every group the guest played in, then
   * deletes the guest profile. Null when the account or guest profile is missing.
   */
  claimGuestAccount(
    guestAccountId: string,
    accountId: string,
  ): Promise<{ username: string; mergedGroupIds: readonly string[] } | null> {
    return this.repository.transaction(async (tx) => {
      await tx.lockSynergyState();
      const account = await tx.lockPlayerAccount(accountId);
      if (!account) return null;
      if (!(await tx.lockGuestAccount(guestAccountId))) return null;

      const entries = await tx.listGuestProfileEntries(guestAccountId);
      if (await tx.sharedAGame(entries.map((entry) => entry.id), { accountId })) throw new Error(SHARED_GAME_CLAIM);

      const mergedGroupIds: string[] = [];
      for (const guest of entries.filter((entry) => !entry.accountId)) {
        mergedGroupIds.push(guest.groupId);
        const existing = await tx.findRosterEntry(guest.groupId, { accountId });
        if (existing) {
          await tx.foldPlayerInto(guest.id, existing.id);
          await tx.updateRosterEntry(existing.id, {
            active: true,
            gender: existing.gender ?? guest.gender ?? account.gender ?? null,
            name: account.name,
          });
        } else {
          await tx.updateRosterEntry(guest.id, {
            accountId,
            guestAccountId: null,
            name: account.name,
            gender: guest.gender ?? account.gender ?? null,
            initialRating: account.initialRating,
            rating: account.rating ?? guest.initialRating,
            ratedGamesPlayed: account.ratedGamesPlayed ?? 0,
            active: true,
          }, { onlyIfGuest: true });
        }
      }

      await tx.deleteGuestAccount(guestAccountId);
      await replayRatingsAndSynergies(mergedGroupIds[0] ?? "", tx);
      return { username: account.username, mergedGroupIds };
    });
  }

  /**
   * Moves a guest roster row (and every other row of its guest profile) onto another guest
   * profile. Where the target profile already has a row in a group the history folds into
   * it; elsewhere the row switches profile. The profile keeps the target's starting rating
   * unless `startingRatingSource` is "source". Null when a record is missing or the row has
   * an account.
   */
  linkGuestToGuestAccount(
    groupId: string,
    playerId: string,
    targetGuestAccountId: string,
    options?: { startingRatingSource?: "source" | "target" },
  ): Promise<PlayerRecord | null> {
    return this.repository.transaction(async (tx) => {
      const source = await tx.getRosterEntry(groupId, playerId);
      if (!source || source.accountId) return null;
      const oldGuestAccountId = source.guestAccountId ?? null;

      // Lock both guest profiles in a fixed order so concurrent links cannot deadlock.
      for (const id of [...new Set([targetGuestAccountId, ...(oldGuestAccountId ? [oldGuestAccountId] : [])])].sort()) {
        await tx.lockGuestAccount(id);
      }
      const targetGuest = await tx.getGuestAccount(targetGuestAccountId);
      if (!targetGuest) return null;
      const sourceGuest = oldGuestAccountId ? await tx.getGuestAccount(oldGuestAccountId) : null;
      const chosenInitialRating = options?.startingRatingSource === "source"
        ? sourceGuest?.initialRating ?? source.initialRating
        : targetGuest.initialRating;

      const targetEntries = await tx.listGuestProfileEntries(targetGuestAccountId);
      const sourceProfileEntries = oldGuestAccountId ? await tx.listGuestProfileEntries(oldGuestAccountId) : [];
      const initialRatingEdited = [source, ...targetEntries, ...sourceProfileEntries]
        .some((entry) => entry.initialRatingEdited);

      if (oldGuestAccountId === targetGuestAccountId) {
        return { ...source, guestShareToken: targetGuest.shareToken };
      }

      const sourceEntries = oldGuestAccountId ? sourceProfileEntries : [source];
      if (await tx.sharedAGame(sourceEntries.map((entry) => entry.id), { guestAccountId: targetGuestAccountId })) {
        throw new Error(SHARED_GAME_LINK);
      }

      let resultPlayerId = playerId;
      for (const entry of sourceEntries) {
        const existing = await tx.findRosterEntry(entry.groupId, { guestAccountId: targetGuestAccountId });
        if (existing) {
          if (entry.id === playerId) resultPlayerId = existing.id;
          await tx.foldPlayerInto(entry.id, existing.id);
          await tx.updateRosterEntry(existing.id, {
            active: true,
            gender: existing.gender ?? entry.gender ?? targetGuest.gender ?? null,
            name: targetGuest.name,
          });
        } else {
          await tx.updateRosterEntry(entry.id, {
            guestAccountId: targetGuestAccountId,
            name: targetGuest.name,
            gender: entry.gender ?? targetGuest.gender ?? null,
            initialRating: chosenInitialRating,
            initialRatingEdited,
          }, { onlyIfGuest: true });
        }
      }

      await tx.setGuestProfileStartingRating(targetGuestAccountId, chosenInitialRating, initialRatingEdited);
      if (oldGuestAccountId) await tx.deleteGuestAccount(oldGuestAccountId, { onlyIfUnused: true });
      await replayRatings(groupId, tx);

      const roster = await tx.listPlayers(groupId, { includeInactive: true });
      return roster.find((player) => player.id === resultPlayerId) ?? null;
    });
  }

  /**
   * Folds guest duplicates into one guest roster row, renames it and its guest profile, and
   * deletes the merged-away profiles nothing else uses. Throws for account rows.
   */
  mergeGuestPlayers(
    groupId: string,
    targetPlayerId: string,
    sourcePlayerIds: readonly string[],
    mergedName: string,
  ): Promise<PlayerRecord> {
    return this.repository.transaction(async (tx) => {
      const target = await tx.getRosterEntry(groupId, targetPlayerId);
      if (!target || target.accountId) throw new Error("Target player is not a valid guest player in this group.");
      const sources = sourcePlayerIds.filter((id) => id !== targetPlayerId);
      const sourceProfileIds = new Set<string>();
      for (const id of sources) {
        const entry = await tx.getRosterEntry(groupId, id);
        if (!entry || entry.accountId) {
          throw new Error("One or more players to merge are not valid guest players in this group.");
        }
        if (entry.guestAccountId && entry.guestAccountId !== target.guestAccountId) sourceProfileIds.add(entry.guestAccountId);
      }

      for (const id of sources) await tx.foldPlayerInto(id, targetPlayerId);
      // The roster shows the guest profile's name, so rename through the profile (as editing a
      // guest does), not just this row.
      await tx.updatePlayer({ id: targetPlayerId, groupId, name: mergedName.trim() });
      // A merged-away guest's profile goes too, unless it still has a row in another group.
      for (const id of sourceProfileIds) await tx.deleteGuestAccount(id, { onlyIfUnused: true });
      await replayRatings(groupId, tx);

      const merged = await tx.getRosterEntry(groupId, targetPlayerId);
      if (!merged) throw new Error("Failed to retrieve merged player.");
      return merged;
    });
  }
}
