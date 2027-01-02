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
  PublicGroupRecord,
  SharedGroupGuestSummary,
  MatchPlayerRecord,
  MatchRecord,
  MatchResultContext,
  OAuthAccountRecord,
  NewRosterEntry,
  PlayerRecord,
  RosterEntry,
  RosterEntryUpdate,
  PlayerAccountRecord,
  PlayerGender,
  PlayerRecapMatch,
  ProfileVisibilitySettings,
  PlayerSessionHistoryRecord,
  PlayerSynergyRecord,
  PairMatchSynergyResult,
  RatingSnapshot,
  ReplayMatch,
  RoundRecord,
  RoundCompletionContext,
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
  LiveStampRound,
  OpenPlaySyncGame,
  GameFields,
  SessionGame,
  SessionGameRecord,
} from "@/lib/domain/types";

/**
 * Optimistic concurrency (#228): every versioned update names the version the caller
 * read. The repository writes only if the row still has that version, stores
 * `expectedVersion + 1`, and returns the record with its new version; otherwise it
 * throws RepositoryConflictError. Callers never set `version` themselves.
 */
export interface VersionedUpdate<T> {
  readonly record: T;
  readonly expectedVersion: number;
}

/** Who owns a roster row: a player account or a guest profile. */
export type RosterOwner = { readonly accountId: string } | { readonly guestAccountId: string };

/** Roster row fields a guest rule may write; a field left out is not touched. */
export interface RosterEntryChanges {
  readonly name?: string;
  readonly gender?: PlayerGender | null;
  readonly active?: boolean;
  readonly accountId?: string | null;
  readonly guestAccountId?: string | null;
  readonly initialRatingEdited?: boolean;
}

/** Player accounts, sign-in tokens and OAuth links. */
export interface IdentityRepository {
  getPlayerAccount(accountId: string): Promise<PlayerAccountRecord | null>;
  getPlayerAccountByUsername(username: string): Promise<PlayerAccountRecord | null>;
  getPlayerAccountByEmail(email: string): Promise<PlayerAccountRecord | null>;
  /** Reads the account and locks it for the rest of the transaction. */
  lockPlayerAccount(accountId: string): Promise<PlayerAccountRecord | null>;
  createPlayerAccount(account: PlayerAccountRecord): Promise<void>;
  deletePlayerAccount(accountId: string): Promise<boolean>;
  updatePlayerAccountName(accountId: string, name: string): Promise<void>;
  updatePlayerAccountUsername(accountId: string, username: string): Promise<void>;
  updatePlayerAccountGender(accountId: string, gender: PlayerGender): Promise<void>;
  updatePlayerAccountAvatar(accountId: string, avatarColor: string | null, avatarIcon: string | null): Promise<void>;
  updatePlayerAccountUiPreferences(
    accountId: string,
    uiPreferences: import("@/lib/preferences/ui-preferences").ResolvedUiPreferences,
  ): Promise<void>;
  updatePlayerAccountEmail(accountId: string, email: string | null, emailVerified: boolean): Promise<void>;
  /** Sets the password and moves the session version on, so older session cookies stop working. */
  updatePlayerAccountPassword(accountId: string, passwordHash: string): Promise<void>;
  /** The account's current session version, or null when the account does not exist. */
  getPlayerSessionVersion(accountId: string): Promise<number | null>;
  createPasswordResetToken(token: PasswordResetTokenRecord): Promise<void>;
  getPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null>;
  /** Deletes the token; true only for the call that actually removed it (a token is single-use). */
  deletePasswordResetToken(id: string): Promise<boolean>;
  deletePasswordResetTokensForAccount(accountId: string): Promise<void>;
  createEmailVerificationToken(token: EmailVerificationTokenRecord): Promise<void>;
  getEmailVerificationToken(tokenHash: string): Promise<EmailVerificationTokenRecord | null>;
  /** Deletes the token; true only for the call that actually removed it (a token is single-use). */
  deleteEmailVerificationToken(id: string): Promise<boolean>;
  deleteEmailVerificationTokensForAccount(accountId: string): Promise<void>;
  createOAuthAccount(account: OAuthAccountRecord): Promise<void>;
  getOAuthAccount(provider: string, providerUserId: string): Promise<OAuthAccountRecord | null>;
  listOAuthAccountsForPlayer(accountId: string): Promise<readonly OAuthAccountRecord[]>;
  updatePlayerPrivacy(accountId: string, isPublic: boolean, visibilitySettings?: ProfileVisibilitySettings): Promise<void>;
  searchPlayerAccounts(query: string, limit?: number): Promise<readonly PlayerAccountRecord[]>;
  listPlayerAccounts(search?: string, limit?: number): Promise<readonly PlayerAccountRecord[]>;
}

