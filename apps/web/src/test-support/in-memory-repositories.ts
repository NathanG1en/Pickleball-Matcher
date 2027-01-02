import type {
  DomainRepository,
  VersionedUpdate,
  IdentityRepository,
  GroupRepository,
  PlayRepository,
  RatingRepository,
  TournamentRepository,
  TrainingRepository,
  RequestReceiptRepository,
  RecapQueries,
} from "@/lib/domain/repositories";
import type { GameFields } from "@/lib/domain/types";
import { SYSTEM_CHALLENGE_TEMPLATES } from "@/lib/domain/default-challenges";
import type { InMemorySeed, InMemoryState } from "@/test-support/in-memory/state";
import { InMemoryIdentityRepository } from "@/test-support/in-memory/identity";
import { InMemoryGroupRepository } from "@/test-support/in-memory/groups";
import { InMemoryPlayRepository } from "@/test-support/in-memory/play";
import { InMemoryRatingRepository } from "@/test-support/in-memory/ratings";
import { InMemoryTournamentRepository } from "@/test-support/in-memory/tournaments";
import { InMemoryTrainingRepository } from "@/test-support/in-memory/training";
import { InMemoryRequestReceipts } from "@/test-support/in-memory/request-receipts";
import { InMemoryRecapQueries } from "@/test-support/in-memory/recaps";

/**
 * The in-memory DomainRepository used by tests. Each area lives in its own class under
 * in-memory/ (#290), as the Postgres repository does; this class holds the shared
 * state, the write counters and transactions, and hands each method to its area.
 */
export class InMemoryRepositories implements DomainRepository {
  /** Account session versions (#220); accounts start at 0. */
  readonly sessionVersions = new Map<string, number>();
  state: InMemoryState;
  writeCount = 0;
  committedTransactions = 0;
  private readonly identity = new InMemoryIdentityRepository(this);
  private readonly groups = new InMemoryGroupRepository(this);
  private readonly play = new InMemoryPlayRepository(this);
  private readonly ratings = new InMemoryRatingRepository(this);
  private readonly tournaments = new InMemoryTournamentRepository(this);
  private readonly training = new InMemoryTrainingRepository(this);
  private readonly receipts = new InMemoryRequestReceipts(this);
  private readonly recaps = new InMemoryRecapQueries(this);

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
      sessionGames: structuredClone(seed.sessionGames ?? []),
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
      requestReceipts: structuredClone(seed.requestReceipts ?? []),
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

