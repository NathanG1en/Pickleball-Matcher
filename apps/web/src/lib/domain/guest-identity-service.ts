import type { GroupRepository, IdentityRepository, RatingRepository, Transactional } from "@/lib/domain/repositories";
import { replayRatings } from "@/lib/domain/rating-replay";
import { replayRatingsAndSynergies } from "@/lib/domain/synergy-replay";
import type { PlayerRecord } from "@/lib/domain/types";
import { conflict, notFound } from "@/lib/domain/errors";

const SHARED_GAME_LINK = "Cannot link: these players played in the same match.";
const SHARED_GAME_CLAIM = "Cannot claim: this guest and your account played in the same match.";
const LINK_TO_ACCOUNT_FAILED = "Unable to link guest player to that account.";
const CLAIM_FAILED = "Unable to claim this guest profile.";
const LINK_TO_PROFILE_FAILED = "Unable to link to that guest profile.";

/** The roster row as screens read it, rating joined in (#229). */
/** The guest rule steps (#224) plus the account lock and rating replays the rules need (#290). */
export type GuestIdentitySteps = Pick<
  GroupRepository,
  | "listPlayers"
  | "updatePlayer"
  | "getGuestAccount"
  | "getRosterEntry"
  | "findRosterEntry"
  | "listGuestProfileEntries"
  | "lockGuestAccount"
  | "sharedAGame"
  | "foldPlayerInto"
  | "updateRosterEntry"
  | "deleteGuestAccount"
  | "setGuestProfileStartingRating"
> &
  Pick<IdentityRepository, "lockPlayerAccount"> &
  RatingRepository;
export type GuestIdentityRepository = Transactional<GuestIdentitySteps>;

async function findPlayer(tx: Pick<GroupRepository, "listPlayers">, groupId: string, playerId: string): Promise<PlayerRecord | null> {
  // Organizers link and merge guests, so their result keeps the share token.
  const roster = await tx.listPlayers(groupId, { includeInactive: true, withGuestShareTokens: true });
  return roster.find((player) => player.id === playerId) ?? null;
}

/** findPlayer for a row the write just saved: refused with `missing` if it is gone. */
async function readPlayer(tx: Pick<GroupRepository, "listPlayers">, groupId: string, playerId: string, missing: string): Promise<PlayerRecord> {
  return (await findPlayer(tx, groupId, playerId)) ?? notFound(missing);
}

/**
 * The rules for linking, claiming and merging guests (#224), in one place for every
 * repository. The repository only loads and saves; this decides whose name, gender and
 * rating win, when a guest's history folds into another roster row and when the row
 * converts, which guest profiles go away, and what to replay. Each method is one
 * transaction. tests/fixtures/guest-rules-contract.ts pins the results.
 *
 * Refusals throw DomainError (#289) with the message the player sees, which rolls the
 * transaction back.
 */
export class GuestIdentityService {
  constructor(private readonly repository: GuestIdentityRepository) {}