/** Groups, organizers, the roster and guest profiles. */
export interface GroupRepository {
  getGroup(groupId: string): Promise<GroupRecord | null>;
  getGroupsByName(name: string): Promise<readonly GroupRecord[]>;
  listPublicGroups(search: string, accountId?: string): Promise<readonly PublicGroupRecord[]>;
  listAccountGroups(accountId: string): Promise<readonly PublicGroupRecord[]>;
  insertGroup(group: GroupRecord): Promise<void>;
  updateGroupVisibility(groupId: string, isPublic: boolean): Promise<void>;
  updateGroupName(groupId: string, name: string): Promise<void>;
  updateGroupOrganizerPermissions(groupId: string, permissions: GroupOrganizerPermissions): Promise<void>;
  deleteGroup(groupId: string): Promise<void>;
  isGroupOrganizer(groupId: string, accountId: string): Promise<boolean>;
  addGroupOrganizer(groupId: string, accountId: string): Promise<void>;
  removeGroupOrganizer(groupId: string, accountId: string): Promise<void>;
  listGroupOrganizers(groupId: string): Promise<readonly GroupOrganizerRecord[]>;
  transferGroupHost(groupId: string, newHostAccountId: string): Promise<void>;
  joinPublicGroup(accountId: string, groupId: string): Promise<PlayerRecord | null>;
  leavePublicGroup(accountId: string, groupId: string): Promise<boolean>;
  /** Guest share tokens can claim a guest, so they are left out unless `withGuestShareTokens` is set. */
  listPlayers(groupId?: string, options?: { includeInactive?: boolean; withGuestShareTokens?: boolean }): Promise<readonly PlayerRecord[]>;
  /**
   * Stores a new roster row. A row with no owner gets a new guest profile, whose competitor
   * starts at `newCompetitor.initialRating`; that argument is required for such a row and
   * ignored otherwise, since the row then takes its owner's competitor.
   */
  createPlayer(entry: NewRosterEntry, newCompetitor?: { readonly initialRating: number }): Promise<void>;
  updatePlayer(update: RosterEntryUpdate): Promise<void>;
  /** Sets the starting rating of the roster row's competitor. */
  setStartingRating(groupId: string, playerId: string, initialRating: number): Promise<void>;
  deletePlayer(playerId: string, groupId: string): Promise<void>;
  removePlayerFromGroup(playerId: string, groupId: string): Promise<boolean>;
  addPlayerToGroup(accountId: string, groupId: string): Promise<PlayerRecord | null>;
  getGuestAccount(guestAccountId: string): Promise<GuestAccountRecord | null>;
  getGuestAccountByShareToken(shareToken: string): Promise<GuestAccountRecord | null>;
  getGuestAccountStats(
    guestAccountId: string,
  ): Promise<{ sessions: number; wins: number; losses: number }>;
  listGuestAccountGroups(
    guestAccountId: string,
  ): Promise<readonly { groupId: string; groupName: string; playerId: string; active: boolean }[]>;
  listSharedGroupGuests(
    organizerAccountId: string,
    excludeGroupId: string,
  ): Promise<readonly SharedGroupGuestSummary[]>;
  addGuestAccountToGroup(guestAccountId: string, groupId: string): Promise<PlayerRecord | null>;
  countGuestAccountRatedGroups(guestAccountId: string): Promise<number>;
  // Guest rule steps (#224): plain loads and saves. GuestIdentityService decides what to do.
  /** The roster row as stored, without the account or guest profile overlay listPlayers applies. */
  getRosterEntry(groupId: string, playerId: string): Promise<RosterEntry | null>;
  /** The group's roster row owned by this account or guest profile, as stored (lowest id first). */
  findRosterEntry(groupId: string, owner: RosterOwner): Promise<RosterEntry | null>;
  /** Every roster row that uses this guest profile, as stored, ordered by group then id. */
  listGuestProfileEntries(guestAccountId: string): Promise<readonly RosterEntry[]>;
  /** Reads the guest profile and locks it for the rest of the transaction. */
  lockGuestAccount(guestAccountId: string): Promise<GuestAccountRecord | null>;
  /** True when one of these players shared a game with a different roster row owned by `owner`. */
  sharedAGame(playerIds: readonly string[], owner: RosterOwner): Promise<boolean>;
  /**
   * Moves a guest row's attendance (earliest join, latest leave), games and sit-outs onto
   * another roster row, dropping duplicates and any sit-out in a round the target now plays,
   * then deletes the guest row.
   */
  foldPlayerInto(sourcePlayerId: string, targetPlayerId: string): Promise<void>;
  /**
   * Writes exactly the given fields and returns the stored row. With `onlyIfGuest`, writes only
   * while the row still has no account, and returns null otherwise.
   */
  updateRosterEntry(
    playerId: string,
    changes: RosterEntryChanges,
    options?: { onlyIfGuest?: boolean },
  ): Promise<RosterEntry | null>;
  /** Deletes the guest profile; with `onlyIfUnused`, only when no roster row still uses it. */
  deleteGuestAccount(guestAccountId: string, options?: { onlyIfUnused?: boolean }): Promise<void>;
  /** Sets the starting rating on the guest profile and on every roster row that uses it. */
  setGuestProfileStartingRating(guestAccountId: string, initialRating: number, initialRatingEdited: boolean): Promise<void>;
}