  // Player accounts, sign-in tokens and OAuth links: InMemoryIdentityRepository (in-memory/identity.ts).
  getPlayerAccount(...args: Parameters<IdentityRepository["getPlayerAccount"]>) { return this.identity.getPlayerAccount(...args); }
  getPlayerAccountByUsername(...args: Parameters<IdentityRepository["getPlayerAccountByUsername"]>) { return this.identity.getPlayerAccountByUsername(...args); }
  getPlayerAccountByEmail(...args: Parameters<IdentityRepository["getPlayerAccountByEmail"]>) { return this.identity.getPlayerAccountByEmail(...args); }
  lockPlayerAccount(...args: Parameters<IdentityRepository["lockPlayerAccount"]>) { return this.identity.lockPlayerAccount(...args); }
  createPlayerAccount(...args: Parameters<IdentityRepository["createPlayerAccount"]>) { return this.identity.createPlayerAccount(...args); }
  deletePlayerAccount(...args: Parameters<IdentityRepository["deletePlayerAccount"]>) { return this.identity.deletePlayerAccount(...args); }
  updatePlayerAccountName(...args: Parameters<IdentityRepository["updatePlayerAccountName"]>) { return this.identity.updatePlayerAccountName(...args); }
  updatePlayerAccountUsername(...args: Parameters<IdentityRepository["updatePlayerAccountUsername"]>) { return this.identity.updatePlayerAccountUsername(...args); }
  updatePlayerAccountGender(...args: Parameters<IdentityRepository["updatePlayerAccountGender"]>) { return this.identity.updatePlayerAccountGender(...args); }
  updatePlayerAccountAvatar(...args: Parameters<IdentityRepository["updatePlayerAccountAvatar"]>) { return this.identity.updatePlayerAccountAvatar(...args); }
  updatePlayerAccountUiPreferences(...args: Parameters<IdentityRepository["updatePlayerAccountUiPreferences"]>) { return this.identity.updatePlayerAccountUiPreferences(...args); }
  updatePlayerAccountEmail(...args: Parameters<IdentityRepository["updatePlayerAccountEmail"]>) { return this.identity.updatePlayerAccountEmail(...args); }
  updatePlayerAccountPassword(...args: Parameters<IdentityRepository["updatePlayerAccountPassword"]>) { return this.identity.updatePlayerAccountPassword(...args); }
  getPlayerSessionVersion(...args: Parameters<IdentityRepository["getPlayerSessionVersion"]>) { return this.identity.getPlayerSessionVersion(...args); }
  createPasswordResetToken(...args: Parameters<IdentityRepository["createPasswordResetToken"]>) { return this.identity.createPasswordResetToken(...args); }
  getPasswordResetToken(...args: Parameters<IdentityRepository["getPasswordResetToken"]>) { return this.identity.getPasswordResetToken(...args); }
  deletePasswordResetToken(...args: Parameters<IdentityRepository["deletePasswordResetToken"]>) { return this.identity.deletePasswordResetToken(...args); }
  deletePasswordResetTokensForAccount(...args: Parameters<IdentityRepository["deletePasswordResetTokensForAccount"]>) { return this.identity.deletePasswordResetTokensForAccount(...args); }
  createEmailVerificationToken(...args: Parameters<IdentityRepository["createEmailVerificationToken"]>) { return this.identity.createEmailVerificationToken(...args); }
  getEmailVerificationToken(...args: Parameters<IdentityRepository["getEmailVerificationToken"]>) { return this.identity.getEmailVerificationToken(...args); }
  deleteEmailVerificationToken(...args: Parameters<IdentityRepository["deleteEmailVerificationToken"]>) { return this.identity.deleteEmailVerificationToken(...args); }
  deleteEmailVerificationTokensForAccount(...args: Parameters<IdentityRepository["deleteEmailVerificationTokensForAccount"]>) { return this.identity.deleteEmailVerificationTokensForAccount(...args); }
  createOAuthAccount(...args: Parameters<IdentityRepository["createOAuthAccount"]>) { return this.identity.createOAuthAccount(...args); }
  getOAuthAccount(...args: Parameters<IdentityRepository["getOAuthAccount"]>) { return this.identity.getOAuthAccount(...args); }
  listOAuthAccountsForPlayer(...args: Parameters<IdentityRepository["listOAuthAccountsForPlayer"]>) { return this.identity.listOAuthAccountsForPlayer(...args); }
  updatePlayerPrivacy(...args: Parameters<IdentityRepository["updatePlayerPrivacy"]>) { return this.identity.updatePlayerPrivacy(...args); }
  searchPlayerAccounts(...args: Parameters<IdentityRepository["searchPlayerAccounts"]>) { return this.identity.searchPlayerAccounts(...args); }
  listPlayerAccounts(...args: Parameters<IdentityRepository["listPlayerAccounts"]>) { return this.identity.listPlayerAccounts(...args); }

