import type { RequestReceipt, RosterOwner } from "@/lib/domain/repositories";
import type {
  AttendanceRecord,
  EmailVerificationTokenRecord,
  PartnerRequestRecord,
  PasswordResetTokenRecord,
  GroupRecord,
  GuestAccountRecord,
  PlayerAccountRecord,
  PlayerSynergyRecord,
  MatchPlayerRecord,
  GameFields,
  SessionGameRecord,
  MatchRecord,
  OAuthAccountRecord,
  PlayerRecord,
  RatingSnapshot,
  ReplayMatch,
  RoundRecord,
  RoundSitRecord,
  SessionRecord,
  TournamentRecord,
  ChallengeTemplateRecord,
  GroupTrainingPlanRecord,
  GroupTrainingPlanItemRecord,
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  TrainingResultRecord,
  TrainingResultParticipantRecord,
} from "@/lib/domain/types";
import type { InMemoryRepositories } from "@/test-support/in-memory-repositories";

export interface InMemoryState {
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
  /** Games filed against their session with no round: open play (#230). */
  sessionGames: SessionGameRecord[];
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
  requestReceipts: RequestReceipt[];
}

export type InMemorySeed = Partial<Omit<InMemoryState, "ratingSnapshots">> & {
  ratingSnapshots?: ReadonlyMap<string, readonly RatingSnapshot[]>;
};

/** Starting rating for a row whose owner this store doesn't hold. */
export const DEFAULT_INITIAL_RATING = 1000;

/** Account lists and searches never carry the password hash or email (matches Postgres). */
export function withoutPrivateAccountFields(account: PlayerAccountRecord): PlayerAccountRecord {
  return { ...account, passwordHash: null, email: null, emailVerified: false };
}

/** Whether a roster row belongs to this account or guest profile. */
export function ownedBy(player: PlayerRecord, owner: RosterOwner): boolean {
  return "accountId" in owner ? player.accountId === owner.accountId : player.guestAccountId === owner.guestAccountId;
}

/**
 * One area of the in-memory repository (#290), mirroring PostgresArea. It reads the
 * state and counters from the InMemoryRepositories it belongs to, so a rollback that
 * replaces the state is seen at once, and it calls other repository methods through
 * that repository so test subclasses and spies that replace one still take effect.
 */
export abstract class InMemoryArea {
  constructor(protected readonly repository: InMemoryRepositories) {}

  protected get state(): InMemoryState {
    return this.repository.state;
  }

  /** Every game with its session: round games through their round, and games filed by session. */
  protected get games(): (GameFields & { readonly roundId: string | null; readonly sessionId: string | undefined })[] {
    const sessionOfRound = new Map(this.state.rounds.map((round) => [round.id, round.sessionId]));
    return [
      ...this.state.matches.map((match) => ({ ...match, sessionId: sessionOfRound.get(match.roundId) })),
      ...this.state.sessionGames.map((game) => ({ ...game, roundId: null })),
    ];
  }
}
