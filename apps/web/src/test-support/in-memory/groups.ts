import { withoutGuestShareTokens } from "@/lib/privacy/guest-share-token";
import { randomBytes } from "node:crypto";
import { competitorKey } from "@/lib/domain/competitor";
import type {
  GroupRecord,
  GroupOrganizerPermissions,
  GroupOrganizerRecord,
  GuestAccountRecord,
  SharedGroupGuestSummary,
  NewRosterEntry,
  PlayerRecord,
  RosterEntry,
  RosterEntryUpdate,
} from "@/lib/domain/types";
import type { GroupRepository, RosterEntryChanges, RosterOwner } from "@/lib/domain/repositories";
import { DEFAULT_INITIAL_RATING, ownedBy, InMemoryArea } from "./state";

/** In-memory groups, organizers, the roster and guest profiles (#290), the test twin of the Postgres area. */
export class InMemoryGroupRepository extends InMemoryArea implements GroupRepository {
  async getGroup(groupId: string) {
    return this.state.groups.find((group) => group.id === groupId) ?? null;
  }

  async getGroupsByName(name: string) {
    const exactName = name.trim();
    return this.state.groups.filter((group) => group.name === exactName);
  }

  async listPublicGroups(search: string, accountId?: string) {
    const term = search.trim().toLocaleLowerCase();
    return this.state.groups
      .filter((group) => group.isPublic === true && (!term || group.name.toLocaleLowerCase().includes(term)))
      .sort((first, second) => first.name.localeCompare(second.name))
      .slice(0, 50)
      .map((group) => ({
        id: group.id,
        name: group.name,
        playerCount: this.state.players.filter((player) => player.groupId === group.id && player.active).length,
        isMember: accountId ? this.state.players.some((player) => player.groupId === group.id && player.accountId === accountId && player.active) : false,
        isHost: accountId ? group.ownerAccountId === accountId : false,
        isOrganizer: accountId
          ? group.ownerAccountId === accountId ||
            this.state.groupOrganizers.some((org) => org.groupId === group.id && org.accountId === accountId)
          : false,
      }));
  }

  async listAccountGroups(accountId: string) {
    return this.state.groups
      .filter((group) => group.ownerAccountId === accountId ||
        this.state.groupOrganizers.some((item) => item.groupId === group.id && item.accountId === accountId) ||
        this.state.players.some((player) => player.groupId === group.id && player.accountId === accountId && player.active))
      .sort((first, second) => first.name.localeCompare(second.name))
      .map((group) => ({
        id: group.id,
        name: group.name,
        playerCount: this.state.players.filter((player) => player.groupId === group.id && player.active).length,
        isMember: this.state.players.some((player) => player.groupId === group.id && player.accountId === accountId && player.active),
        isHost: group.ownerAccountId === accountId,
        isOrganizer: group.ownerAccountId === accountId || this.state.groupOrganizers.some((item) => item.groupId === group.id && item.accountId === accountId),
      }));
  }

  async isGroupOrganizer(groupId: string, accountId: string) {
    return this.state.groups.some((group) => group.id === groupId && group.ownerAccountId === accountId) ||
      this.state.groupOrganizers.some((item) => item.groupId === groupId && item.accountId === accountId);
  }

  async addGroupOrganizer(groupId: string, accountId: string) {
    if (!this.state.groupOrganizers.some((item) => item.groupId === groupId && item.accountId === accountId)) {
      this.state.groupOrganizers.push({ groupId, accountId });
      this.repository.writeCount += 1;
    }
  }

  async removeGroupOrganizer(groupId: string, accountId: string) {
    this.state.groupOrganizers = this.state.groupOrganizers.filter(
      (item) => !(item.groupId === groupId && item.accountId === accountId),
    );
    this.repository.writeCount += 1;
  }