  // Groups, organizers, the roster and guest profiles: InMemoryGroupRepository (in-memory/groups.ts).
  getGroup(...args: Parameters<GroupRepository["getGroup"]>) { return this.groups.getGroup(...args); }
  getGroupsByName(...args: Parameters<GroupRepository["getGroupsByName"]>) { return this.groups.getGroupsByName(...args); }
  listPublicGroups(...args: Parameters<GroupRepository["listPublicGroups"]>) { return this.groups.listPublicGroups(...args); }
  listAccountGroups(...args: Parameters<GroupRepository["listAccountGroups"]>) { return this.groups.listAccountGroups(...args); }
  isGroupOrganizer(...args: Parameters<GroupRepository["isGroupOrganizer"]>) { return this.groups.isGroupOrganizer(...args); }
  addGroupOrganizer(...args: Parameters<GroupRepository["addGroupOrganizer"]>) { return this.groups.addGroupOrganizer(...args); }
  removeGroupOrganizer(...args: Parameters<GroupRepository["removeGroupOrganizer"]>) { return this.groups.removeGroupOrganizer(...args); }
  listGroupOrganizers(...args: Parameters<GroupRepository["listGroupOrganizers"]>) { return this.groups.listGroupOrganizers(...args); }
  transferGroupHost(...args: Parameters<GroupRepository["transferGroupHost"]>) { return this.groups.transferGroupHost(...args); }
  addPlayerToGroup(...args: Parameters<GroupRepository["addPlayerToGroup"]>) { return this.groups.addPlayerToGroup(...args); }
  getGuestAccount(...args: Parameters<GroupRepository["getGuestAccount"]>) { return this.groups.getGuestAccount(...args); }
  getGuestAccountByShareToken(...args: Parameters<GroupRepository["getGuestAccountByShareToken"]>) { return this.groups.getGuestAccountByShareToken(...args); }
  getGuestAccountStats(...args: Parameters<GroupRepository["getGuestAccountStats"]>) { return this.groups.getGuestAccountStats(...args); }
  listGuestAccountGroups(...args: Parameters<GroupRepository["listGuestAccountGroups"]>) { return this.groups.listGuestAccountGroups(...args); }
  listSharedGroupGuests(...args: Parameters<GroupRepository["listSharedGroupGuests"]>) { return this.groups.listSharedGroupGuests(...args); }
  addGuestAccountToGroup(...args: Parameters<GroupRepository["addGuestAccountToGroup"]>) { return this.groups.addGuestAccountToGroup(...args); }
  countGuestAccountRatedGroups(...args: Parameters<GroupRepository["countGuestAccountRatedGroups"]>) { return this.groups.countGuestAccountRatedGroups(...args); }
  joinPublicGroup(...args: Parameters<GroupRepository["joinPublicGroup"]>) { return this.groups.joinPublicGroup(...args); }
  leavePublicGroup(...args: Parameters<GroupRepository["leavePublicGroup"]>) { return this.groups.leavePublicGroup(...args); }
  updateGroupVisibility(...args: Parameters<GroupRepository["updateGroupVisibility"]>) { return this.groups.updateGroupVisibility(...args); }
  updateGroupName(...args: Parameters<GroupRepository["updateGroupName"]>) { return this.groups.updateGroupName(...args); }
  updateGroupOrganizerPermissions(...args: Parameters<GroupRepository["updateGroupOrganizerPermissions"]>) { return this.groups.updateGroupOrganizerPermissions(...args); }
  deleteGroup(...args: Parameters<GroupRepository["deleteGroup"]>) { return this.groups.deleteGroup(...args); }
  insertGroup(...args: Parameters<GroupRepository["insertGroup"]>) { return this.groups.insertGroup(...args); }
  createPlayer(...args: Parameters<GroupRepository["createPlayer"]>) { return this.groups.createPlayer(...args); }
  updatePlayer(...args: Parameters<GroupRepository["updatePlayer"]>) { return this.groups.updatePlayer(...args); }
  setStartingRating(...args: Parameters<GroupRepository["setStartingRating"]>) { return this.groups.setStartingRating(...args); }
  removePlayerFromGroup(...args: Parameters<GroupRepository["removePlayerFromGroup"]>) { return this.groups.removePlayerFromGroup(...args); }
  deletePlayer(...args: Parameters<GroupRepository["deletePlayer"]>) { return this.groups.deletePlayer(...args); }
  listPlayers(...args: Parameters<GroupRepository["listPlayers"]>) { return this.groups.listPlayers(...args); }
  getRosterEntry(...args: Parameters<GroupRepository["getRosterEntry"]>) { return this.groups.getRosterEntry(...args); }
  findRosterEntry(...args: Parameters<GroupRepository["findRosterEntry"]>) { return this.groups.findRosterEntry(...args); }
  listGuestProfileEntries(...args: Parameters<GroupRepository["listGuestProfileEntries"]>) { return this.groups.listGuestProfileEntries(...args); }
  lockGuestAccount(...args: Parameters<GroupRepository["lockGuestAccount"]>) { return this.groups.lockGuestAccount(...args); }
  sharedAGame(...args: Parameters<GroupRepository["sharedAGame"]>) { return this.groups.sharedAGame(...args); }
  foldPlayerInto(...args: Parameters<GroupRepository["foldPlayerInto"]>) { return this.groups.foldPlayerInto(...args); }
  updateRosterEntry(...args: Parameters<GroupRepository["updateRosterEntry"]>) { return this.groups.updateRosterEntry(...args); }
  deleteGuestAccount(...args: Parameters<GroupRepository["deleteGuestAccount"]>) { return this.groups.deleteGuestAccount(...args); }
  setGuestProfileStartingRating(...args: Parameters<GroupRepository["setGuestProfileStartingRating"]>) { return this.groups.setGuestProfileStartingRating(...args); }