/** Sessions, attendance, rounds, games and partner requests. */
export interface PlayRepository {
  /** Serialize session starts for one group inside a transaction (#225). */
  lockGroupSessionStart(groupId: string): Promise<void>;
  getSession(sessionId: string): Promise<SessionRecord | null>;
  listSessions(groupId: string): Promise<readonly SessionRecord[]>;
  insertSession(session: SessionRecord, attendance: readonly AttendanceRecord[]): Promise<void>;
  updateSession(session: SessionRecord, expectedVersion: number): Promise<SessionRecord>;
  updateSessionName(sessionId: string, name: string): Promise<void>;
  deleteSession(sessionId: string, groupId: string): Promise<void>;
  listAttendance(sessionId: string): Promise<readonly AttendanceRecord[]>;
  saveAttendance(attendance: AttendanceRecord): Promise<void>;
  listStartedRounds(sessionId: string): Promise<readonly StartedRoundRecord[]>;
  /**
   * Just the round and match fields the live-session fingerprint reads, in round
   * order (#234). Cheap enough to poll; use listStartedRounds for anything else.
   */
  listLiveStampRounds(sessionId: string): Promise<readonly LiveStampRound[]>;
  /** Only the round, game and team fields the Open Play sync poll reads (#234). */
  listOpenPlaySyncGames(sessionId: string): Promise<readonly OpenPlaySyncGame[]>;
  /** A session's games by session (#230), with or without a round, ordered by court then id. */
  listSessionGames(sessionId: string): Promise<readonly SessionGame[]>;
  /** Stores an open play game against its session, with no round. */
  insertSessionGame(game: SessionGameRecord, matchPlayers: readonly MatchPlayerRecord[]): Promise<void>;
  getRound(roundId: string): Promise<RoundRecord | null>;
  getRoundCompletionContext(roundId: string): Promise<RoundCompletionContext | null>;
  insertStartedRound(record: StartedRoundRecord): Promise<void>;
  updateRound(round: RoundRecord, expectedVersion: number): Promise<RoundRecord>;
  deleteRound(roundId: string): Promise<void>;
  addRoundSit(roundId: string, playerId: string): Promise<void>;
  removeRoundSit(roundId: string, playerId: string): Promise<void>;
  getMatch(matchId: string): Promise<MatchRecord | null>;
  getMatchResultContexts(matchIds: readonly string[]): Promise<readonly MatchResultContext[]>;
  insertMatch(match: MatchRecord, matchPlayers: readonly MatchPlayerRecord[]): Promise<void>;
  /** Writes a game's scores, status, time and rated flag; where it is filed never changes. */
  updateMatch<M extends GameFields>(match: M, expectedVersion: number): Promise<M>;
  /** Update all matches in a transaction; any conflict must abort that transaction. */
  updateMatches<M extends GameFields>(updates: readonly VersionedUpdate<M>[]): Promise<readonly M[]>;
  updateMatchPlayers(matchId: string, matchPlayers: readonly MatchPlayerRecord[]): Promise<void>;
  deleteMatch(matchId: string): Promise<void>;
  lockPartnerRequests(sessionId: string): Promise<void>;
  listPartnerRequests(sessionId: string): Promise<readonly PartnerRequestRecord[]>;
  getPartnerRequest(requestId: string): Promise<PartnerRequestRecord | null>;
  insertPartnerRequest(request: PartnerRequestRecord): Promise<void>;
  updatePartnerRequest(request: PartnerRequestRecord, expectedVersion: number): Promise<PartnerRequestRecord>;
}