  async listGroupOrganizers(groupId: string): Promise<readonly GroupOrganizerRecord[]> {
    const group = this.state.groups.find((item) => item.id === groupId);
    const entries = [
      ...(group?.ownerAccountId ? [{ accountId: group.ownerAccountId, isHost: true }] : []),
      ...this.state.groupOrganizers.filter((item) => item.groupId === groupId && item.accountId !== group?.ownerAccountId).map((item) => ({ accountId: item.accountId, isHost: false })),
    ];
    return entries.flatMap(({ accountId, isHost }) => {
      const account = this.state.playerAccounts.find((item) => item.id === accountId);
      return account ? [{ accountId, username: account.username, name: account.name, isHost }] : [];
    });
  }

  async transferGroupHost(groupId: string, newHostAccountId: string) {
    const group = this.state.groups.find((item) => item.id === groupId);
    if (!group) return;
    const oldHostAccountId = group.ownerAccountId;
    this.state.groups = this.state.groups.map((item) =>
      item.id === groupId ? { ...item, ownerAccountId: newHostAccountId } : item
    );
    this.state.groupOrganizers = this.state.groupOrganizers.filter(
      (item) => !(item.groupId === groupId && item.accountId === newHostAccountId)
    );
    if (oldHostAccountId && !this.state.groupOrganizers.some((item) => item.groupId === groupId && item.accountId === oldHostAccountId)) {
      this.state.groupOrganizers.push({ groupId, accountId: oldHostAccountId });
    }
    this.repository.writeCount += 1;
  }

  async addPlayerToGroup(accountId: string, groupId: string) {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    const group = this.state.groups.find((item) => item.id === groupId);
    if (!account || !group) return null;
    const existing = this.state.players.find((player) => player.groupId === groupId && player.accountId === accountId);
    if (existing) {
      const reactivated = { ...existing, active: true, username: existing.username ?? account.username, gender: existing.gender ?? account.gender ?? null };
      this.state.players = this.state.players.map((player) => player.id === existing.id ? reactivated : player);
      return reactivated;
    }
    const player: PlayerRecord = {
      id: `ply_${this.state.players.length + 1}`,
      groupId,
      name: account.name,
      initialRating: account.initialRating,
      rating: account.rating ?? account.initialRating,
      ratedGamesPlayed: account.ratedGamesPlayed ?? 0,
      active: true,
      accountId,
      username: account.username,
      gender: account.gender ?? null,
      isPublic: account.isPublic ?? true,
      visibilitySettings: account.visibilitySettings,
    };
    this.state.players.push(player);
    return player;
  }

  async getGuestAccount(guestAccountId: string): Promise<GuestAccountRecord | null> {
    return this.state.guestAccounts.find((g) => g.id === guestAccountId) ?? null;
  }

  async getGuestAccountByShareToken(shareToken: string): Promise<GuestAccountRecord | null> {
    const trimmed = shareToken.trim();
    if (!trimmed) return null;
    return this.state.guestAccounts.find((g) => g.shareToken === trimmed) ?? null;
  }

  async getGuestAccountStats(
    guestAccountId: string,
  ): Promise<{ sessions: number; wins: number; losses: number }> {
    const playerIds = new Set(
      this.state.players
        .filter((p) => p.guestAccountId === guestAccountId)
        .map((p) => p.id),
    );
    const matchById = new Map(this.games.map((m) => [m.id, m]));
    const sessionIds = new Set<string>();
    let wins = 0;
    let losses = 0;

    for (const mp of this.state.matchPlayers) {
      if (!playerIds.has(mp.playerId)) continue;
      const match = matchById.get(mp.matchId);
      if (!match || match.status !== "completed") continue;
      if (match.team1Score === null || match.team2Score === null) continue;
      if (match.sessionId) sessionIds.add(match.sessionId);
      if (match.rated === false) continue;
      const won =
        (mp.team === 1 && match.team1Score > match.team2Score) ||
        (mp.team === 2 && match.team2Score > match.team1Score);
      const lost =
        (mp.team === 1 && match.team1Score < match.team2Score) ||
        (mp.team === 2 && match.team2Score < match.team1Score);
      if (won) wins += 1;
      else if (lost) losses += 1;
    }

    return { sessions: sessionIds.size, wins, losses };
  }