  // Sessions, attendance, rounds, games and partner requests: InMemoryPlayRepository (in-memory/play.ts).
  listSessions(...args: Parameters<PlayRepository["listSessions"]>) { return this.play.listSessions(...args); }
  lockPartnerRequests(...args: Parameters<PlayRepository["lockPartnerRequests"]>) { return this.play.lockPartnerRequests(...args); }
  lockGroupSessionStart(...args: Parameters<PlayRepository["lockGroupSessionStart"]>) { return this.play.lockGroupSessionStart(...args); }
  listPartnerRequests(...args: Parameters<PlayRepository["listPartnerRequests"]>) { return this.play.listPartnerRequests(...args); }
  getPartnerRequest(...args: Parameters<PlayRepository["getPartnerRequest"]>) { return this.play.getPartnerRequest(...args); }
  insertPartnerRequest(...args: Parameters<PlayRepository["insertPartnerRequest"]>) { return this.play.insertPartnerRequest(...args); }
  updatePartnerRequest(...args: Parameters<PlayRepository["updatePartnerRequest"]>) { return this.play.updatePartnerRequest(...args); }
  getSession(...args: Parameters<PlayRepository["getSession"]>) { return this.play.getSession(...args); }
  listAttendance(...args: Parameters<PlayRepository["listAttendance"]>) { return this.play.listAttendance(...args); }
  listLiveStampRounds(...args: Parameters<PlayRepository["listLiveStampRounds"]>) { return this.play.listLiveStampRounds(...args); }
  listOpenPlaySyncGames(...args: Parameters<PlayRepository["listOpenPlaySyncGames"]>) { return this.play.listOpenPlaySyncGames(...args); }
  listSessionGames(...args: Parameters<PlayRepository["listSessionGames"]>) { return this.play.listSessionGames(...args); }
  insertSessionGame(...args: Parameters<PlayRepository["insertSessionGame"]>) { return this.play.insertSessionGame(...args); }
  listStartedRounds(...args: Parameters<PlayRepository["listStartedRounds"]>) { return this.play.listStartedRounds(...args); }
  getRound(...args: Parameters<PlayRepository["getRound"]>) { return this.play.getRound(...args); }
  getRoundCompletionContext(...args: Parameters<PlayRepository["getRoundCompletionContext"]>) { return this.play.getRoundCompletionContext(...args); }
  getMatch(...args: Parameters<PlayRepository["getMatch"]>) { return this.play.getMatch(...args); }
  insertSession(...args: Parameters<PlayRepository["insertSession"]>) { return this.play.insertSession(...args); }
  updateSession(...args: Parameters<PlayRepository["updateSession"]>) { return this.play.updateSession(...args); }
  updateSessionName(...args: Parameters<PlayRepository["updateSessionName"]>) { return this.play.updateSessionName(...args); }
  deleteSession(...args: Parameters<PlayRepository["deleteSession"]>) { return this.play.deleteSession(...args); }
  saveAttendance(...args: Parameters<PlayRepository["saveAttendance"]>) { return this.play.saveAttendance(...args); }
  addRoundSit(...args: Parameters<PlayRepository["addRoundSit"]>) { return this.play.addRoundSit(...args); }
  removeRoundSit(...args: Parameters<PlayRepository["removeRoundSit"]>) { return this.play.removeRoundSit(...args); }
  insertStartedRound(...args: Parameters<PlayRepository["insertStartedRound"]>) { return this.play.insertStartedRound(...args); }
  insertMatch(...args: Parameters<PlayRepository["insertMatch"]>) { return this.play.insertMatch(...args); }
  updateMatch<M extends GameFields>(match: M, expectedVersion: number) { return this.play.updateMatch(match, expectedVersion); }
  getMatchResultContexts(...args: Parameters<PlayRepository["getMatchResultContexts"]>) { return this.play.getMatchResultContexts(...args); }
  updateMatches<M extends GameFields>(updates: readonly VersionedUpdate<M>[]) { return this.play.updateMatches(updates); }
  updateMatchPlayers(...args: Parameters<PlayRepository["updateMatchPlayers"]>) { return this.play.updateMatchPlayers(...args); }
  deleteMatch(...args: Parameters<PlayRepository["deleteMatch"]>) { return this.play.deleteMatch(...args); }
  updateRound(...args: Parameters<PlayRepository["updateRound"]>) { return this.play.updateRound(...args); }
  deleteRound(...args: Parameters<PlayRepository["deleteRound"]>) { return this.play.deleteRound(...args); }

