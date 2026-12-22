import { randomBytes } from "node:crypto";
import type { DomainRepository, VersionedUpdate } from "@/lib/domain/repositories";
import type {
  AttendanceRecord,
  EmailVerificationTokenRecord,
  PartnerRequestRecord,
  PasswordResetTokenRecord,
  GroupRecord,
  GroupOrganizerPermissions,
  GroupOrganizerRecord,
  GroupRecapMatch,
  GuestAccountRecord,
  SharedGroupGuestSummary,
  PlayerAccountRecord,
  PlayerGender,
  ProfileVisibilitySettings,
  PlayerRecapMatch,
  PlayerRecapParticipant,
  PlayerSessionHistoryRecord,
  PlayerSynergyRecord,
  PairMatchSynergyResult,
  MatchPlayerRecord,
  LiveStampRound,
  OpenPlaySyncRound,
  MatchRecord,
  MatchResultContext,
  OAuthAccountRecord,
  PlayerRecord,
  RatingSnapshot,
  ReplayMatch,
  RoundRecord,
  RoundCompletionContext,
  RoundSitRecord,
  SessionRecord,
  StartedRoundRecord,
  TournamentRecord,
  ChallengeTemplateRecord,
  GroupTrainingPlanRecord,
  GroupTrainingPlanItemRecord,
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  TrainingResultRecord,
  TrainingResultParticipantRecord,
  PartnerTrainingRequest,
  TrainingProgressSummary,
} from "@/lib/domain/types";
import { updateSynergyState } from "@/lib/synergy/calculator";
import { replayRatings } from "@/lib/domain/rating-replay";
import { replayRatingsAndSynergies } from "@/lib/domain/synergy-replay";
import { calculateWeeklyStreak, getWeekRange } from "@/lib/domain/training-calculator";
import { RepositoryConflictError } from "@/lib/db/postgres-repositories";
import { SYSTEM_CHALLENGE_TEMPLATES } from "@/lib/domain/default-challenges";

interface InMemoryState {
  groups: GroupRecord[];
  playerAccounts: PlayerAccountRecord[];
  guestAccounts: GuestAccountRecord[];
  oauthAccounts: OAuthAccountRecord[];
  passwordResetTokens: PasswordResetTokenRecord[];
  emailVerificationTokens: EmailVerificationTokenRecord[];
  groupOrganizers: { groupId: string; accountId: string }[];
  players: PlayerRecord[];
  sessions: SessionRecord[];
  partnerRequests: PartnerRequestRecord[];
  attendance: AttendanceRecord[];
  rounds: RoundRecord[];
  matches: MatchRecord[];
  matchPlayers: MatchPlayerRecord[];
  roundSits: RoundSitRecord[];
  replayMatches: ReplayMatch[];
  ratingSnapshots: Map<string, readonly RatingSnapshot[]>;
  synergies: PlayerSynergyRecord[];
  tournaments: TournamentRecord[];
  challengeTemplates: ChallengeTemplateRecord[];
  trainingPlans: GroupTrainingPlanRecord[];
  trainingPlanItems: GroupTrainingPlanItemRecord[];
  personalTrainingPlans: PersonalTrainingPlanRecord[];
  personalTrainingPlanItems: PersonalTrainingPlanItemRecord[];
  trainingResults: TrainingResultRecord[];
  trainingParticipants: TrainingResultParticipantRecord[];
}

type InMemorySeed = Partial<Omit<InMemoryState, "ratingSnapshots">> & {
  ratingSnapshots?: ReadonlyMap<string, readonly RatingSnapshot[]>;
};

/** Account lists and searches never carry the password hash or email (matches Postgres). */
function withoutPrivateAccountFields(account: PlayerAccountRecord): PlayerAccountRecord {
  return { ...account, passwordHash: null, email: null, emailVerified: false };
}

export class InMemoryRepositories implements DomainRepository {
  /** Account session versions (#220); accounts start at 0. */
  readonly sessionVersions = new Map<string, number>();
  state: InMemoryState;
  writeCount = 0;
  committedTransactions = 0;

  constructor(seed: InMemorySeed = {}) {
    this.state = {
      groups: structuredClone(seed.groups ?? []),
      playerAccounts: structuredClone(seed.playerAccounts ?? []),
      guestAccounts: structuredClone(seed.guestAccounts ?? []),
      oauthAccounts: structuredClone(seed.oauthAccounts ?? []),
      passwordResetTokens: structuredClone(seed.passwordResetTokens ?? []),
      emailVerificationTokens: structuredClone(seed.emailVerificationTokens ?? []),
      groupOrganizers: structuredClone(seed.groupOrganizers ?? []),
      players: structuredClone(seed.players ?? []),
      sessions: structuredClone(seed.sessions ?? []),
      partnerRequests: structuredClone(seed.partnerRequests ?? []),
      attendance: structuredClone(seed.attendance ?? []),
      rounds: structuredClone(seed.rounds ?? []),
      matches: structuredClone(seed.matches ?? []),
      matchPlayers: structuredClone(seed.matchPlayers ?? []),
      roundSits: structuredClone(seed.roundSits ?? []),
      replayMatches: structuredClone(seed.replayMatches ?? []),
      ratingSnapshots: new Map(seed.ratingSnapshots ?? []),
      synergies: structuredClone(seed.synergies ?? []),
      tournaments: structuredClone(seed.tournaments ?? []),
      challengeTemplates: seed.challengeTemplates
        ? structuredClone(seed.challengeTemplates)
        : SYSTEM_CHALLENGE_TEMPLATES.map((c) => ({
            ...c,
            createdAt: new Date(),
            updatedAt: new Date(),
          })),
      trainingPlans: structuredClone(seed.trainingPlans ?? []),
      trainingPlanItems: structuredClone(seed.trainingPlanItems ?? []),
      personalTrainingPlans: structuredClone(seed.personalTrainingPlans ?? []),
      personalTrainingPlanItems: structuredClone(seed.personalTrainingPlanItems ?? []),
      trainingResults: structuredClone(seed.trainingResults ?? []),
      trainingParticipants: structuredClone(seed.trainingParticipants ?? []),
    };
  }