  async listGuestAccountGroups(
    guestAccountId: string,
  ): Promise<readonly { groupId: string; groupName: string; playerId: string; active: boolean }[]> {
    return this.state.players
      .filter((p) => p.guestAccountId === guestAccountId)
      .map((p) => {
        const group = this.state.groups.find((g) => g.id === p.groupId);
        return {
          groupId: p.groupId,
          groupName: group?.name ?? p.groupId,
          playerId: p.id,
          active: p.active,
        };
      })
      .sort((a, b) => a.groupName.localeCompare(b.groupName) || a.playerId.localeCompare(b.playerId));
  }

  async listSharedGroupGuests(
    organizerAccountId: string,
    excludeGroupId: string,
  ): Promise<readonly SharedGroupGuestSummary[]> {
    const accessibleGroupIds = new Set<string>();
    for (const group of this.state.groups) {
      if (group.id === excludeGroupId) continue;
      const isOwner = group.ownerAccountId === organizerAccountId;
      const isOrg = this.state.groupOrganizers.some(
        (go) => go.groupId === group.id && go.accountId === organizerAccountId,
      );
      if (isOwner || isOrg) {
        accessibleGroupIds.add(group.id);
      }
    }

    const alreadyInTarget = new Set(
      this.state.players
        .filter((p) => p.groupId === excludeGroupId && p.active && p.guestAccountId)
        .map((p) => p.guestAccountId!),
    );

    const seen = new Set<string>();
    const results: SharedGroupGuestSummary[] = [];
    for (const p of this.state.players) {
      if (!p.active || !p.guestAccountId) continue;
      if (!accessibleGroupIds.has(p.groupId)) continue;
      if (alreadyInTarget.has(p.guestAccountId) || seen.has(p.guestAccountId)) continue;
      const guest = this.state.guestAccounts.find((g) => g.id === p.guestAccountId);
      const group = this.state.groups.find((g) => g.id === p.groupId);
      if (!guest || !group) continue;
      seen.add(guest.id);
      results.push({
        guestAccountId: guest.id,
        name: guest.name,
        gender: guest.gender ?? null,
        initialRating: guest.initialRating,
        rating: guest.rating,
        ratedGamesPlayed: guest.ratedGamesPlayed,
        shareToken: guest.shareToken,
        sourceGroupId: group.id,
        sourceGroupName: group.name,
      });
    }
    return results.sort((a, b) => a.name.localeCompare(b.name));
  }

  async addGuestAccountToGroup(guestAccountId: string, groupId: string): Promise<PlayerRecord | null> {
    const guest = this.state.guestAccounts.find((g) => g.id === guestAccountId);
    if (!guest) return null;
    const existing = this.state.players.find(
      (p) => p.groupId === groupId && p.guestAccountId === guestAccountId,
    );
    if (existing) {
      Object.assign(existing, {
        active: true,
        name: guest.name,
        gender: existing.gender ?? guest.gender ?? null,
        initialRating: guest.initialRating,
        rating: guest.rating,
        ratedGamesPlayed: guest.ratedGamesPlayed,
        guestShareToken: guest.shareToken,
      });
      this.repository.writeCount += 1;
      return existing;
    }
    const created: PlayerRecord = {
      id: `ply_${randomBytes(6).toString("hex")}`,
      groupId,
      name: guest.name,
      gender: guest.gender ?? null,
      initialRating: guest.initialRating,
      rating: guest.rating,
      ratedGamesPlayed: guest.ratedGamesPlayed,
      active: true,
      accountId: null,
      guestAccountId: guest.id,
      guestShareToken: guest.shareToken,
      username: null,
      pinned: false,
      initialRatingEdited: false,
    };
    this.state.players.push(created);
    this.repository.writeCount += 1;
    return created;
  }

  async countGuestAccountRatedGroups(guestAccountId: string): Promise<number> {
    const completedMatchIds = new Set(
      this.state.matches.filter((m) => m.status === "completed").map((m) => m.id),
    );
    const ratedGroups = new Set<string>();
    for (const p of this.state.players) {
      if (p.guestAccountId !== guestAccountId) continue;
      if (this.state.matchPlayers.some((mp) => mp.playerId === p.id && completedMatchIds.has(mp.matchId))) {
        ratedGroups.add(p.groupId);
      }
    }
    return ratedGroups.size;
  }