/** Ratings and chemistry, rebuilt by replay. */
export interface RatingRepository {
  /** Acquire before result/session mutations and rating writes to serialize chemistry writers. */
  lockSynergyState(): Promise<void>;
  listReplayMatches(groupId?: string): Promise<readonly ReplayMatch[]>;
  replaceRatingState(
    groupId: string,
    players: readonly (Pick<PlayerRecord, "id" | "rating" | "ratedGamesPlayed"> & {
      accountId?: string | null;
      guestAccountId?: string | null;
    })[],
    snapshots: ReadonlyMap<string, readonly RatingSnapshot[]>,
  ): Promise<void>;
  replaceSynergyState(records: readonly PlayerSynergyRecord[]): Promise<void>;
  recordMatchesSynergy(pairResults: readonly PairMatchSynergyResult[]): Promise<void>;
  listPairSynergies(accountIds: readonly string[]): Promise<readonly PlayerSynergyRecord[]>;
  getPairSynergy(accountIdA: string, accountIdB: string): Promise<PlayerSynergyRecord | null>;
  getBestPartner(accountId: string): Promise<{ partnerAccountId: string; username: string; synergyScore: number; matchesPlayed: number } | null>;
}

/** Tournaments and their brackets. */
export interface TournamentRepository {
  getTournament(tournamentId: string): Promise<TournamentRecord | null>;
  listTournaments(groupId: string): Promise<readonly TournamentRecord[]>;
  createTournament(tournament: TournamentRecord): Promise<void>;
  updateTournament(tournament: TournamentRecord): Promise<void>;
  deleteTournament(tournamentId: string, groupId: string): Promise<void>;
}