  // Ratings and chemistry: InMemoryRatingRepository (in-memory/ratings.ts).
  listReplayMatches(...args: Parameters<RatingRepository["listReplayMatches"]>) { return this.ratings.listReplayMatches(...args); }
  replaceRatingState(...args: Parameters<RatingRepository["replaceRatingState"]>) { return this.ratings.replaceRatingState(...args); }
  lockSynergyState(...args: Parameters<RatingRepository["lockSynergyState"]>) { return this.ratings.lockSynergyState(...args); }
  replaceSynergyState(...args: Parameters<RatingRepository["replaceSynergyState"]>) { return this.ratings.replaceSynergyState(...args); }
  listPairSynergies(...args: Parameters<RatingRepository["listPairSynergies"]>) { return this.ratings.listPairSynergies(...args); }
  getPairSynergy(...args: Parameters<RatingRepository["getPairSynergy"]>) { return this.ratings.getPairSynergy(...args); }
  getBestPartner(...args: Parameters<RatingRepository["getBestPartner"]>) { return this.ratings.getBestPartner(...args); }
  recordMatchesSynergy(...args: Parameters<RatingRepository["recordMatchesSynergy"]>) { return this.ratings.recordMatchesSynergy(...args); }

  // Tournaments and their brackets: InMemoryTournamentRepository (in-memory/tournaments.ts).
  getTournament(...args: Parameters<TournamentRepository["getTournament"]>) { return this.tournaments.getTournament(...args); }
  listTournaments(...args: Parameters<TournamentRepository["listTournaments"]>) { return this.tournaments.listTournaments(...args); }
  createTournament(...args: Parameters<TournamentRepository["createTournament"]>) { return this.tournaments.createTournament(...args); }
  updateTournament(...args: Parameters<TournamentRepository["updateTournament"]>) { return this.tournaments.updateTournament(...args); }
  deleteTournament(...args: Parameters<TournamentRepository["deleteTournament"]>) { return this.tournaments.deleteTournament(...args); }