  async joinPublicGroup(accountId: string, groupId: string) {
    const group = this.state.groups.find((item) => item.id === groupId && (item.isPublic === true || item.ownerAccountId === accountId));
    if (!group) return null;
    return this.repository.addPlayerToGroup(accountId, groupId);
  }

  async leavePublicGroup(accountId: string, groupId: string) {
    const group = this.state.groups.find((item) => item.id === groupId);
    if (group?.ownerAccountId === accountId) return false;
    const membership = this.state.players.find(
      (player) => player.groupId === groupId && player.accountId === accountId && player.active,
    );
    if (!membership) return false;
    this.state.groupOrganizers = this.state.groupOrganizers.filter(
      (item) => !(item.groupId === groupId && item.accountId === accountId),
    );
    this.state.players = this.state.players.map((player) =>
      player.id === membership.id ? { ...player, active: false } : player,
    );
    this.closeAttendanceOnDeactivation(membership.id, groupId);
    return true;
  }

  /** Mirrors the Postgres players_close_attendance_on_deactivation trigger (#231). */
  private closeAttendanceOnDeactivation(playerId: string, groupId: string) {
    this.state.attendance = this.state.attendance.map((att) => {
      const session = this.state.sessions.find((s) => s.id === att.sessionId);
      if (att.playerId === playerId && att.leftRound === null && session?.groupId === groupId && session.status === "active") {
        return { ...att, leftRound: session.currentRoundNumber + 1 };
      }
      return att;
    });
  }

  async updateGroupVisibility(groupId: string, isPublic: boolean) {
    const group = this.state.groups.find((item) => item.id === groupId);
    if (group) this.state.groups = this.state.groups.map((item) => item.id === groupId ? { ...item, isPublic } : item);
  }

  async updateGroupName(groupId: string, name: string) {
    const group = this.state.groups.find((item) => item.id === groupId);
    if (group) {
      this.state.groups = this.state.groups.map((item) => item.id === groupId ? { ...item, name } : item);
      this.repository.writeCount += 1;
    }
  }

  async updateGroupOrganizerPermissions(groupId: string, permissions: GroupOrganizerPermissions) {
    const group = this.state.groups.find((item) => item.id === groupId);
    if (group) {
      this.state.groups = this.state.groups.map((item) => item.id === groupId ? { ...item, organizerPermissions: permissions } : item);
      this.repository.writeCount += 1;
    }
  }

  async deleteGroup(groupId: string) {
    this.state.groups = this.state.groups.filter((g) => g.id !== groupId);
    this.state.groupOrganizers = this.state.groupOrganizers.filter((o) => o.groupId !== groupId);
    const sessionIds = new Set(this.state.sessions.filter((s) => s.groupId === groupId).map((s) => s.id));
    this.state.sessions = this.state.sessions.filter((s) => s.groupId !== groupId);
    const roundIds = new Set(this.state.rounds.filter((r) => sessionIds.has(r.sessionId)).map((r) => r.id));
    this.state.rounds = this.state.rounds.filter((r) => !sessionIds.has(r.sessionId));
    const matchIds = new Set([
      ...this.state.matches.filter((m) => roundIds.has(m.roundId)).map((m) => m.id),
      ...this.state.sessionGames.filter((g) => sessionIds.has(g.sessionId)).map((g) => g.id),
    ]);
    this.state.matches = this.state.matches.filter((m) => !roundIds.has(m.roundId));
    this.state.sessionGames = this.state.sessionGames.filter((g) => !sessionIds.has(g.sessionId));
    this.state.matchPlayers = this.state.matchPlayers.filter((mp) => !matchIds.has(mp.matchId));
    this.state.roundSits = this.state.roundSits.filter((rs) => !roundIds.has(rs.roundId));
    this.state.attendance = this.state.attendance.filter((a) => !sessionIds.has(a.sessionId));
    this.state.players = this.state.players.filter((p) => p.groupId !== groupId);
    this.repository.writeCount += 1;
  }