  /**
   * Links a guest roster row to a player account. If the account already has a row in the
   * group, the guest's history folds into it; otherwise the guest row becomes the account's.
   * Refused when the account or guest row is missing, or the row already has an account.
   */
  linkGuestPlayer(groupId: string, playerId: string, accountId: string): Promise<PlayerRecord> {
    return this.repository.transaction(async (tx) => {
      // Keep the rating baseline stable through linking and replay, including maintenance corrections.
      await tx.lockSynergyState();
      const account = await tx.lockPlayerAccount(accountId);
      if (!account) return notFound(LINK_TO_ACCOUNT_FAILED);
      const guest = await tx.getRosterEntry(groupId, playerId);
      if (!guest || guest.accountId) return notFound(LINK_TO_ACCOUNT_FAILED);
      const oldGuestAccountId = guest.guestAccountId ?? null;

      if (await tx.sharedAGame([playerId], { accountId })) conflict(SHARED_GAME_LINK);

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
        return readPlayer(tx, groupId, existing.id, LINK_TO_ACCOUNT_FAILED);
      }

      const converted = await tx.updateRosterEntry(playerId, {
        accountId,
        guestAccountId: null,
        name: account.name,
        gender: guest.gender ?? account.gender ?? null,
        // The row takes the account's competitor, and with it the account's rating (#229).
        active: true,
      }, { onlyIfGuest: true });
      if (!converted) return notFound(LINK_TO_ACCOUNT_FAILED);
      if (oldGuestAccountId) await tx.deleteGuestAccount(oldGuestAccountId, { onlyIfUnused: true });
      await replayRatingsAndSynergies(groupId, tx);
      return readPlayer(tx, groupId, converted.id, LINK_TO_ACCOUNT_FAILED);
    });
  }

  /**
   * Claims a guest profile for a player account in every group the guest played in, then
   * deletes the guest profile. Refused when the account or guest profile is missing.
   */
  claimGuestAccount(
    guestAccountId: string,
    accountId: string,
  ): Promise<{ username: string; mergedGroupIds: readonly string[] }> {
    return this.repository.transaction(async (tx) => {
      await tx.lockSynergyState();
      const account = await tx.lockPlayerAccount(accountId);
      if (!account) return notFound(CLAIM_FAILED);
      if (!(await tx.lockGuestAccount(guestAccountId))) return notFound(CLAIM_FAILED);

      const entries = await tx.listGuestProfileEntries(guestAccountId);
      if (await tx.sharedAGame(entries.map((entry) => entry.id), { accountId })) conflict(SHARED_GAME_CLAIM);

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
   * unless `startingRatingSource` is "source". Refused when a record is missing or the row
   * has an account.
   */
  linkGuestToGuestAccount(
    groupId: string,
    playerId: string,
    targetGuestAccountId: string,
    options?: { startingRatingSource?: "source" | "target" },
  ): Promise<PlayerRecord> {
    return this.repository.transaction(async (tx) => {
      const source = await tx.getRosterEntry(groupId, playerId);
      if (!source || source.accountId) return notFound(LINK_TO_PROFILE_FAILED);
      const oldGuestAccountId = source.guestAccountId ?? null;

      // Lock both guest profiles in a fixed order so concurrent links cannot deadlock.
      for (const id of [...new Set([targetGuestAccountId, ...(oldGuestAccountId ? [oldGuestAccountId] : [])])].sort()) {
        await tx.lockGuestAccount(id);
      }
      const targetGuest = await tx.getGuestAccount(targetGuestAccountId);
      if (!targetGuest) return notFound(LINK_TO_PROFILE_FAILED);
      const sourceGuest = oldGuestAccountId ? await tx.getGuestAccount(oldGuestAccountId) : null;
      const chosenInitialRating = options?.startingRatingSource === "source"
        ? sourceGuest?.initialRating ?? (await findPlayer(tx, groupId, playerId))?.initialRating ?? targetGuest.initialRating
        : targetGuest.initialRating;

      const targetEntries = await tx.listGuestProfileEntries(targetGuestAccountId);
      const sourceProfileEntries = oldGuestAccountId ? await tx.listGuestProfileEntries(oldGuestAccountId) : [];
      const initialRatingEdited = [source, ...targetEntries, ...sourceProfileEntries]
        .some((entry) => entry.initialRatingEdited);

      if (oldGuestAccountId === targetGuestAccountId) {
        return readPlayer(tx, groupId, playerId, LINK_TO_PROFILE_FAILED);
      }

      const sourceEntries = oldGuestAccountId ? sourceProfileEntries : [source];
      if (await tx.sharedAGame(sourceEntries.map((entry) => entry.id), { guestAccountId: targetGuestAccountId })) {
        conflict(SHARED_GAME_LINK);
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
            initialRatingEdited,
          }, { onlyIfGuest: true });
        }
      }

      await tx.setGuestProfileStartingRating(targetGuestAccountId, chosenInitialRating, initialRatingEdited);
      if (oldGuestAccountId) await tx.deleteGuestAccount(oldGuestAccountId, { onlyIfUnused: true });
      await replayRatings(groupId, tx);

      return readPlayer(tx, groupId, resultPlayerId, LINK_TO_PROFILE_FAILED);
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
      if (!target || target.accountId) notFound("Target player is not a valid guest player in this group.");
      const sources = sourcePlayerIds.filter((id) => id !== targetPlayerId);
      const sourceProfileIds = new Set<string>();
      for (const id of sources) {
        const entry = await tx.getRosterEntry(groupId, id);
        if (!entry || entry.accountId) {
          notFound("One or more players to merge are not valid guest players in this group.");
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

      return readPlayer(tx, groupId, targetPlayerId, "Failed to retrieve merged player.");
    });
  }
}