/** Drills, training plans and results. */
export interface TrainingRepository {
  listChallengeTemplates(groupId?: string): Promise<readonly ChallengeTemplateRecord[]>;
  getChallengeTemplate(id: string): Promise<ChallengeTemplateRecord | null>;
  getWeeklyTrainingPlan(groupId: string, year: number, weekNumber: number): Promise<{ plan: GroupTrainingPlanRecord; items: readonly GroupTrainingPlanItemRecord[] } | null>;
  listActiveGroupTrainingPlans(groupIds: readonly string[]): Promise<readonly { plan: GroupTrainingPlanRecord; groupName: string; challengeCount: number; completedCount: number }[]>;
  createWeeklyTrainingPlan(plan: GroupTrainingPlanRecord, items: readonly GroupTrainingPlanItemRecord[]): Promise<void>;
  recordTrainingResult(result: TrainingResultRecord, participants: readonly TrainingResultParticipantRecord[]): Promise<void>;
  getTrainingResult(resultId: string): Promise<TrainingResultRecord | null>;
  listTrainingResultsForChallenge(challengeId: string, options?: { accountId?: string; playerId?: string; groupId?: string; limit?: number }): Promise<readonly TrainingResultRecord[]>;
  listTrainingResultsForPlan(planId: string): Promise<readonly TrainingResultRecord[]>;
  getPlayerPersonalBests(accountId?: string, playerId?: string): Promise<ReadonlyMap<string, number>>;
  /** All results a signed-in player logged or took part in since a date, newest first. */
  listAccountTrainingResultsSince(accountId: string, since: Date): Promise<readonly TrainingResultRecord[]>;
  /** Most recent result per challenge for a player (as logger or participant), keyed by challenge id. */
  getPlayerLatestTrainingResults(accountId?: string, playerId?: string): Promise<ReadonlyMap<string, TrainingResultRecord>>;
  getPlayerTrainingProgress(accountId?: string, playerId?: string): Promise<TrainingProgressSummary>;
  getPersonalWeeklyTrainingPlan(accountId: string, year: number, weekNumber: number): Promise<{ plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[] } | null>;
  listPersonalTrainingPlans(accountId: string): Promise<readonly { plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[]; completedChallengeIds: readonly string[] }[]>;
  savePersonalWeeklyTrainingPlan(plan: PersonalTrainingPlanRecord, items: readonly PersonalTrainingPlanItemRecord[]): Promise<void>;
  listTrainingResultsForPersonalPlan(planId: string): Promise<readonly TrainingResultRecord[]>;
  /** All training results for an account, newest first. */
  listAccountTrainingResults(accountId: string, limit?: number): Promise<readonly TrainingResultRecord[]>;
  deleteTrainingResult(resultId: string, actorId: string): Promise<boolean>;
  updateTrainingResult(
    resultId: string,
    actorId: string,
    updates: {
      readonly scorePrimary: number;
      readonly scoreSecondary?: number | null;
      readonly metricValue: number;
      readonly notes?: string | null;
      readonly recordedAt: Date;
    },
  ): Promise<TrainingResultRecord | null>;
  listPendingPartnerTrainingRequests(accountId: string): Promise<readonly PartnerTrainingRequest[]>;
  respondToPartnerTrainingRequest(
    participantId: string,
    accountId: string,
    decision: "accepted" | "rejected",
  ): Promise<boolean>;
}

/** A write that was sent with an idempotency key, and what it wrote. */
export interface RequestReceipt {
  readonly accountId: string;
  readonly key: string;
  readonly action: string;
  readonly subjectId: string;
}

/** Idempotency keys already used (#354). Services go through `oncePerRequest`. */
export interface RequestReceiptRepository {
  /** The account's receipt for this key, holding the key for the rest of the transaction. */
  lockRequestReceipt(accountId: string, key: string): Promise<RequestReceipt | null>;
  insertRequestReceipt(receipt: RequestReceipt): Promise<void>;
}

/** Read-only history and recap queries across sessions. */
export interface RecapQueries {
  listPlayerSessionHistory(accountId: string): Promise<readonly PlayerSessionHistoryRecord[]>;
  listPlayerRecapMatches(accountId: string, year: number): Promise<readonly PlayerRecapMatch[]>;
  listGroupRecapMatches(groupId: string, year: number): Promise<readonly GroupRecapMatch[]>;
}

/** What a rating and chemistry replay reads and writes: the roster plus the rating area. */
export type ReplayRepository = Pick<GroupRepository, "listPlayers"> & RatingRepository;

/**
 * A repository slice that can open a transaction (#290). The transaction hands back the same
 * slice, so a service that asks for only some areas keeps that narrow view inside its
 * transactions too. The whole DomainRepository fits every Transactional slice of itself.
 */
export type Transactional<R> = R & {
  transaction<T>(operation: (repository: Transactional<R>) => Promise<T>): Promise<T>;
};

/**
 * The whole persistence boundary (#224): one interface per area, so a service can ask
 * for only the area it uses. Implementations still provide all of them.
 */
export interface DomainRepository
  extends IdentityRepository, GroupRepository, PlayRepository, RatingRepository,
    TournamentRepository, TrainingRepository, RequestReceiptRepository, RecapQueries {
  /**
   * Run `operation` atomically. Nested calls act as savepoints: the inner work
   * sees the outer transaction's writes, and an inner failure rolls back only
   * the inner work (#228).
   */
  transaction<T>(operation: (repository: DomainRepository) => Promise<T>): Promise<T>;
}