  async insertGroup(group: GroupRecord) {
    this.state.groups.push(structuredClone(group));
    this.repository.writeCount += 1;
  }

  async createPlayer(entry: NewRosterEntry, newCompetitor?: { readonly initialRating: number }) {
    // The stored row keeps a copy of its competitor's rating: the owner's record stands in
    // for the competitor (#229), and the copy counts only once a row loses its owner.
    const fields = structuredClone(entry);
    const owner = fields.accountId
      ? this.state.playerAccounts.find((a) => a.id === fields.accountId)
      : fields.guestAccountId
        ? this.state.guestAccounts.find((g) => g.id === fields.guestAccountId)
        : undefined;
    if (!fields.accountId && !fields.guestAccountId && !newCompetitor) {
      throw new Error("A roster row with no owner needs a starting rating.");
    }
    const initialRating = owner?.initialRating ?? newCompetitor?.initialRating ?? DEFAULT_INITIAL_RATING;
    const cloned: PlayerRecord = {
      ...fields,
      // The competitor follows from the owner; a record passed in may carry another one.
      competitorId: null,
      initialRating,
      rating: owner?.rating ?? initialRating,
      ratedGamesPlayed: owner?.ratedGamesPlayed ?? 0,
    };
    if (!cloned.accountId && !cloned.guestAccountId) {
      const guestAccountId = `guest_${cloned.id}`;
      const shareToken = cloned.guestShareToken ?? randomBytes(16).toString("hex");
      if (!this.state.guestAccounts.some((g) => g.id === guestAccountId)) {
        this.state.guestAccounts.push({
          id: guestAccountId,
          name: cloned.name,
          gender: cloned.gender ?? null,
          initialRating: cloned.initialRating,
          rating: cloned.rating,
          ratedGamesPlayed: cloned.ratedGamesPlayed,
          shareToken,
          createdInGroupId: cloned.groupId,
          createdAt: new Date(),
        });
      }
      Object.assign(cloned, { guestAccountId, guestShareToken: shareToken });
    }
    this.state.players.push(cloned);
    this.repository.writeCount += 1;
  }

  async updatePlayer(player: RosterEntryUpdate) {
    const existing = this.state.players.find(
      (p) => p.id === player.id && p.groupId === player.groupId,
    );
    if (existing) {
      const guestAccount = existing.guestAccountId
        ? this.state.guestAccounts.find((g) => g.id === existing.guestAccountId)
        : undefined;
      if (player.name !== undefined) {
        Object.assign(existing, { name: player.name });
        if (guestAccount) {
          guestAccount.name = player.name;
          for (const p of this.state.players) {
            if (p.guestAccountId === guestAccount.id) Object.assign(p, { name: player.name });
          }
        }
      }
      if (player.gender !== undefined) {
        Object.assign(existing, { gender: player.gender });
        if (guestAccount) {
          guestAccount.gender = player.gender;
          for (const p of this.state.players) {
            if (p.guestAccountId === guestAccount.id) Object.assign(p, { gender: player.gender });
          }
        }
      }
      if (player.active !== undefined) {
        const wasActive = existing.active;
        Object.assign(existing, { active: player.active });
        if (wasActive && !player.active) this.closeAttendanceOnDeactivation(existing.id, existing.groupId);
      }
      if (player.pinned !== undefined) Object.assign(existing, { pinned: player.pinned });
      if (player.initialRatingEdited !== undefined) {
        Object.assign(existing, { initialRatingEdited: player.initialRatingEdited });
        if (guestAccount) {
          for (const p of this.state.players) {
            if (p.guestAccountId === guestAccount.id) {
              Object.assign(p, { initialRatingEdited: player.initialRatingEdited });
            }
          }
        }
      }
      this.repository.writeCount += 1;
    }
  }