  async transaction<T>(operation: (repository: DomainRepository) => Promise<T>): Promise<T> {
    const before = structuredClone(this.state);
    const writesBefore = this.writeCount;
    try {
      const result = await operation(this);
      this.committedTransactions += 1;
      return result;
    } catch (error) {
      this.state = before;
      this.writeCount = writesBefore;
      throw error;
    }
  }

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
      this.writeCount += 1;
    }
  }

  async removeGroupOrganizer(groupId: string, accountId: string) {
    this.state.groupOrganizers = this.state.groupOrganizers.filter(
      (item) => !(item.groupId === groupId && item.accountId === accountId),
    );
    this.writeCount += 1;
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
    this.writeCount += 1;
  }

  async getPlayerAccount(accountId: string) {
    return this.state.playerAccounts.find((account) => account.id === accountId) ?? null;
  }

  async getPlayerAccountByUsername(username: string) {
    const normalized = username.trim().toLowerCase();
    return this.state.playerAccounts.find((account) => account.username.toLowerCase() === normalized) ?? null;
  }

  async getPlayerAccountByEmail(email: string) {
    const normalized = email.trim().toLowerCase();
    return this.state.playerAccounts.find((account) => account.email?.trim().toLowerCase() === normalized) ?? null;
  }

  async createPlayerAccount(account: PlayerAccountRecord) {
    const username = account.username.trim().toLowerCase();
    if (this.state.playerAccounts.some((item) => item.username.trim().toLowerCase() === username)) {
      throw new Error("Username already exists");
    }
    if (account.email) {
      const emailNorm = account.email.trim().toLowerCase();
      if (this.state.playerAccounts.some((item) => item.email?.trim().toLowerCase() === emailNorm)) {
        throw new Error("Email already exists");
      }
    }
    this.state.playerAccounts.push(structuredClone({ ...account, username }));
  }

  async updatePlayerAccountName(accountId: string, name: string) {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    account.name = name;
    this.state.players = this.state.players.map((player) =>
      player.accountId === accountId ? { ...player, name } : player,
    );
  }

  async updatePlayerAccountUsername(accountId: string, username: string) {
    const normalized = username.trim().toLowerCase();
    const existing = this.state.playerAccounts.find(
      (account) => account.username.toLowerCase() === normalized && account.id !== accountId,
    );
    if (existing) {
      throw new Error("Username already exists");
    }
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    (account as { username: string }).username = normalized;
  }

  async updatePlayerAccountGender(accountId: string, gender: PlayerGender) {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    account.gender = gender;
    this.state.players = this.state.players.map((player) =>
      player.accountId === accountId ? { ...player, gender } : player,
    );
  }

  async updatePlayerAccountAvatar(accountId: string, avatarColor: string | null, avatarIcon: string | null) {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    account.avatarColor = avatarColor;
    account.avatarIcon = avatarIcon;
    this.state.players = this.state.players.map((player) =>
      player.accountId === accountId ? { ...player, avatarColor, avatarIcon } : player,
    );
    this.writeCount += 1;
  }

  async updatePlayerAccountUiPreferences(
    accountId: string,
    uiPreferences: import("@/lib/preferences/ui-preferences").ResolvedUiPreferences,
  ) {
    const index = this.state.playerAccounts.findIndex((item) => item.id === accountId);
    if (index === -1) return;
    this.state.playerAccounts[index] = {
      ...this.state.playerAccounts[index],
      uiPreferences: structuredClone(uiPreferences),
    };
    this.writeCount += 1;
  }

  async updatePlayerAccountEmail(accountId: string, email: string | null, emailVerified: boolean) {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    account.email = email ? email.trim().toLowerCase() : null;
    account.emailVerified = emailVerified;
    this.writeCount += 1;
  }

  async updatePlayerAccountPassword(accountId: string, passwordHash: string) {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    (account as { passwordHash: string }).passwordHash = passwordHash;
    this.sessionVersions.set(accountId, (this.sessionVersions.get(accountId) ?? 0) + 1);
    this.writeCount += 1;
  }

  async getPlayerSessionVersion(accountId: string): Promise<number | null> {
    if (!this.state.playerAccounts.some((item) => item.id === accountId)) return null;
    return this.sessionVersions.get(accountId) ?? 0;
  }

  async createPasswordResetToken(token: PasswordResetTokenRecord) {
    this.state.passwordResetTokens.push(structuredClone(token));
    this.writeCount += 1;
  }

  async getPasswordResetToken(tokenHash: string) {
    return this.state.passwordResetTokens.find((t) => t.tokenHash === tokenHash) ?? null;
  }

  async deletePasswordResetToken(id: string) {
    const before = this.state.passwordResetTokens.length;
    this.state.passwordResetTokens = this.state.passwordResetTokens.filter((t) => t.id !== id);
    this.writeCount += 1;
    return this.state.passwordResetTokens.length < before;
  }

  async deletePasswordResetTokensForAccount(accountId: string) {
    this.state.passwordResetTokens = this.state.passwordResetTokens.filter((t) => t.accountId !== accountId);
    this.writeCount += 1;
  }

  async createEmailVerificationToken(token: EmailVerificationTokenRecord) {
    this.state.emailVerificationTokens.push(structuredClone(token));
    this.writeCount += 1;
  }

  async getEmailVerificationToken(tokenHash: string) {
    return this.state.emailVerificationTokens.find((t) => t.tokenHash === tokenHash) ?? null;
  }

  async deleteEmailVerificationToken(id: string) {
    const before = this.state.emailVerificationTokens.length;
    this.state.emailVerificationTokens = this.state.emailVerificationTokens.filter((t) => t.id !== id);
    this.writeCount += 1;
    return this.state.emailVerificationTokens.length < before;
  }

  async deleteEmailVerificationTokensForAccount(accountId: string) {
    this.state.emailVerificationTokens = this.state.emailVerificationTokens.filter((t) => t.accountId !== accountId);
    this.writeCount += 1;
  }

  async createOAuthAccount(account: OAuthAccountRecord) {
    const existingIndex = this.state.oauthAccounts.findIndex(
      (a) => a.provider === account.provider && a.providerUserId === account.providerUserId,
    );
    if (existingIndex >= 0) {
      this.state.oauthAccounts[existingIndex] = structuredClone(account);
    } else {
      this.state.oauthAccounts.push(structuredClone(account));
    }
    this.writeCount += 1;
  }

  async getOAuthAccount(provider: string, providerUserId: string) {
    return (
      this.state.oauthAccounts.find(
        (a) => a.provider === provider && a.providerUserId === providerUserId,
      ) ?? null
    );
  }

  async listOAuthAccountsForPlayer(accountId: string) {
    return this.state.oauthAccounts.filter((a) => a.accountId === accountId);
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

  async linkGuestPlayer(groupId: string, playerId: string, accountId: string): Promise<PlayerRecord | null> {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return null;

    const playerIndex = this.state.players.findIndex(
      (item) => item.id === playerId && item.groupId === groupId && !item.accountId,
    );
    if (playerIndex === -1) return null;

    const guestPlayer = this.state.players[playerIndex];
    const oldGuestAccountId = guestPlayer.guestAccountId ?? null;

    // Guard against merging two players who played in the exact same match.
    const guestMatchIds = new Set(
      this.state.matchPlayers.filter((mp) => mp.playerId === playerId).map((mp) => mp.matchId),
    );
    const targetAccountPlayerIds = new Set(
      this.state.players.filter((p) => p.accountId === accountId && p.id !== playerId).map((p) => p.id),
    );
    const hasCollision = this.state.matchPlayers.some(
      (mp) => guestMatchIds.has(mp.matchId) && targetAccountPlayerIds.has(mp.playerId),
    );
    if (hasCollision) {
      throw new Error("Cannot link: these players played in the same match.");
    }

    const existingIndex = this.state.players.findIndex(
      (item) => item.groupId === groupId && item.accountId === accountId,
    );

    if (existingIndex !== -1) {
      const existingPlayer = this.state.players[existingIndex];
      const targetPlayerId = existingPlayer.id;

      // session_attendance
      const sAttendances = this.state.attendance.filter((a) => a.playerId === playerId);
      for (const sa of sAttendances) {
        const targetAttIndex = this.state.attendance.findIndex(
          (a) => a.sessionId === sa.sessionId && a.playerId === targetPlayerId,
        );
        if (targetAttIndex >= 0) {
          const targetAtt = this.state.attendance[targetAttIndex];
          const minJoined = Math.min(targetAtt.joinedRound, sa.joinedRound);
          const mergedLeft =
            targetAtt.leftRound === null || sa.leftRound === null
              ? null
              : Math.max(targetAtt.leftRound, sa.leftRound);
          this.state.attendance[targetAttIndex] = {
            ...targetAtt,
            joinedRound: minJoined,
            leftRound: mergedLeft,
          };
          this.state.attendance = this.state.attendance.filter(
            (a) => !(a.sessionId === sa.sessionId && a.playerId === playerId),
          );
        } else {
          this.state.attendance = this.state.attendance.map((a) =>
            a.sessionId === sa.sessionId && a.playerId === playerId
              ? { ...a, playerId: targetPlayerId }
              : a,
          );
        }
      }

      // match_players
      const sMatchPlayers = this.state.matchPlayers.filter((mp) => mp.playerId === playerId);
      for (const sm of sMatchPlayers) {
        const existsTarget = this.state.matchPlayers.some(
          (mp) => mp.matchId === sm.matchId && mp.playerId === targetPlayerId,
        );
        if (existsTarget) {
          this.state.matchPlayers = this.state.matchPlayers.filter(
            (mp) => !(mp.matchId === sm.matchId && mp.playerId === playerId),
          );
        } else {
          this.state.matchPlayers = this.state.matchPlayers.map((mp) =>
            mp.matchId === sm.matchId && mp.playerId === playerId
              ? { ...mp, playerId: targetPlayerId }
              : mp,
          );
        }
      }

      // round_sits
      const sSits = this.state.roundSits.filter((s) => s.playerId === playerId);
      for (const ss of sSits) {
        const existsTarget = this.state.roundSits.some(
          (s) => s.roundId === ss.roundId && s.playerId === targetPlayerId,
        );
        if (existsTarget) {
          this.state.roundSits = this.state.roundSits.filter(
            (s) => !(s.roundId === ss.roundId && s.playerId === playerId),
          );
        } else {
          this.state.roundSits = this.state.roundSits.map((s) =>
            s.roundId === ss.roundId && s.playerId === playerId
              ? { ...s, playerId: targetPlayerId }
              : s,
          );
        }
      }

      // Delete duplicate guest player from players state
      this.state.players = this.state.players.filter((p) => p.id !== playerId);

      // Update target existing player
      const updatedExisting: PlayerRecord = {
        ...existingPlayer,
        active: true,
        gender: existingPlayer.gender ?? guestPlayer.gender ?? account.gender ?? null,
        name: account.name,
        username: account.username,
      };

      const finalExistingIndex = this.state.players.findIndex((p) => p.id === targetPlayerId);
      if (finalExistingIndex !== -1) {
        this.state.players[finalExistingIndex] = updatedExisting;
      }

      if (oldGuestAccountId && !this.state.players.some((p) => p.guestAccountId === oldGuestAccountId)) {
        this.state.guestAccounts = this.state.guestAccounts.filter((g) => g.id !== oldGuestAccountId);
      }

      await replayRatingsAndSynergies(groupId, this);

      return this.state.players.find((p) => p.id === targetPlayerId) ?? updatedExisting;
    }

    const updated: PlayerRecord = {
      ...guestPlayer,
      accountId: account.id,
      guestAccountId: null,
      guestShareToken: null,
      username: account.username,
      name: account.name,
      gender: guestPlayer.gender ?? account.gender ?? null,
      initialRating: account.initialRating,
      rating: account.rating ?? account.initialRating,
      ratedGamesPlayed: account.ratedGamesPlayed ?? 0,
      active: true,
    };
    this.state.players[playerIndex] = updated;
    if (oldGuestAccountId && !this.state.players.some((p) => p.guestAccountId === oldGuestAccountId)) {
      this.state.guestAccounts = this.state.guestAccounts.filter((g) => g.id !== oldGuestAccountId);
    }
    await replayRatingsAndSynergies(groupId, this);
    return this.state.players[playerIndex] ?? updated;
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
    const matchById = new Map(this.state.matches.map((m) => [m.id, m]));
    const roundById = new Map(this.state.rounds.map((r) => [r.id, r]));
    const sessionIds = new Set<string>();
    let wins = 0;
    let losses = 0;

    for (const mp of this.state.matchPlayers) {
      if (!playerIds.has(mp.playerId)) continue;
      const match = matchById.get(mp.matchId);
      if (!match || match.status !== "completed") continue;
      if (match.team1Score === null || match.team2Score === null) continue;
      const round = roundById.get(match.roundId);
      if (round) sessionIds.add(round.sessionId);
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
      this.writeCount += 1;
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
    this.writeCount += 1;
    return created;
  }

  async linkGuestToGuestAccount(
    groupId: string,
    playerId: string,
    targetGuestAccountId: string,
    options?: { startingRatingSource?: "source" | "target" },
  ): Promise<PlayerRecord | null> {
    const targetGuest = this.state.guestAccounts.find((g) => g.id === targetGuestAccountId);
    if (!targetGuest) return null;

    const sourceIndex = this.state.players.findIndex(
      (p) => p.id === playerId && p.groupId === groupId && !p.accountId,
    );
    if (sourceIndex === -1) return null;
    const sourcePlayer = this.state.players[sourceIndex];
    const oldGuestAccountId = sourcePlayer.guestAccountId ?? null;
    const sourceGuest = oldGuestAccountId
      ? this.state.guestAccounts.find((g) => g.id === oldGuestAccountId)
      : undefined;
    const sourceInitialRating = sourceGuest?.initialRating ?? sourcePlayer.initialRating;
    const chosenInitialRating =
      options?.startingRatingSource === "source" ? sourceInitialRating : targetGuest.initialRating;
    const combinedInitialRatingEdited = this.state.players.some(
      (p) =>
        p.initialRatingEdited === true &&
        (p.id === playerId ||
          p.guestAccountId === targetGuestAccountId ||
          (oldGuestAccountId !== null && p.guestAccountId === oldGuestAccountId)),
    );

    if (oldGuestAccountId === targetGuestAccountId) {
      return { ...sourcePlayer, guestShareToken: targetGuest.shareToken };
    }

    const sourcePlayerIds = new Set(
      this.state.players
        .filter((p) => (oldGuestAccountId ? p.guestAccountId === oldGuestAccountId : p.id === playerId))
        .map((p) => p.id),
    );
    const targetPlayerIds = new Set(
      this.state.players
        .filter((p) => p.guestAccountId === targetGuestAccountId && p.id !== playerId)
        .map((p) => p.id),
    );
    if (
      this.state.matchPlayers.some(
        (mp) =>
          sourcePlayerIds.has(mp.playerId) &&
          this.state.matchPlayers.some(
            (other) => other.matchId === mp.matchId && targetPlayerIds.has(other.playerId),
          ),
      )
    ) {
      throw new Error("Cannot link: these players played in the same match.");
    }

    const sourcePlayers = this.state.players.filter((p) => sourcePlayerIds.has(p.id));
    let resultPlayerId = playerId;
    for (const source of sourcePlayers) {
      const target = this.state.players.find(
        (p) => p.groupId === source.groupId && p.guestAccountId === targetGuestAccountId,
      );

      if (target) {
        if (source.id === playerId) resultPlayerId = target.id;

        const sourceAttendance = this.state.attendance.filter((a) => a.playerId === source.id);
        for (const attendance of sourceAttendance) {
          const targetAttendance = this.state.attendance.find(
            (a) => a.sessionId === attendance.sessionId && a.playerId === target.id,
          );
          if (targetAttendance) {
            this.state.attendance = this.state.attendance.filter(
              (a) => !(a.sessionId === attendance.sessionId && a.playerId === source.id),
            );
            this.state.attendance = this.state.attendance.map((a) =>
              a.sessionId === attendance.sessionId && a.playerId === target.id
                ? {
                    ...a,
                    joinedRound: Math.min(a.joinedRound, attendance.joinedRound),
                    leftRound:
                      a.leftRound === null || attendance.leftRound === null
                        ? null
                        : Math.max(a.leftRound, attendance.leftRound),
                  }
                : a,
            );
          } else {
            this.state.attendance = this.state.attendance.map((a) =>
              a.playerId === source.id ? { ...a, playerId: target.id } : a,
            );
          }
        }

        this.state.matchPlayers = this.state.matchPlayers.map((mp) =>
          mp.playerId === source.id ? { ...mp, playerId: target.id } : mp,
        );
        const sourceSits = this.state.roundSits.filter((sit) => sit.playerId === source.id);
        for (const sit of sourceSits) {
          const hasTargetSit = this.state.roundSits.some(
            (other) => other.roundId === sit.roundId && other.playerId === target.id,
          );
          this.state.roundSits = hasTargetSit
            ? this.state.roundSits.filter((other) => !(other.roundId === sit.roundId && other.playerId === source.id))
            : this.state.roundSits.map((other) =>
                other.playerId === source.id ? { ...other, playerId: target.id } : other,
              );
        }
        this.state.players = this.state.players.filter((p) => p.id !== source.id);
        this.state.players = this.state.players.map((p) =>
          p.id === target.id
            ? {
                ...p,
                active: true,
                name: targetGuest.name,
                gender: p.gender ?? source.gender ?? targetGuest.gender ?? null,
                guestShareToken: targetGuest.shareToken,
              }
            : p,
        );
      } else {
        this.state.players = this.state.players.map((p) =>
          p.id === source.id
            ? {
                ...p,
                guestAccountId: targetGuestAccountId,
                guestShareToken: targetGuest.shareToken,
                name: targetGuest.name,
                gender: p.gender ?? targetGuest.gender ?? null,
                initialRating: chosenInitialRating,
                initialRatingEdited: combinedInitialRatingEdited,
              }
            : p,
        );
      }
    }

    (targetGuest as { initialRating: number }).initialRating = chosenInitialRating;
    for (const p of this.state.players) {
      if (p.guestAccountId === targetGuestAccountId) {
        Object.assign(p, {
          initialRating: chosenInitialRating,
          initialRatingEdited: combinedInitialRatingEdited,
        });
      }
    }

    if (oldGuestAccountId && !this.state.players.some((p) => p.guestAccountId === oldGuestAccountId)) {
      this.state.guestAccounts = this.state.guestAccounts.filter((g) => g.id !== oldGuestAccountId);
    }

    await replayRatings(groupId, this);
    return this.state.players.find((p) => p.id === resultPlayerId && p.groupId === groupId) ?? null;
  }

  async claimGuestAccount(
    guestAccountId: string,
    accountId: string,
  ): Promise<{ username: string; mergedGroupIds: readonly string[] } | null> {
    const account = this.state.playerAccounts.find((a) => a.id === accountId);
    if (!account) return null;
    const guest = this.state.guestAccounts.find((g) => g.id === guestAccountId);
    if (!guest) return null;

    const guestPlayers = this.state.players.filter(
      (p) => p.guestAccountId === guestAccountId && !p.accountId,
    );
    const guestPlayerIds = new Set(guestPlayers.map((p) => p.id));
    const accountPlayerIds = new Set(
      this.state.players.filter((p) => p.accountId === accountId).map((p) => p.id),
    );
    const guestMatchIds = new Set(
      this.state.matchPlayers
        .filter((mp) => guestPlayerIds.has(mp.playerId))
        .map((mp) => mp.matchId),
    );
    const hasCollision = this.state.matchPlayers.some(
      (mp) => guestMatchIds.has(mp.matchId) && accountPlayerIds.has(mp.playerId),
    );
    if (hasCollision) {
      throw new Error("Cannot claim: this guest and your account played in the same match.");
    }

    const mergedGroupIds: string[] = [];
    for (const gp of guestPlayers) {
      mergedGroupIds.push(gp.groupId);
      await this.linkGuestPlayer(gp.groupId, gp.id, accountId);
    }

    this.state.guestAccounts = this.state.guestAccounts.filter((g) => g.id !== guestAccountId);
    await replayRatingsAndSynergies(mergedGroupIds[0] ?? "", this);

    return {
      username: account.username,
      mergedGroupIds,
    };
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
    return this.addPlayerToGroup(accountId, groupId);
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

  async listPlayerSessionHistory(accountId: string): Promise<readonly PlayerSessionHistoryRecord[]> {
    const memberships = this.state.players.filter((player) => player.accountId === accountId);
    const account = this.state.playerAccounts.find(item => item.id === accountId);
    const memberIds = new Set(memberships.map(player => player.id));
    const ratingHistory = this.state.matchPlayers.flatMap(member => {
      const match = this.state.matches.find(item => item.id === member.matchId);
      return memberIds.has(member.playerId) && member.ratingAfter != null && match?.status === "completed" && match.rated !== false && match.completedAt
        ? [{ rating: member.ratingAfter, completedAt: match.completedAt, matchId: match.id }]
        : [];
    }).toSorted((a, b) => b.completedAt.getTime() - a.completedAt.getTime() || b.matchId.localeCompare(a.matchId));
    const history: PlayerSessionHistoryRecord[] = [];
    for (const player of memberships) {
      const group = this.state.groups.find((item) => item.id === player.groupId);
      const sessionIds = new Set<string>();
      for (const entry of this.state.attendance.filter((entry) => entry.playerId === player.id)) {
        sessionIds.add(entry.sessionId);
      }
      for (const matchPlayer of this.state.matchPlayers.filter((mp) => mp.playerId === player.id)) {
        const match = this.state.matches.find((m) => m.id === matchPlayer.matchId);
        if (match) {
          const round = this.state.rounds.find((r) => r.id === match.roundId);
          if (round) {
            sessionIds.add(round.sessionId);
          }
        }
      }
      for (const sId of sessionIds) {
        const session = this.state.sessions.find((item) => item.id === sId);
        if (!session || !group) continue;
        const rounds = this.state.rounds.filter((round) => round.sessionId === session.id);
        const roundIds = new Set(rounds.map((round) => round.id));
        const matchIds = new Set(this.state.matches.filter((match) => roundIds.has(match.roundId) && match.status === "completed").map((match) => match.id));
        let wins = 0;
        let losses = 0;
        const prior = ratingHistory.find(item => item.completedAt.getTime() <= session.startedAt.getTime());
        let rating = prior?.rating ?? account?.initialRating ?? player.initialRating;
        const playerMatches = this.state.matchPlayers
          .filter((membership) => membership.playerId === player.id && matchIds.has(membership.matchId))
          .sort((first, second) => (this.state.matches.find((match) => match.id === first.matchId)?.completedAt?.getTime() ?? 0) - (this.state.matches.find((match) => match.id === second.matchId)?.completedAt?.getTime() ?? 0) || first.matchId.localeCompare(second.matchId));
        for (const matchPlayer of playerMatches) {
          const match = this.state.matches.find((item) => item.id === matchPlayer.matchId);
          if (!match || match.team1Score === null || match.team2Score === null) continue;
          const won = (matchPlayer.team === 1 && match.team1Score > match.team2Score) || (matchPlayer.team === 2 && match.team2Score > match.team1Score);
          if (won) wins += 1;
          else losses += 1;
          if (match.rated !== false && matchPlayer.ratingAfter != null) rating = matchPlayer.ratingAfter;
        }
        history.push({
          sessionId: session.id,
          groupId: group.id,
          groupName: group.name,
          startedAt: session.startedAt,
          wins,
          losses,
          rating,
          type: session.type ?? "regular",
          sessionName: session.name ?? null,
        });
      }
    }
    return history.sort((first, second) => second.startedAt.getTime() - first.startedAt.getTime());
  }

  async listPlayerRecapMatches(accountId: string, year: number): Promise<readonly PlayerRecapMatch[]> {
    const yearStart = Date.UTC(year, 0, 1, 0, 0, 0, 0);
    const yearEnd = Date.UTC(year + 1, 0, 1, 0, 0, 0, 0);
    const playerIds = new Set(this.state.players.filter((p) => p.accountId === accountId).map((p) => p.id));
    if (playerIds.size === 0) return [];

    const results: PlayerRecapMatch[] = [];
    for (const mpSelf of this.state.matchPlayers) {
      if (!playerIds.has(mpSelf.playerId)) continue;
      const match = this.state.matches.find((m) => m.id === mpSelf.matchId);
      if (!match || match.status !== "completed" || match.team1Score === null || match.team2Score === null) continue;
      const round = this.state.rounds.find((r) => r.id === match.roundId);
      if (!round) continue;
      const session = this.state.sessions.find((s) => s.id === round.sessionId);
      if (!session) continue;
      const group = this.state.groups.find((g) => g.id === session.groupId);
      if (!group) continue;
      const completedAt = match.completedAt ?? session.startedAt;
      const time = completedAt.getTime();
      if (time < yearStart || time >= yearEnd) continue;

      const participants: PlayerRecapParticipant[] = this.state.matchPlayers
        .filter((mp) => mp.matchId === match.id)
        .map((mp) => {
          const player = this.state.players.find((p) => p.id === mp.playerId);
          const account = player?.accountId
            ? this.state.playerAccounts.find((a) => a.id === player.accountId)
            : undefined;
          return {
            playerId: mp.playerId,
            accountId: player?.accountId ?? null,
            name: account?.name ?? player?.name ?? "Unknown Player",
            username: account?.username ?? null,
            avatarColor: account?.avatarColor ?? null,
            avatarIcon: account?.avatarIcon ?? null,
            team: mp.team,
            ratingBefore: mp.ratingBefore,
            ratingAfter: mp.ratingAfter,
          };
        })
        .sort((a, b) => a.team - b.team || a.playerId.localeCompare(b.playerId));

      results.push({
        matchId: match.id,
        sessionId: session.id,
        groupId: group.id,
        groupName: group.name,
        completedAt,
        rated: match.rated !== false,
        playerTeam: mpSelf.team,
        team1Score: match.team1Score,
        team2Score: match.team2Score,
        ratingBefore: mpSelf.ratingBefore,
        ratingAfter: mpSelf.ratingAfter,
        participants,
      });
    }

    return results.sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime() || a.matchId.localeCompare(b.matchId));
  }

  async listGroupRecapMatches(groupId: string, year: number): Promise<readonly GroupRecapMatch[]> {
    const yearStart = Date.UTC(year, 0, 1, 0, 0, 0, 0);
    const yearEnd = Date.UTC(year + 1, 0, 1, 0, 0, 0, 0);
    const results: GroupRecapMatch[] = [];

    for (const match of this.state.matches) {
      if (match.status !== "completed" || match.team1Score === null || match.team2Score === null) continue;
      const round = this.state.rounds.find((r) => r.id === match.roundId);
      if (!round) continue;
      const session = this.state.sessions.find((s) => s.id === round.sessionId);
      if (!session || session.groupId !== groupId) continue;
      const completedAt = match.completedAt ?? session.startedAt;
      const time = completedAt.getTime();
      if (time < yearStart || time >= yearEnd) continue;

      const participants: PlayerRecapParticipant[] = this.state.matchPlayers
        .filter((mp) => mp.matchId === match.id)
        .map((mp) => {
          const player = this.state.players.find((p) => p.id === mp.playerId);
          const account = player?.accountId
            ? this.state.playerAccounts.find((a) => a.id === player.accountId)
            : undefined;
          return {
            playerId: mp.playerId,
            accountId: player?.accountId ?? null,
            name: account?.name ?? player?.name ?? "Unknown Player",
            username: account?.username ?? null,
            avatarColor: account?.avatarColor ?? null,
            avatarIcon: account?.avatarIcon ?? null,
            team: mp.team,
            ratingBefore: mp.ratingBefore,
            ratingAfter: mp.ratingAfter,
          };
        })
        .sort((a, b) => a.team - b.team || a.playerId.localeCompare(b.playerId));

      results.push({
        matchId: match.id,
        groupId,
        completedAt,
        rated: match.rated !== false,
        team1Score: match.team1Score,
        team2Score: match.team2Score,
        participants,
      });
    }

    return results.sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime() || a.matchId.localeCompare(b.matchId));
  }

  async updateGroupVisibility(groupId: string, isPublic: boolean) {
    const group = this.state.groups.find((item) => item.id === groupId);
    if (group) this.state.groups = this.state.groups.map((item) => item.id === groupId ? { ...item, isPublic } : item);
  }

  async updateGroupName(groupId: string, name: string) {
    const group = this.state.groups.find((item) => item.id === groupId);
    if (group) {
      this.state.groups = this.state.groups.map((item) => item.id === groupId ? { ...item, name } : item);
      this.writeCount += 1;
    }
  }

  async updateGroupOrganizerPermissions(groupId: string, permissions: GroupOrganizerPermissions) {
    const group = this.state.groups.find((item) => item.id === groupId);
    if (group) {
      this.state.groups = this.state.groups.map((item) => item.id === groupId ? { ...item, organizerPermissions: permissions } : item);
      this.writeCount += 1;
    }
  }

  async deleteGroup(groupId: string) {
    this.state.groups = this.state.groups.filter((g) => g.id !== groupId);
    this.state.groupOrganizers = this.state.groupOrganizers.filter((o) => o.groupId !== groupId);
    const sessionIds = new Set(this.state.sessions.filter((s) => s.groupId === groupId).map((s) => s.id));
    this.state.sessions = this.state.sessions.filter((s) => s.groupId !== groupId);
    const roundIds = new Set(this.state.rounds.filter((r) => sessionIds.has(r.sessionId)).map((r) => r.id));
    this.state.rounds = this.state.rounds.filter((r) => !sessionIds.has(r.sessionId));
    const matchIds = new Set(this.state.matches.filter((m) => roundIds.has(m.roundId)).map((m) => m.id));
    this.state.matches = this.state.matches.filter((m) => !roundIds.has(m.roundId));
    this.state.matchPlayers = this.state.matchPlayers.filter((mp) => !matchIds.has(mp.matchId));
    this.state.roundSits = this.state.roundSits.filter((rs) => !roundIds.has(rs.roundId));
    this.state.attendance = this.state.attendance.filter((a) => !sessionIds.has(a.sessionId));
    this.state.players = this.state.players.filter((p) => p.groupId !== groupId);
    this.writeCount += 1;
  }

  async insertGroup(group: GroupRecord) {
    this.state.groups.push(structuredClone(group));
    this.writeCount += 1;
  }

  async listSessions(groupId: string) {
    return this.state.sessions
      .filter((session) => session.groupId === groupId)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  }

  async createPlayer(player: PlayerRecord) {
    const cloned = structuredClone(player);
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
    this.writeCount += 1;
  }

  async updatePlayer(player: Partial<PlayerRecord> & { id: string; groupId: string }) {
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
      if (player.initialRating !== undefined) {
        Object.assign(existing, { initialRating: player.initialRating });
        if (existing.accountId) {
          const account = this.state.playerAccounts.find((a) => a.id === existing.accountId);
          if (account) (account as { initialRating: number }).initialRating = player.initialRating;
          for (const p of this.state.players) {
            if (p.accountId === existing.accountId) {
              Object.assign(p, { initialRating: player.initialRating });
            }
          }
        } else if (guestAccount) {
          (guestAccount as { initialRating: number }).initialRating = player.initialRating;
          for (const p of this.state.players) {
            if (p.guestAccountId === guestAccount.id) {
              Object.assign(p, { initialRating: player.initialRating });
            }
          }
        }
      }
      this.writeCount += 1;
    }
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
    const gamesPlayed = player.ratedGamesPlayed ?? 0;

    if (isGuest && !hasMatches && gamesPlayed === 0) {
      this.state.roundSits = this.state.roundSits.filter((s) => s.playerId !== playerId);
      this.state.attendance = this.state.attendance.filter((a) => a.playerId !== playerId);
      this.state.players = this.state.players.filter((p) => !(p.id === playerId && p.groupId === groupId));
      this.writeCount += 1;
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
    this.writeCount += 1;
    return true;
  }

  async deletePlayer(playerId: string, groupId: string) {
    await this.removePlayerFromGroup(playerId, groupId);
  }

  async mergeGuestPlayers(
    groupId: string,
    targetPlayerId: string,
    sourcePlayerIds: readonly string[],
    mergedName: string,
  ): Promise<PlayerRecord> {
    const targetPlayer = this.state.players.find((p) => p.id === targetPlayerId && p.groupId === groupId);
    if (!targetPlayer || targetPlayer.accountId) {
      throw new Error("Target player is not a valid guest player in this group.");
    }

    for (const sId of sourcePlayerIds) {
      if (sId === targetPlayerId) continue;
      const sPlayer = this.state.players.find((p) => p.id === sId && p.groupId === groupId);
      if (!sPlayer || sPlayer.accountId) {
        throw new Error("One or more players to merge are not valid guest players in this group.");
      }

      // session_attendance
      const sAttendances = this.state.attendance.filter((a) => a.playerId === sId);
      for (const sa of sAttendances) {
        const targetAttIndex = this.state.attendance.findIndex(
          (a) => a.sessionId === sa.sessionId && a.playerId === targetPlayerId,
        );
        if (targetAttIndex >= 0) {
          const targetAtt = this.state.attendance[targetAttIndex];
          const minJoined = Math.min(targetAtt.joinedRound, sa.joinedRound);
          const mergedLeft =
            targetAtt.leftRound === null || sa.leftRound === null
              ? null
              : Math.max(targetAtt.leftRound, sa.leftRound);
          this.state.attendance[targetAttIndex] = {
            ...targetAtt,
            joinedRound: minJoined,
            leftRound: mergedLeft,
          };
          this.state.attendance = this.state.attendance.filter(
            (a) => !(a.sessionId === sa.sessionId && a.playerId === sId),
          );
        } else {
          this.state.attendance = this.state.attendance.map((a) =>
            a.sessionId === sa.sessionId && a.playerId === sId
              ? { ...a, playerId: targetPlayerId }
              : a,
          );
        }
      }

      // match_players
      const sMatchPlayers = this.state.matchPlayers.filter((mp) => mp.playerId === sId);
      for (const sm of sMatchPlayers) {
        const existsTarget = this.state.matchPlayers.some(
          (mp) => mp.matchId === sm.matchId && mp.playerId === targetPlayerId,
        );
        if (existsTarget) {
          this.state.matchPlayers = this.state.matchPlayers.filter(
            (mp) => !(mp.matchId === sm.matchId && mp.playerId === sId),
          );
        } else {
          this.state.matchPlayers = this.state.matchPlayers.map((mp) =>
            mp.matchId === sm.matchId && mp.playerId === sId
              ? { ...mp, playerId: targetPlayerId }
              : mp,
          );
        }
      }

      // round_sits
      const sSits = this.state.roundSits.filter((s) => s.playerId === sId);
      for (const ss of sSits) {
        const existsTarget = this.state.roundSits.some(
          (s) => s.roundId === ss.roundId && s.playerId === targetPlayerId,
        );
        if (existsTarget) {
          this.state.roundSits = this.state.roundSits.filter(
            (s) => !(s.roundId === ss.roundId && s.playerId === sId),
          );
        } else {
          this.state.roundSits = this.state.roundSits.map((s) =>
            s.roundId === ss.roundId && s.playerId === sId
              ? { ...s, playerId: targetPlayerId }
              : s,
          );
        }
      }

      // Delete duplicate guest player from players state
      this.state.players = this.state.players.filter((p) => p.id !== sId);
    }

    // Update target player name
    const targetIndex = this.state.players.findIndex((p) => p.id === targetPlayerId);
    this.state.players[targetIndex] = {
      ...this.state.players[targetIndex],
      name: mergedName.trim(),
    };

    // Replay ratings
    await replayRatings(groupId, this);

    this.writeCount += 1;
    // Postgres returns the raw roster row without its guest profile id; match it (#224).
    return { ...this.state.players.find((p) => p.id === targetPlayerId)!, guestAccountId: null };
  }


  async lockPartnerRequests(sessionId: string): Promise<void> { void sessionId; /* Database serialization is covered in Postgres. */ }
  async lockGroupSessionStart(groupId: string): Promise<void> { void groupId; /* Database serialization is covered in Postgres. */ }
  async listPartnerRequests(sessionId: string): Promise<readonly PartnerRequestRecord[]> {
    return this.state.partnerRequests.filter(request => request.sessionId === sessionId)
      .toSorted((a, b) => Number(b.status === "pending") - Number(a.status === "pending") || b.createdAt.getTime() - a.createdAt.getTime());
  }
  async getPartnerRequest(requestId: string): Promise<PartnerRequestRecord | null> {
    return this.state.partnerRequests.find(request => request.id === requestId) ?? null;
  }
  async insertPartnerRequest(request: PartnerRequestRecord): Promise<void> {
    if (this.state.partnerRequests.some(item => item.id === request.id || (item.sessionId === request.sessionId && item.status === "pending" && (item.requesterPlayerId === request.requesterPlayerId || [item.requesterPlayerId, item.partnerPlayerId].sort().join(":") === [request.requesterPlayerId, request.partnerPlayerId].sort().join(":"))))) throw new Error("A request is already pending.");
    this.state.partnerRequests.push(structuredClone(request));
    this.writeCount++;
  }
  async updatePartnerRequest(request: PartnerRequestRecord, expectedVersion: number): Promise<PartnerRequestRecord> {
    const index = this.state.partnerRequests.findIndex(item => item.id === request.id && item.version === expectedVersion);
    if (index === -1) throw new RepositoryConflictError("The request changed. Refresh and try again.");
    const saved = { ...request, version: expectedVersion + 1 };
    this.state.partnerRequests[index] = structuredClone(saved);
    this.writeCount++;
    return saved;
  }

  async getSession(sessionId: string) {
    return this.state.sessions.find((session) => session.id === sessionId) ?? null;
  }

  async listPlayers(groupId?: string, options?: { includeInactive?: boolean }) {
    return this.state.players
      .filter((player) => (!groupId || player.groupId === groupId) && (options?.includeInactive ? true : player.active))
      .map((player) => {
        if (player.accountId) {
          const account = this.state.playerAccounts.find((a) => a.id === player.accountId);
          if (account) {
            return {
              ...player,
              username: account.username ?? player.username,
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
              name: guest.name,
              gender: player.gender ?? guest.gender ?? null,
              initialRating: guest.initialRating,
              rating: guest.rating,
              ratedGamesPlayed: guest.ratedGamesPlayed,
              guestShareToken: guest.shareToken,
            };
          }
        }
        return player;
      });
  }

  async listAttendance(sessionId: string) {
    return this.state.attendance.filter((item) => item.sessionId === sessionId);
  }

  async listLiveStampRounds(sessionId: string): Promise<readonly LiveStampRound[]> {
    return (await this.listStartedRounds(sessionId)).map(({ round, matches }) => ({ round, matches }));
  }

  async listOpenPlaySyncRounds(sessionId: string): Promise<readonly OpenPlaySyncRound[]> {
    return this.state.rounds
      .filter((round) => round.sessionId === sessionId)
      .toSorted((a, b) => a.roundNumber - b.roundNumber)
      .map((round) => {
        const matches = this.state.matches.filter((match) => match.roundId === round.id);
        const matchIds = new Set(matches.map((match) => match.id));
        return { round, matches, matchPlayers: this.state.matchPlayers.filter((item) => matchIds.has(item.matchId)) };
      });
  }

  async listStartedRounds(sessionId: string): Promise<readonly StartedRoundRecord[]> {
    return this.state.rounds
      .filter((round) => round.sessionId === sessionId)
      .map((round) => {
        const matches = this.state.matches.filter((match) => match.roundId === round.id);
        const matchIds = new Set(matches.map((match) => match.id));
        return {
          round,
          matches,
          matchPlayers: this.state.matchPlayers.filter((item) => matchIds.has(item.matchId)),
          sits: this.state.roundSits.filter((sit) => sit.roundId === round.id),
        };
      });
  }

  async getRound(roundId: string) {
    return this.state.rounds.find((round) => round.id === roundId) ?? null;
  }

  async getRoundCompletionContext(roundId: string): Promise<RoundCompletionContext | null> {
    const round = this.state.rounds.find(item => item.id === roundId);
    if (!round) return null;
    return { round, pendingMatches: this.state.matches
      .filter(match => match.roundId === roundId && match.status === "pending")
      .sort((a, b) => a.courtNumber - b.courtNumber)
      .map(match => ({ match, playerCount: this.state.matchPlayers.filter(player => player.matchId === match.id).length })) };
  }

  async getMatch(matchId: string) {
    return this.state.matches.find((match) => match.id === matchId) ?? null;
  }

  async insertSession(session: SessionRecord, attendance: readonly AttendanceRecord[]) {
    this.state.sessions.push(structuredClone(session));
    this.state.attendance.push(...structuredClone(attendance));
    this.writeCount += 1;
  }

  async updateSession(session: SessionRecord, expectedVersion: number): Promise<SessionRecord> {
    const index = this.state.sessions.findIndex((item) => item.id === session.id && item.version === expectedVersion);
    if (index === -1) throw new RepositoryConflictError();
    const saved = { ...session, version: expectedVersion + 1 };
    this.state.sessions[index] = structuredClone(saved);
    this.writeCount += 1;
    return saved;
  }

  async updateSessionName(sessionId: string, name: string) {
    const session = this.state.sessions.find((item) => item.id === sessionId);
    if (session) {
      session.name = name;
      this.writeCount += 1;
    }
  }

  async deleteSession(sessionId: string, groupId: string): Promise<void> {
    if (this.state.sessions.some(session => session.id === sessionId && session.groupId === groupId)) this.state.partnerRequests = this.state.partnerRequests.filter(request => request.sessionId !== sessionId);
    const session = this.state.sessions.find((s) => s.id === sessionId && s.groupId === groupId);
    if (!session) return;

    const sessionRoundIds = new Set(this.state.rounds.filter((r) => r.sessionId === sessionId).map((r) => r.id));
    const sessionMatchIds = new Set(this.state.matches.filter((m) => sessionRoundIds.has(m.roundId)).map((m) => m.id));

    this.state.sessions = this.state.sessions.filter((s) => s.id !== sessionId);
    this.state.attendance = this.state.attendance.filter((a) => a.sessionId !== sessionId);
    this.state.matchPlayers = this.state.matchPlayers.filter((mp) => !sessionMatchIds.has(mp.matchId));
    this.state.roundSits = this.state.roundSits.filter((rs) => !sessionRoundIds.has(rs.roundId));
    this.state.matches = this.state.matches.filter((m) => !sessionRoundIds.has(m.roundId));
    this.state.rounds = this.state.rounds.filter((r) => !sessionRoundIds.has(r.id));
    this.writeCount += 1;
  }

  async saveAttendance(attendance: AttendanceRecord) {
    const index = this.state.attendance.findIndex(
      (item) =>
        item.sessionId === attendance.sessionId && item.playerId === attendance.playerId,
    );
    const nextRecord: AttendanceRecord = {
      ...attendance,
      joinedAt: attendance.joinedAt ?? (index !== -1 ? (this.state.attendance[index].joinedAt ?? null) : null),
      leftAt: attendance.leftRound === null ? null : (attendance.leftAt ?? null),
    };
    if (index === -1) this.state.attendance.push(structuredClone(nextRecord));
    else this.state.attendance[index] = structuredClone(nextRecord);
    this.writeCount += 1;
  }

  async addRoundSit(roundId: string, playerId: string) {
    const exists = this.state.roundSits.some(
      (sit) => sit.roundId === roundId && sit.playerId === playerId,
    );
    if (!exists) {
      this.state.roundSits.push({ roundId, playerId });
      this.writeCount += 1;
    }
  }

  async removeRoundSit(roundId: string, playerId: string) {
    const before = this.state.roundSits.length;
    this.state.roundSits = this.state.roundSits.filter(
      (sit) => !(sit.roundId === roundId && sit.playerId === playerId),
    );
    if (this.state.roundSits.length !== before) this.writeCount += 1;
  }

  async insertStartedRound(record: StartedRoundRecord) {
    this.state.rounds.push(structuredClone(record.round));
    this.state.matches.push(...structuredClone(record.matches));
    this.state.matchPlayers.push(...structuredClone(record.matchPlayers));
    this.state.roundSits.push(...structuredClone(record.sits));
    this.writeCount += 1;
  }

  async insertMatch(match: MatchRecord, matchPlayers: readonly MatchPlayerRecord[]) {
    this.state.matches.push(structuredClone(match));
    this.state.matchPlayers.push(...structuredClone(matchPlayers));
    this.writeCount += 1;
  }

  async updateMatch(match: MatchRecord, expectedVersion: number): Promise<MatchRecord> {
    const index = this.state.matches.findIndex((item) => item.id === match.id && item.version === expectedVersion);
    if (index === -1) throw new RepositoryConflictError();
    const saved = { ...match, version: expectedVersion + 1 };
    this.state.matches[index] = structuredClone(saved);
    this.writeCount += 1;
    return saved;
  }

  async getMatchResultContexts(matchIds: readonly string[]): Promise<readonly MatchResultContext[]> {
    const ids = new Set(matchIds);
    return this.state.matches.filter(match => ids.has(match.id)).flatMap(match => {
      const round = this.state.rounds.find(item => item.id === match.roundId);
      const session = round && this.state.sessions.find(item => item.id === round.sessionId);
      return round && session ? [{ match: structuredClone(match), groupId: session.groupId,
        sessionId: session.id, roundStatus: round.status, sessionStatus: session.status }] : [];
    });
  }

  async updateMatches(updates: readonly VersionedUpdate<MatchRecord>[]): Promise<readonly MatchRecord[]> {
    if (updates.length === 0) return [];
    if (new Set(updates.map(update => update.record.id)).size !== updates.length || updates.some(update => !this.state.matches.some(item => item.id === update.record.id && item.version === update.expectedVersion))) {
      throw new RepositoryConflictError();
    }
    const saved = updates.map(update => ({ ...update.record, version: update.expectedVersion + 1 }));
    const byId = new Map(saved.map(match => [match.id, match]));
    this.state.matches = this.state.matches.map(match => structuredClone(byId.get(match.id) ?? match));
    this.writeCount += 1;
    return saved;
  }

  async updateMatchPlayers(matchId: string, matchPlayers: readonly MatchPlayerRecord[]) {
    this.state.matchPlayers = this.state.matchPlayers.filter((mp) => mp.matchId !== matchId);
    this.state.matchPlayers.push(...structuredClone(matchPlayers));
    this.writeCount += 1;
  }

  async deleteMatch(matchId: string) {
    this.state.matches = this.state.matches.filter((m) => m.id !== matchId);
    this.state.matchPlayers = this.state.matchPlayers.filter((mp) => mp.matchId !== matchId);
    this.state.ratingSnapshots.delete(matchId);
    this.writeCount += 1;
  }

  async updateRound(round: RoundRecord, expectedVersion: number): Promise<RoundRecord> {
    const index = this.state.rounds.findIndex((item) => item.id === round.id && item.version === expectedVersion);
    if (index === -1) throw new RepositoryConflictError();
    const saved = { ...round, version: expectedVersion + 1 };
    this.state.rounds[index] = structuredClone(saved);
    this.writeCount += 1;
    return saved;
  }

  async deleteRound(roundId: string) {
    const matchIds = new Set(
      this.state.matches.filter((match) => match.roundId === roundId).map((match) => match.id),
    );
    this.state.rounds = this.state.rounds.filter((round) => round.id !== roundId);
    this.state.matches = this.state.matches.filter((match) => match.roundId !== roundId);
    this.state.matchPlayers = this.state.matchPlayers.filter(
      (item) => !matchIds.has(item.matchId),
    );
    this.state.roundSits = this.state.roundSits.filter((sit) => sit.roundId !== roundId);
    for (const matchId of matchIds) this.state.ratingSnapshots.delete(matchId);
    this.writeCount += 1;
  }

  async listReplayMatches(groupId?: string): Promise<readonly ReplayMatch[]> {
    const sessions = new Map(
      this.state.sessions
        .filter((session) => !groupId || session.groupId === groupId)
        .map((session) => [session.id, session]),
    );
    const rounds = new Map(
      this.state.rounds
        .filter((round) => sessions.has(round.sessionId))
        .map((round) => [round.id, round]),
    );
    const actual = this.state.matches.flatMap((match): ReplayMatch[] => {
      if (!rounds.has(match.roundId) || match.rated === false || match.status === "pending" || !match.completedAt) return [];
      const session = sessions.get(rounds.get(match.roundId)!.sessionId);
      if (!session) return [];
      const members = this.state.matchPlayers.filter((item) => item.matchId === match.id);
      const team1 = members.filter((item) => item.team === 1).map((item) => item.playerId);
      const team2 = members.filter((item) => item.team === 2).map((item) => item.playerId);
      if (team1.length !== 2 || team2.length !== 2) return [];
      return [
        {
          id: match.id,
          groupId: session.groupId,
          synergyEligible: rounds.get(match.roundId)!.status === "completed" || session.type === "open_play",
          status: match.status,
          completedAt: match.completedAt,
          team1: [team1[0], team1[1]],
          team2: [team2[0], team2[1]],
          team1Score: match.team1Score ?? 0,
          team2Score: match.team2Score ?? 0,
        },
      ];
    });
    return [
      ...this.state.replayMatches.filter((match) => !groupId || match.groupId === groupId),
      ...actual,
    ];
  }

  async replaceRatingState(
    groupId: string,
    players: readonly (Pick<PlayerRecord, "id" | "rating" | "ratedGamesPlayed"> & {
      accountId?: string | null;
      guestAccountId?: string | null;
    })[],
    snapshots: ReadonlyMap<string, readonly RatingSnapshot[]>,
  ) {
    const ratings = new Map(players.map((player) => [player.id, player]));
    const accountRatings = new Map<string, Pick<PlayerRecord, "rating" | "ratedGamesPlayed">>();
    const guestAccountRatings = new Map<string, Pick<PlayerRecord, "rating" | "ratedGamesPlayed">>();

    for (const player of this.state.players) {
      const updated = ratings.get(player.id);
      if (updated && player.accountId) {
        accountRatings.set(player.accountId, updated);
      }
      if (updated && player.guestAccountId) {
        guestAccountRatings.set(player.guestAccountId, updated);
      }
    }

    this.state.playerAccounts = this.state.playerAccounts.map((account) => {
      const updated = accountRatings.get(account.id);
      if (!updated) return account;
      return { ...account, rating: updated.rating, ratedGamesPlayed: updated.ratedGamesPlayed };
    });

    this.state.guestAccounts = this.state.guestAccounts.map((guest) => {
      const updated = guestAccountRatings.get(guest.id);
      if (!updated) return guest;
      return { ...guest, rating: updated.rating, ratedGamesPlayed: updated.ratedGamesPlayed };
    });

    this.state.players = this.state.players.map((player) => {
      if (player.accountId && accountRatings.has(player.accountId)) {
        const updated = accountRatings.get(player.accountId)!;
        return { ...player, rating: updated.rating, ratedGamesPlayed: updated.ratedGamesPlayed };
      }
      if (player.guestAccountId && guestAccountRatings.has(player.guestAccountId)) {
        const updated = guestAccountRatings.get(player.guestAccountId)!;
        return { ...player, rating: updated.rating, ratedGamesPlayed: updated.ratedGamesPlayed };
      }
      const updated = ratings.get(player.id);
      if (updated) {
        return { ...player, rating: updated.rating, ratedGamesPlayed: updated.ratedGamesPlayed };
      }
      return player;
    });
    this.state.ratingSnapshots = new Map(snapshots);
    this.state.matchPlayers = this.state.matchPlayers.map((item) => {
      const snapshot = snapshots.get(item.matchId)?.find((entry) => entry.playerId === item.playerId);
      return snapshot
        ? { ...item, ratingBefore: snapshot.ratingBefore, ratingAfter: snapshot.ratingAfter }
        : { ...item, ratingBefore: null, ratingAfter: null };
    });
    this.writeCount += 1;
  }

  async updatePlayerPrivacy(accountId: string, isPublic: boolean, visibilitySettings?: ProfileVisibilitySettings): Promise<void> {
    const account = this.state.playerAccounts.find((a) => a.id === accountId);
    if (account) {
      (account as { isPublic?: boolean }).isPublic = isPublic;
      if (visibilitySettings) {
        (account as { visibilitySettings?: ProfileVisibilitySettings }).visibilitySettings = visibilitySettings;
      }
      this.writeCount += 1;
    }
  }

  async lockSynergyState(): Promise<void> { /* Test adapter has no database locks; concurrency is covered against Postgres. */ }

  async replaceSynergyState(records: readonly PlayerSynergyRecord[]): Promise<void> {
    this.state.synergies = structuredClone([...records]);
    this.writeCount += 1;
  }

  async listPairSynergies(accountIds: readonly string[]): Promise<readonly PlayerSynergyRecord[]> {
    const accounts = new Set(accountIds);
    return this.state.synergies.filter((pair) => accounts.has(pair.accountId1) && accounts.has(pair.accountId2));
  }

  async getPairSynergy(accountIdA: string, accountIdB: string): Promise<PlayerSynergyRecord | null> {
    if (accountIdA === accountIdB) return null;
    const [first, second] = accountIdA < accountIdB ? [accountIdA, accountIdB] : [accountIdB, accountIdA];
    return this.state.synergies.find((s) => s.accountId1 === first && s.accountId2 === second) ?? null;
  }

  async getBestPartner(accountId: string): Promise<{ partnerAccountId: string; username: string; synergyScore: number; matchesPlayed: number } | null> {
    const eligible = this.state.synergies.filter(
      (s) => (s.accountId1 === accountId || s.accountId2 === accountId) && s.matchesPlayed >= 1
    );
    if (eligible.length === 0) return null;
    eligible.sort((a, b) => b.synergyScore - a.synergyScore || b.matchesPlayed - a.matchesPlayed);
    const best = eligible[0];
    const partnerId = best.accountId1 === accountId ? best.accountId2 : best.accountId1;
    const partnerAcc = this.state.playerAccounts.find((a) => a.id === partnerId);
    if (!partnerAcc) return null;
    return {
      partnerAccountId: partnerId,
      username: partnerAcc.username,
      synergyScore: best.synergyScore,
      matchesPlayed: best.matchesPlayed,
    };
  }

  async recordMatchesSynergy(pairResults: readonly PairMatchSynergyResult[]): Promise<void> {
    for (const pair of pairResults) {
      if (pair.accountIdA === pair.accountIdB) continue;
      const [first, second] = pair.accountIdA < pair.accountIdB ? [pair.accountIdA, pair.accountIdB] : [pair.accountIdB, pair.accountIdA];
      const existing = this.state.synergies.find((s) => s.accountId1 === first && s.accountId2 === second);
      const updated = updateSynergyState(
        existing
          ? {
              matchesPlayed: existing.matchesPlayed,
              wins: existing.wins,
              weightSum: existing.weightSum,
              contributionSum: existing.contributionSum,
              weightSqSum: existing.weightSqSum,
            }
          : null,
        {
          won: pair.won,
          expectedWinProbability: pair.expectedWinProbability,
          ownScore: pair.ownScore,
          opponentScore: pair.opponentScore,
        }
      );

      const record: PlayerSynergyRecord = {
        accountId1: first,
        accountId2: second,
        matchesPlayed: updated.matchesPlayed,
        wins: updated.wins,
        synergyScore: updated.synergyScore,
        weightSum: updated.weightSum,
        contributionSum: updated.contributionSum,
        weightSqSum: updated.weightSqSum,
        updatedAt: new Date(),
      };

      if (existing) {
        const index = this.state.synergies.indexOf(existing);
        this.state.synergies[index] = record;
      } else {
        this.state.synergies.push(record);
      }
    }
    this.writeCount += 1;
  }

  async searchPlayerAccounts(query: string, limit: number = 10): Promise<readonly PlayerAccountRecord[]> {
    const trimmed = query.trim().toLowerCase().replace(/^@/, "");
    if (!trimmed) return [];
    return this.state.playerAccounts
      .filter((a) => a.username.toLowerCase().includes(trimmed) || a.name.toLowerCase().includes(trimmed))
      .slice(0, limit)
      .map(withoutPrivateAccountFields);
  }

  async listPlayerAccounts(search: string = "", limit: number = 50): Promise<readonly PlayerAccountRecord[]> {
    const trimmed = search.trim().toLowerCase().replace(/^@/, "");
    return structuredClone(
      this.state.playerAccounts
        .filter((a) => !trimmed || a.username.toLowerCase().includes(trimmed) || a.name.toLowerCase().includes(trimmed))
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, limit)
        .map(withoutPrivateAccountFields)
    );
  }

  async getTournament(tournamentId: string): Promise<TournamentRecord | null> {
    const found = this.state.tournaments.find((t) => t.id === tournamentId);
    return found ? structuredClone(found) : null;
  }

  async listTournaments(groupId: string): Promise<readonly TournamentRecord[]> {
    return structuredClone(
      this.state.tournaments
        .filter((t) => t.groupId === groupId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    );
  }

  async createTournament(tournament: TournamentRecord): Promise<void> {
    this.state.tournaments.push(structuredClone(tournament));
    this.writeCount += 1;
  }

  async updateTournament(tournament: TournamentRecord): Promise<void> {
    const idx = this.state.tournaments.findIndex((t) => t.id === tournament.id);
    if (idx !== -1) {
      this.state.tournaments[idx] = structuredClone(tournament);
      this.writeCount += 1;
    }
  }

  async deleteTournament(tournamentId: string, groupId: string): Promise<void> {
    const idx = this.state.tournaments.findIndex((t) => t.id === tournamentId && t.groupId === groupId);
    if (idx !== -1) {
      this.state.tournaments.splice(idx, 1);
      this.writeCount += 1;
    }
  }

  async listChallengeTemplates(groupId?: string): Promise<readonly ChallengeTemplateRecord[]> {
    return structuredClone(
      this.state.challengeTemplates.filter(
        (c) => c.isActive && (c.scope === "system" || c.groupId === groupId),
      ),
    );
  }

  async getChallengeTemplate(id: string): Promise<ChallengeTemplateRecord | null> {
    const item = this.state.challengeTemplates.find((c) => c.id === id);
    return item ? structuredClone(item) : null;
  }

  async getWeeklyTrainingPlan(
    groupId: string,
    year: number,
    weekNumber: number,
  ): Promise<{ plan: GroupTrainingPlanRecord; items: readonly GroupTrainingPlanItemRecord[] } | null> {
    const plan = this.state.trainingPlans.find(
      (p) => p.groupId === groupId && p.year === year && p.weekNumber === weekNumber,
    );
    if (!plan) return null;
    const items = this.state.trainingPlanItems
      .filter((i) => i.planId === plan.id)
      .map((i) => ({
        ...i,
        challenge: this.state.challengeTemplates.find((c) => c.id === i.challengeId),
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return {
      plan: structuredClone(plan),
      items: structuredClone(items),
    };
  }

  async listActiveGroupTrainingPlans(
    groupIds: readonly string[],
  ): Promise<readonly { plan: GroupTrainingPlanRecord; groupName: string; challengeCount: number; completedCount: number }[]> {
    const plans = this.state.trainingPlans.filter(
      (p) => groupIds.includes(p.groupId) && p.status === "published",
    );
    return plans.map((p) => {
      const group = this.state.groups.find((g) => g.id === p.groupId);
      const items = this.state.trainingPlanItems.filter((i) => i.planId === p.id);
      return {
        plan: structuredClone(p),
        groupName: group?.name ?? "Group",
        challengeCount: items.length,
        completedCount: 0,
      };
    });
  }

  async createWeeklyTrainingPlan(
    plan: GroupTrainingPlanRecord,
    items: readonly GroupTrainingPlanItemRecord[],
  ): Promise<void> {
    const existingIdx = this.state.trainingPlans.findIndex(
      (p) => p.groupId === plan.groupId && p.year === plan.year && p.weekNumber === plan.weekNumber,
    );
    if (existingIdx !== -1) {
      this.state.trainingPlans[existingIdx] = structuredClone(plan);
    } else {
      this.state.trainingPlans.push(structuredClone(plan));
    }
    this.state.trainingPlanItems = this.state.trainingPlanItems.filter((i) => i.planId !== plan.id);
    for (const item of items) {
      this.state.trainingPlanItems.push(structuredClone(item));
    }
    this.writeCount += 1;
  }

  async recordTrainingResult(
    result: TrainingResultRecord,
    participants: readonly TrainingResultParticipantRecord[],
  ): Promise<void> {
    this.state.trainingResults.push(structuredClone(result));
    for (const p of participants) {
      this.state.trainingParticipants.push(structuredClone(p));
    }
    this.writeCount += 1;
  }

  async listTrainingResultsForChallenge(
    challengeId: string,
    options?: { accountId?: string; playerId?: string; groupId?: string; limit?: number },
  ): Promise<readonly TrainingResultRecord[]> {
    let results = this.state.trainingResults.filter((r) => r.challengeId === challengeId);
    if (options?.groupId) {
      results = results.filter((r) => r.groupId === options.groupId);
    }
    if (options?.accountId) {
      results = results.filter((r) => {
        if (r.accountId === options.accountId) return true;
        return this.state.trainingParticipants.some(
          (p) => p.resultId === r.id && p.accountId === options.accountId && (p.status ?? "accepted") === "accepted",
        );
      });
    } else if (options?.playerId) {
      results = results.filter((r) => {
        if (r.loggedByPlayerId === options.playerId) return true;
        return this.state.trainingParticipants.some(
          (p) => p.resultId === r.id && p.playerId === options.playerId && (p.status ?? "accepted") === "accepted",
        );
      });
    }
    results.sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime());
    if (options?.limit) {
      results = results.slice(0, options.limit);
    }

    return this.attachParticipants(results, options?.accountId);
  }

  private attachParticipants(results: readonly TrainingResultRecord[], forAccountId?: string): TrainingResultRecord[] {
    return results.map((r) => {
      const participants = this.state.trainingParticipants
        .filter((p) => p.resultId === r.id)
        .map((p) => {
          const pl = p.playerId ? this.state.players.find((pl) => pl.id === p.playerId) : undefined;
          const acc = p.accountId ? this.state.playerAccounts.find((a) => a.id === p.accountId) : undefined;
          return {
            ...structuredClone(p),
            status: p.status ?? "accepted",
            playerName: pl?.name ?? acc?.name ?? undefined,
            playerUsername: acc?.username ?? undefined,
          };
        });
      if (forAccountId && r.accountId !== forAccountId) {
        const myPart = participants.find((p) => p.accountId === forAccountId && (p.status ?? "accepted") === "accepted");
        if (myPart && myPart.metricValue != null) {
          return {
            ...structuredClone(r),
            scorePrimary: myPart.scorePrimary ?? r.scorePrimary,
            scoreSecondary: myPart.scoreSecondary ?? r.scoreSecondary,
            metricValue: myPart.metricValue,
            participants,
          };
        }
      }
      return { ...structuredClone(r), participants };
    });
  }

  async listTrainingResultsForPlan(planId: string): Promise<readonly TrainingResultRecord[]> {
    const planItemIds = new Set(
      this.state.trainingPlanItems.filter((i) => i.planId === planId).map((i) => i.id),
    );
    return structuredClone(
      this.state.trainingResults.filter((r) => r.planItemId && planItemIds.has(r.planItemId)),
    );
  }

  private resolveMetricForActor(r: TrainingResultRecord, accountId?: string, playerId?: string): number {
    if (accountId && r.accountId !== accountId) {
      const part = this.state.trainingParticipants.find(
        (p) => p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
      );
      if (part?.metricValue != null) return part.metricValue;
    }
    if (playerId && r.loggedByPlayerId !== playerId) {
      const part = this.state.trainingParticipants.find(
        (p) => p.resultId === r.id && p.playerId === playerId && (p.status ?? "accepted") === "accepted",
      );
      if (part?.metricValue != null) return part.metricValue;
    }
    return r.metricValue;
  }

  async getPlayerPersonalBests(
    accountId?: string,
    playerId?: string,
  ): Promise<ReadonlyMap<string, number>> {
    const map = new Map<string, number>();
    const results = this.state.trainingResults.filter((r) => {
      if (
        accountId &&
        (r.accountId === accountId ||
          this.state.trainingParticipants.some(
            (p) => p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
          ))
      ) {
        return true;
      }
      if (
        playerId &&
        (r.loggedByPlayerId === playerId ||
          this.state.trainingParticipants.some(
            (p) => p.resultId === r.id && p.playerId === playerId && (p.status ?? "accepted") === "accepted",
          ))
      ) {
        return true;
      }
      return false;
    });

    for (const r of results) {
      const challenge = this.state.challengeTemplates.find((c) => c.id === r.challengeId);
      const higherIsBetter = challenge?.higherIsBetter ?? true;
      const metric = this.resolveMetricForActor(r, accountId, playerId);
      const currentBest = map.get(r.challengeId);
      if (currentBest === undefined) {
        map.set(r.challengeId, metric);
      } else if (higherIsBetter && metric > currentBest) {
        map.set(r.challengeId, metric);
      } else if (!higherIsBetter && metric < currentBest) {
        map.set(r.challengeId, metric);
      }
    }
    return map;
  }

  async listAccountTrainingResultsSince(accountId: string, since: Date): Promise<readonly TrainingResultRecord[]> {
    return structuredClone(
      this.state.trainingResults
        .filter((r) =>
          (r.accountId === accountId ||
            this.state.trainingParticipants.some(
              (p) => p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
            )) &&
          r.recordedAt.getTime() >= since.getTime(),
        )
        .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime()),
    );
  }

  async getPlayerLatestTrainingResults(
    accountId?: string,
    playerId?: string,
  ): Promise<ReadonlyMap<string, TrainingResultRecord>> {
    const latest = new Map<string, TrainingResultRecord>();
    if (!accountId && !playerId) return latest;

    for (const r of this.state.trainingResults) {
      const mine =
        (accountId &&
          (r.accountId === accountId ||
            this.state.trainingParticipants.some(
              (p) => p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
            ))) ||
        (!accountId &&
          playerId &&
          (r.loggedByPlayerId === playerId ||
            this.state.trainingParticipants.some(
              (p) => p.resultId === r.id && p.playerId === playerId && (p.status ?? "accepted") === "accepted",
            )));
      if (!mine) continue;
      const current = latest.get(r.challengeId);
      // Results are stored in insertion order, so ">=" keeps the later of two same-instant results.
      if (!current || r.recordedAt.getTime() >= current.recordedAt.getTime()) {
        latest.set(r.challengeId, r);
      }
    }
    return new Map([...latest].map(([id, r]) => [id, structuredClone(r)]));
  }

  async getPlayerTrainingProgress(
    accountId?: string,
    playerId?: string,
  ): Promise<TrainingProgressSummary> {
    const pbs = await this.getPlayerPersonalBests(accountId, playerId);
    const results = this.state.trainingResults.filter((r) => {
      if (
        accountId &&
        (r.accountId === accountId ||
          this.state.trainingParticipants.some(
            (p) => p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
          ))
      ) {
        return true;
      }
      if (
        playerId &&
        (r.loggedByPlayerId === playerId ||
          this.state.trainingParticipants.some(
            (p) => p.resultId === r.id && p.playerId === playerId && (p.status ?? "accepted") === "accepted",
          ))
      ) {
        return true;
      }
      return false;
    });

    const totalDaysPracticed = new Set(results.map((r) => r.recordedAt.toISOString().slice(0, 10))).size;
    return {
      totalCompleted: results.length,
      personalBestsCount: pbs.size,
      totalImprovementPoints: results.length * 10 + pbs.size * 25,
      currentStreakDays: totalDaysPracticed,
      currentStreakWeeks: calculateWeeklyStreak(results.map((r) => r.recordedAt)),
      totalDaysPracticed,
    };
  }

  async deleteTrainingResult(resultId: string, actorId: string): Promise<boolean> {
    const idx = this.state.trainingResults.findIndex((r) => r.id === resultId);
    if (idx === -1) return false;
    const r = this.state.trainingResults[idx];
    const isOwner = r.accountId === actorId || r.loggedByPlayerId === actorId;
    const isOrg = r.groupId ? this.state.groupOrganizers.some((o) => o.groupId === r.groupId && o.accountId === actorId) : false;
    if (isOwner || isOrg) {
      this.state.trainingResults.splice(idx, 1);
      this.state.trainingParticipants = this.state.trainingParticipants.filter((p) => p.resultId !== resultId);
      this.writeCount += 1;
      return true;
    }

    const beforeLen = this.state.trainingParticipants.length;
    this.state.trainingParticipants = this.state.trainingParticipants.filter(
      (p) => !(p.resultId === resultId && (p.accountId === actorId || p.playerId === actorId)),
    );
    if (this.state.trainingParticipants.length === beforeLen) return false;
    this.writeCount += 1;
    return true;
  }

  async updateTrainingResult(
    resultId: string,
    actorId: string,
    updates: {
      readonly scorePrimary: number;
      readonly scoreSecondary?: number | null;
      readonly metricValue: number;
      readonly notes?: string | null;
      readonly recordedAt: Date;
    },
  ): Promise<TrainingResultRecord | null> {
    const idx = this.state.trainingResults.findIndex((r) => r.id === resultId);
    if (idx === -1) return null;
    const r = this.state.trainingResults[idx];
    const isOwner = r.accountId === actorId || r.loggedByPlayerId === actorId;

    if (!isOwner) {
      const partIdx = this.state.trainingParticipants.findIndex(
        (p) =>
          p.resultId === resultId &&
          (p.accountId === actorId || p.playerId === actorId) &&
          (p.status ?? "accepted") === "accepted",
      );
      if (partIdx !== -1) {
        const part = this.state.trainingParticipants[partIdx];
        this.state.trainingParticipants[partIdx] = {
          ...part,
          scorePrimary: updates.scorePrimary,
          scoreSecondary: updates.scoreSecondary ?? null,
          metricValue: updates.metricValue,
        };
        this.writeCount += 1;
        const attached = this.attachParticipants([r])[0];
        if (!attached) return null;
        return {
          ...attached,
          scorePrimary: updates.scorePrimary,
          scoreSecondary: updates.scoreSecondary ?? null,
          metricValue: updates.metricValue,
        };
      }

      const isOrg = r.groupId ? this.state.groupOrganizers.some((o) => o.groupId === r.groupId && o.accountId === actorId) : false;
      if (!isOrg) return null;
    }

    const updated: TrainingResultRecord = {
      ...r,
      scorePrimary: updates.scorePrimary,
      scoreSecondary: updates.scoreSecondary ?? null,
      metricValue: updates.metricValue,
      notes: updates.notes ?? null,
      recordedAt: updates.recordedAt,
      version: r.version + 1,
    };
    this.state.trainingResults[idx] = updated;
    this.writeCount += 1;
    return this.attachParticipants([updated])[0] ?? null;
  }

  async listPendingPartnerTrainingRequests(accountId: string): Promise<readonly PartnerTrainingRequest[]> {
    const pending = this.state.trainingParticipants.filter(
      (p) => p.accountId === accountId && p.role === "partner" && (p.status ?? "accepted") === "pending",
    );

    const requests: PartnerTrainingRequest[] = [];
    for (const p of pending) {
      const r = this.state.trainingResults.find((res) => res.id === p.resultId);
      if (!r) continue;
      const challenge = this.state.challengeTemplates.find((c) => c.id === r.challengeId);
      if (!challenge) continue;
      const recAcc = r.accountId ? this.state.playerAccounts.find((a) => a.id === r.accountId) : undefined;
      requests.push({
        participantId: p.id,
        resultId: r.id,
        challengeId: challenge.id,
        challengeTitle: challenge.title,
        trackingFormat: challenge.trackingFormat,
        scoreUnit: challenge.scoreUnit,
        recordedByName: recAcc?.name ?? "A training partner",
        recordedByUsername: recAcc?.username ?? null,
        recorderScorePrimary: r.scorePrimary,
        recorderScoreSecondary: r.scoreSecondary ?? null,
        recorderMetricValue: r.metricValue,
        partnerScorePrimary: p.scorePrimary ?? r.scorePrimary,
        partnerScoreSecondary: p.scoreSecondary ?? r.scoreSecondary ?? null,
        partnerMetricValue: p.metricValue ?? r.metricValue,
        notes: r.notes ?? null,
        recordedAt: new Date(r.recordedAt),
      });
    }

    return requests.sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime());
  }

  async respondToPartnerTrainingRequest(
    participantId: string,
    accountId: string,
    decision: "accepted" | "rejected",
  ): Promise<boolean> {
    const idx = this.state.trainingParticipants.findIndex(
      (p) => p.id === participantId && p.accountId === accountId && p.role === "partner",
    );
    if (idx === -1) return false;
    this.state.trainingParticipants[idx] = {
      ...this.state.trainingParticipants[idx],
      status: decision,
    };
    this.writeCount += 1;
    return true;
  }

  async getPersonalWeeklyTrainingPlan(
    accountId: string,
    year: number,
    weekNumber: number,
  ): Promise<{ plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[] } | null> {
    const plan = this.state.personalTrainingPlans.find(
      (p) => p.accountId === accountId && p.year === year && p.weekNumber === weekNumber,
    );
    if (!plan) return null;
    const items = this.state.personalTrainingPlanItems
      .filter((i) => i.planId === plan.id)
      .map((i) => ({
        ...i,
        challenge: this.state.challengeTemplates.find((c) => c.id === i.challengeId),
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return {
      plan: structuredClone(plan),
      items: structuredClone(items),
    };
  }

  async savePersonalWeeklyTrainingPlan(
    plan: PersonalTrainingPlanRecord,
    items: readonly PersonalTrainingPlanItemRecord[],
  ): Promise<void> {
    const existingIdx = this.state.personalTrainingPlans.findIndex(
      (p) => p.accountId === plan.accountId && p.year === plan.year && p.weekNumber === plan.weekNumber,
    );
    if (existingIdx !== -1) {
      this.state.personalTrainingPlans[existingIdx] = structuredClone(plan);
    } else {
      this.state.personalTrainingPlans.push(structuredClone(plan));
    }
    this.state.personalTrainingPlanItems = this.state.personalTrainingPlanItems.filter((i) => i.planId !== plan.id);
    for (const item of items) {
      this.state.personalTrainingPlanItems.push(structuredClone(item));
    }
    this.writeCount += 1;
  }

  async listTrainingResultsForPersonalPlan(planId: string): Promise<readonly TrainingResultRecord[]> {
    const plan = this.state.personalTrainingPlans.find((p) => p.id === planId);
    if (!plan) return [];
    const planChallengeIds = new Set(
      this.state.personalTrainingPlanItems.filter((i) => i.planId === planId).map((i) => i.challengeId),
    );

    const { start, end } = getWeekRange(plan.year, plan.weekNumber);
    const results = this.state.trainingResults.filter((r) => {
      if (r.accountId !== plan.accountId) return false;
      if (!planChallengeIds.has(r.challengeId)) return false;
      const recordedAt = new Date(r.recordedAt).getTime();
      return recordedAt >= start.getTime() && recordedAt < end.getTime();
    });

    return structuredClone(results);
  }

  async listPersonalTrainingPlans(
    accountId: string,
  ): Promise<readonly { plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[]; completedChallengeIds: readonly string[] }[]> {
    const plans = this.state.personalTrainingPlans
      .filter((p) => p.accountId === accountId)
      .sort((a, b) => b.year - a.year || b.weekNumber - a.weekNumber);

    const challengeMap = new Map(this.state.challengeTemplates.map((c) => [c.id, c]));

    return plans.map((plan) => {
      const items = this.state.personalTrainingPlanItems
        .filter((i) => i.planId === plan.id)
        .map((item) => ({
          ...item,
          challenge: challengeMap.get(item.challengeId),
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder);

      const { start, end } = getWeekRange(plan.year, plan.weekNumber);
      const results = this.state.trainingResults.filter((r) => {
        const isParticipant =
          r.accountId === accountId ||
          this.state.trainingParticipants.some(
            (p: TrainingResultParticipantRecord) =>
              p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
          );
        if (!isParticipant) return false;
        const recordedAt = new Date(r.recordedAt).getTime();
        return (
          recordedAt >= start.getTime() &&
          recordedAt < end.getTime() &&
          items.some((i) => i.challengeId === r.challengeId)
        );
      });

      const completedChallengeIds = Array.from(new Set(results.map((r) => r.challengeId)));
      return {
        plan: structuredClone(plan),
        items: structuredClone(items),
        completedChallengeIds,
      };
    });
  }

  async listAccountTrainingResults(
    accountId: string,
    limit: number = 1000,
  ): Promise<readonly TrainingResultRecord[]> {
    const results = this.state.trainingResults
      .filter((r) => {
        return (
          r.accountId === accountId ||
          this.state.trainingParticipants.some(
            (p: TrainingResultParticipantRecord) =>
              p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
          )
        );
      })
      .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime())
      .slice(0, limit);

    return this.attachParticipants(results, accountId);
  }
}