  // Drills, training plans and results: InMemoryTrainingRepository (in-memory/training.ts).
  listChallengeTemplates(...args: Parameters<TrainingRepository["listChallengeTemplates"]>) { return this.training.listChallengeTemplates(...args); }
  getChallengeTemplate(...args: Parameters<TrainingRepository["getChallengeTemplate"]>) { return this.training.getChallengeTemplate(...args); }
  getWeeklyTrainingPlan(...args: Parameters<TrainingRepository["getWeeklyTrainingPlan"]>) { return this.training.getWeeklyTrainingPlan(...args); }
  listActiveGroupTrainingPlans(...args: Parameters<TrainingRepository["listActiveGroupTrainingPlans"]>) { return this.training.listActiveGroupTrainingPlans(...args); }
  createWeeklyTrainingPlan(...args: Parameters<TrainingRepository["createWeeklyTrainingPlan"]>) { return this.training.createWeeklyTrainingPlan(...args); }
  recordTrainingResult(...args: Parameters<TrainingRepository["recordTrainingResult"]>) { return this.training.recordTrainingResult(...args); }
  getTrainingResult(...args: Parameters<TrainingRepository["getTrainingResult"]>) { return this.training.getTrainingResult(...args); }
  listTrainingResultsForChallenge(...args: Parameters<TrainingRepository["listTrainingResultsForChallenge"]>) { return this.training.listTrainingResultsForChallenge(...args); }
  listTrainingResultsForPlan(...args: Parameters<TrainingRepository["listTrainingResultsForPlan"]>) { return this.training.listTrainingResultsForPlan(...args); }
  getPlayerPersonalBests(...args: Parameters<TrainingRepository["getPlayerPersonalBests"]>) { return this.training.getPlayerPersonalBests(...args); }
  listAccountTrainingResultsSince(...args: Parameters<TrainingRepository["listAccountTrainingResultsSince"]>) { return this.training.listAccountTrainingResultsSince(...args); }
  getPlayerLatestTrainingResults(...args: Parameters<TrainingRepository["getPlayerLatestTrainingResults"]>) { return this.training.getPlayerLatestTrainingResults(...args); }
  getPlayerTrainingProgress(...args: Parameters<TrainingRepository["getPlayerTrainingProgress"]>) { return this.training.getPlayerTrainingProgress(...args); }
  deleteTrainingResult(...args: Parameters<TrainingRepository["deleteTrainingResult"]>) { return this.training.deleteTrainingResult(...args); }
  updateTrainingResult(...args: Parameters<TrainingRepository["updateTrainingResult"]>) { return this.training.updateTrainingResult(...args); }
  listPendingPartnerTrainingRequests(...args: Parameters<TrainingRepository["listPendingPartnerTrainingRequests"]>) { return this.training.listPendingPartnerTrainingRequests(...args); }
  respondToPartnerTrainingRequest(...args: Parameters<TrainingRepository["respondToPartnerTrainingRequest"]>) { return this.training.respondToPartnerTrainingRequest(...args); }
  getPersonalWeeklyTrainingPlan(...args: Parameters<TrainingRepository["getPersonalWeeklyTrainingPlan"]>) { return this.training.getPersonalWeeklyTrainingPlan(...args); }
  savePersonalWeeklyTrainingPlan(...args: Parameters<TrainingRepository["savePersonalWeeklyTrainingPlan"]>) { return this.training.savePersonalWeeklyTrainingPlan(...args); }
  listTrainingResultsForPersonalPlan(...args: Parameters<TrainingRepository["listTrainingResultsForPersonalPlan"]>) { return this.training.listTrainingResultsForPersonalPlan(...args); }
  listPersonalTrainingPlans(...args: Parameters<TrainingRepository["listPersonalTrainingPlans"]>) { return this.training.listPersonalTrainingPlans(...args); }
  listAccountTrainingResults(...args: Parameters<TrainingRepository["listAccountTrainingResults"]>) { return this.training.listAccountTrainingResults(...args); }

  // Idempotency keys already used: InMemoryRequestReceipts (in-memory/request-receipts.ts).
  lockRequestReceipt(...args: Parameters<RequestReceiptRepository["lockRequestReceipt"]>) { return this.receipts.lockRequestReceipt(...args); }
  insertRequestReceipt(...args: Parameters<RequestReceiptRepository["insertRequestReceipt"]>) { return this.receipts.insertRequestReceipt(...args); }

  // Read-only history and recap queries: InMemoryRecapQueries (in-memory/recaps.ts).
  listPlayerSessionHistory(...args: Parameters<RecapQueries["listPlayerSessionHistory"]>) { return this.recaps.listPlayerSessionHistory(...args); }
  listPlayerRecapMatches(...args: Parameters<RecapQueries["listPlayerRecapMatches"]>) { return this.recaps.listPlayerRecapMatches(...args); }
  listGroupRecapMatches(...args: Parameters<RecapQueries["listGroupRecapMatches"]>) { return this.recaps.listGroupRecapMatches(...args); }
}