  async setStartingRating(groupId: string, playerId: string, initialRating: number) {
    const existing = this.state.players.find((p) => p.id === playerId && p.groupId === groupId);
    if (!existing) return;
    const guestAccount = existing.guestAccountId
      ? this.state.guestAccounts.find((g) => g.id === existing.guestAccountId)
      : undefined;
    Object.assign(existing, { initialRating });
    if (existing.accountId) {
      const account = this.state.playerAccounts.find((a) => a.id === existing.accountId);
      if (account) (account as { initialRating: number }).initialRating = initialRating;
      for (const p of this.state.players) {
        if (p.accountId === existing.accountId) {
          Object.assign(p, { initialRating });
        }
      }
    } else if (guestAccount) {
      (guestAccount as { initialRating: number }).initialRating = initialRating;
      for (const p of this.state.players) {
        if (p.guestAccountId === guestAccount.id) {
          Object.assign(p, { initialRating });
        }
      }
    }
    this.repository.writeCount += 1;
  }

  async removePlayerFromGroup(playerId: string, groupId: string): Promise<boolean> {
    const player = this.state.players.find((p) => p.id === playerId && p.groupId === groupId);
    if (!player) return false;
    const group = this.state.groups.find((g) => g.id === groupId);
    if (group && player.accountId && group.ownerAccountId === player.accountId) {
      return false;
    }
    if (player.accountId) {
      this.state.groupOrganizers = this.state.groupOrganizers.filter(
        (o) => !(o.groupId === groupId && o.accountId === player.accountId),
      );
    }

    const isGuest = !player.accountId;
    const hasMatches = this.state.matchPlayers.some((mp) => mp.playerId === playerId);
    // The competitor's count, as Postgres reads it: the guest profile's when the row has one.
    const guestProfile = player.guestAccountId ? this.state.guestAccounts.find((g) => g.id === player.guestAccountId) : undefined;
    const gamesPlayed = (guestProfile ?? player).ratedGamesPlayed ?? 0;

    if (isGuest && !hasMatches && gamesPlayed === 0) {
      this.state.roundSits = this.state.roundSits.filter((s) => s.playerId !== playerId);
      this.state.attendance = this.state.attendance.filter((a) => a.playerId !== playerId);
      this.state.players = this.state.players.filter((p) => !(p.id === playerId && p.groupId === groupId));
      this.repository.writeCount += 1;
      return true;
    }

    this.state.players = this.state.players.map((p) =>
      p.id === playerId && p.groupId === groupId ? { ...p, active: false } : p,
    );
    const activeSessionIds = new Set(
      this.state.sessions
        .filter((s) => s.groupId === groupId && s.status === "active")
        .map((s) => s.id),
    );
    this.state.attendance = this.state.attendance.map((att) => {
      if (att.playerId === playerId && activeSessionIds.has(att.sessionId) && att.leftRound === null) {
        const session = this.state.sessions.find((s) => s.id === att.sessionId);
        return {
          ...att,
          leftRound: (session?.currentRoundNumber ?? 0) + 1,
        };
      }
      return att;
    });
    this.repository.writeCount += 1;
    return true;
  }

  async deletePlayer(playerId: string, groupId: string) {
    await this.repository.removePlayerFromGroup(playerId, groupId);
  }

  async listPlayers(groupId?: string, options?: { includeInactive?: boolean; withGuestShareTokens?: boolean }) {
    const players = this.state.players
      .filter((player) => (!groupId || player.groupId === groupId) && (options?.includeInactive ? true : player.active))
      .map((player): PlayerRecord => {
        // The owner's record stands in for the competitor (#229): its rating is the person's.
        const competitorId = competitorKey(player);
        if (player.accountId) {
          const account = this.state.playerAccounts.find((a) => a.id === player.accountId);
          if (account) {
            return {
              ...player,
              competitorId,
              username: account.username ?? player.username,
              initialRating: account.initialRating,
              rating: account.rating ?? player.rating,
              ratedGamesPlayed: account.ratedGamesPlayed ?? player.ratedGamesPlayed,
              gender: player.gender ?? account.gender ?? null,
              isPublic: account.isPublic ?? true,
              visibilitySettings: account.visibilitySettings,
            };
          }
        } else if (player.guestAccountId) {
          const guest = this.state.guestAccounts.find((g) => g.id === player.guestAccountId);
          if (guest) {
            return {
              ...player,
              competitorId,
              name: guest.name,
              gender: player.gender ?? guest.gender ?? null,
              initialRating: guest.initialRating,
              rating: guest.rating,
              ratedGamesPlayed: guest.ratedGamesPlayed,
              guestShareToken: guest.shareToken,
            };
          }
        }
        return { ...player, competitorId };
      });
    return options?.withGuestShareTokens ? players : withoutGuestShareTokens(players);
  }

  // Guest rule steps (#224): plain loads and saves. GuestIdentityService decides what to do.

  /** The roster row as stored, without the rating copy this store keeps on it (#229). */
  private toRosterEntry(player: PlayerRecord): RosterEntry {
    return {
      id: player.id,
      groupId: player.groupId,
      competitorId: competitorKey(player),
      name: player.name,
      gender: player.gender ?? null,
      active: player.active,
      accountId: player.accountId ?? null,
      guestAccountId: player.guestAccountId ?? null,
      pinned: player.pinned ?? false,
      initialRatingEdited: player.initialRatingEdited ?? false,
    };
  }

  async getRosterEntry(groupId: string, playerId: string): Promise<RosterEntry | null> {
    const entry = this.state.players.find((p) => p.id === playerId && p.groupId === groupId);
    return entry ? this.toRosterEntry(entry) : null;
  }

  async findRosterEntry(groupId: string, owner: RosterOwner): Promise<RosterEntry | null> {
    const entry = this.state.players
      .filter((p) => p.groupId === groupId && ownedBy(p, owner))
      .sort((a, b) => a.id.localeCompare(b.id))[0];
    return entry ? this.toRosterEntry(entry) : null;
  }

  async listGuestProfileEntries(guestAccountId: string): Promise<readonly RosterEntry[]> {
    return this.state.players
      .filter((p) => p.guestAccountId === guestAccountId)
      .sort((a, b) => a.groupId.localeCompare(b.groupId) || a.id.localeCompare(b.id))
      .map((p) => this.toRosterEntry(p));
  }

  async lockGuestAccount(guestAccountId: string): Promise<GuestAccountRecord | null> {
    return this.state.guestAccounts.find((g) => g.id === guestAccountId) ?? null;
  }

  async sharedAGame(playerIds: readonly string[], owner: RosterOwner): Promise<boolean> {
    const ownerPlayerIds = new Set(this.state.players.filter((p) => ownedBy(p, owner)).map((p) => p.id));
    const sides = new Set(playerIds);
    return this.state.matchPlayers.some((mine) =>
      sides.has(mine.playerId) &&
      this.state.matchPlayers.some((other) =>
        other.matchId === mine.matchId && other.playerId !== mine.playerId && ownerPlayerIds.has(other.playerId)));
  }

  async foldPlayerInto(sourcePlayerId: string, targetPlayerId: string): Promise<void> {
    for (const sa of this.state.attendance.filter((a) => a.playerId === sourcePlayerId)) {
      const targetIndex = this.state.attendance.findIndex(
        (a) => a.sessionId === sa.sessionId && a.playerId === targetPlayerId,
      );
      if (targetIndex >= 0) {
        const target = this.state.attendance[targetIndex];
        this.state.attendance[targetIndex] = {
          ...target,
          joinedRound: Math.min(target.joinedRound, sa.joinedRound),
          leftRound: target.leftRound === null || sa.leftRound === null ? null : Math.max(target.leftRound, sa.leftRound),
        };
        this.state.attendance = this.state.attendance.filter(
          (a) => !(a.sessionId === sa.sessionId && a.playerId === sourcePlayerId),
        );
      } else {
        this.state.attendance = this.state.attendance.map((a) =>
          a.sessionId === sa.sessionId && a.playerId === sourcePlayerId ? { ...a, playerId: targetPlayerId } : a,
        );
      }
    }
    for (const sm of this.state.matchPlayers.filter((mp) => mp.playerId === sourcePlayerId)) {
      if (this.state.matchPlayers.some((mp) => mp.matchId === sm.matchId && mp.playerId === targetPlayerId)) {
        this.state.matchPlayers = this.state.matchPlayers.filter(
          (mp) => !(mp.matchId === sm.matchId && mp.playerId === sourcePlayerId),
        );
      } else {
        this.state.matchPlayers = this.state.matchPlayers.map((mp) =>
          mp.matchId === sm.matchId && mp.playerId === sourcePlayerId ? { ...mp, playerId: targetPlayerId } : mp,
        );
      }
    }
    for (const ss of this.state.roundSits.filter((s) => s.playerId === sourcePlayerId)) {
      if (this.state.roundSits.some((s) => s.roundId === ss.roundId && s.playerId === targetPlayerId)) {
        this.state.roundSits = this.state.roundSits.filter(
          (s) => !(s.roundId === ss.roundId && s.playerId === sourcePlayerId),
        );
      } else {
        this.state.roundSits = this.state.roundSits.map((s) =>
          s.roundId === ss.roundId && s.playerId === sourcePlayerId ? { ...s, playerId: targetPlayerId } : s,
        );
      }
    }
    // A sit-out in a round the target now plays in is wrong once the histories are combined.
    const playedRounds = new Set(
      this.state.matchPlayers
        .filter((mp) => mp.playerId === targetPlayerId)
        .map((mp) => this.state.matches.find((m) => m.id === mp.matchId)?.roundId),
    );
    this.state.roundSits = this.state.roundSits.filter(
      (sit) => !(sit.playerId === targetPlayerId && playedRounds.has(sit.roundId)),
    );
    this.state.players = this.state.players.filter((p) => !(p.id === sourcePlayerId && !p.accountId));
    this.repository.writeCount += 1;
  }

  async updateRosterEntry(
    playerId: string,
    changes: RosterEntryChanges,
    options?: { onlyIfGuest?: boolean },
  ): Promise<RosterEntry | null> {
    const index = this.state.players.findIndex((p) => p.id === playerId);
    if (index === -1) return null;
    const current = this.state.players[index];
    if (options?.onlyIfGuest && current.accountId) return null;
    const ownerChanged = "accountId" in changes || "guestAccountId" in changes;
    // A new owner brings its own competitor, so a stored one no longer applies.
    const updated: PlayerRecord = { ...current, ...changes, ...(ownerChanged ? { competitorId: null } : {}) };
    // Keep the denormalized username and share token in step with the owner, as Postgres joins them.
    const withOwner: PlayerRecord = {
      ...updated,
      ...("accountId" in changes
        ? { username: this.state.playerAccounts.find((a) => a.id === changes.accountId)?.username ?? null }
        : {}),
      ...("guestAccountId" in changes
        ? { guestShareToken: this.state.guestAccounts.find((g) => g.id === changes.guestAccountId)?.shareToken ?? null }
        : {}),
    };
    this.state.players[index] = withOwner;
    this.repository.writeCount += 1;
    return this.toRosterEntry(withOwner);
  }

  async deleteGuestAccount(guestAccountId: string, options?: { onlyIfUnused?: boolean }): Promise<void> {
    if (options?.onlyIfUnused && this.state.players.some((p) => p.guestAccountId === guestAccountId)) return;
    // Rows left behind become their own competitor, starting from the profile's values.
    const profile = this.state.guestAccounts.find((g) => g.id === guestAccountId);
    if (profile) {
      this.state.players = this.state.players.map((p) => p.guestAccountId === guestAccountId
        ? { ...p, guestAccountId: null, initialRating: profile.initialRating, rating: profile.rating, ratedGamesPlayed: profile.ratedGamesPlayed }
        : p);
    }
    this.state.guestAccounts = this.state.guestAccounts.filter((g) => g.id !== guestAccountId);
    this.repository.writeCount += 1;
  }

  async setGuestProfileStartingRating(guestAccountId: string, initialRating: number, initialRatingEdited: boolean): Promise<void> {
    this.state.guestAccounts = this.state.guestAccounts.map((g) => (g.id === guestAccountId ? { ...g, initialRating } : g));
    this.state.players = this.state.players.map((p) =>
      p.guestAccountId === guestAccountId ? { ...p, initialRating, initialRatingEdited } : p,
    );
    this.repository.writeCount += 1;
  }
}
