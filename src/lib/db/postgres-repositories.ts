import { AppError } from "@/lib/errors/app-error";
import { randomBytes } from "node:crypto";
import type postgres from "postgres";

import type { DomainRepository, VersionedUpdate } from "@/lib/domain/repositories";
import { parseGroupOrganizerPermissions } from "@/lib/auth/group-permissions";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";
import { parseUiPreferences, type ResolvedUiPreferences } from "@/lib/preferences/ui-preferences";
import {
  type AttendanceRecord,
  type EmailVerificationTokenRecord,
  type PartnerRequestRecord,
  type PasswordResetTokenRecord,
  type GroupRecord,
  type GroupOrganizerPermissions,
  type GroupOrganizerRecord,
  type GroupRecapMatch,
  type GuestAccountRecord,
  type SharedGroupGuestSummary,
  DEFAULT_GROUP_ORGANIZER_PERMISSIONS,
  MatchPlayerRecord,
  LiveStampRound,
  OpenPlaySyncRound,
  MatchRecord,
  MatchResultContext,
  OAuthAccountRecord,
  PlayerRecord,
  PlayerAccountRecord,
  PlayerGender,
  ProfileVisibilitySettings,
  PlayerRecapMatch,
  PlayerRecapParticipant,
  PlayerSessionHistoryRecord,
  PlayerSynergyRecord,
  PairMatchSynergyResult,
  PublicGroupRecord,
  RatingSnapshot,
  ReplayMatch,
  RoundRecord,
  RoundCompletionContext,
  RoundSitRecord,
  SessionRecord,
  SessionType,
  StartedRoundRecord,
  TournamentRecord,
  TournamentDivision,
  TournamentBracket,
  TournamentFormat,
  TeamTournamentData,
  ChallengeTemplateRecord,
  ChallengeTrackingFormat,
  ChallengeParticipantFormat,
  ChallengeSkillCategory,
  GroupTrainingPlanRecord,
  GroupTrainingPlanItemRecord,
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  TrainingResultRecord,
  TrainingResultParticipantRecord,
  PartnerTrainingRequest,
  TrainingProgressSummary,
} from "@/lib/domain/types";
import type { ScoreBreakdown } from "@/lib/matchmaking/types";
import { updateSynergyState } from "@/lib/synergy/calculator";
import { replayRatings } from "@/lib/domain/rating-replay";
import { replayRatingsAndSynergies } from "@/lib/domain/synergy-replay";
import { calculateWeeklyStreak, getWeekRange } from "@/lib/domain/training-calculator";
import { normalizeDrillSkillLevels } from "@/lib/domain/drill-skill-levels";

export class RepositoryConflictError extends AppError {
  constructor(message = "The record changed before this update was saved.") {
    super(message, 409);
    this.name = "RepositoryConflictError";
  }
}

type PartnerRequestRow = {
  id: string; session_id: string; requester_player_id: string; partner_player_id: string;
  status: PartnerRequestRecord["status"]; created_at: Date; resolved_at: Date | null; version: number;
};
const mapPartnerRequest = (row: PartnerRequestRow): PartnerRequestRecord => ({
  id: row.id, sessionId: row.session_id, requesterPlayerId: row.requester_player_id,
  partnerPlayerId: row.partner_player_id, status: row.status, createdAt: row.created_at, resolvedAt: row.resolved_at, version: row.version,
});

type GroupRow = {
  id: string;
  name: string;
  created_at: Date;
  is_public: boolean;
  owner_account_id: string | null;
  organizer_permissions?: unknown;
};

type SessionRow = {
  id: string;
  group_id: string;
  court_count: number;
  court_player_counts: number[] | null;
  stay_together_pairs?: [string, string][];
  status: "active" | "completed";
  current_round_number: number;
  started_at: Date;
  ended_at: Date | null;
  version: number;
  type?: "regular" | "open_play" | null;
  name?: string | null;
};

type PlayerRow = {
  id: string;
  group_id: string;
  name: string;
  gender?: "male" | "female" | null;
  initial_rating: number;
  rating: number;
  rated_games_played: number;
  active: boolean;
  account_id: string | null;
  guest_account_id?: string | null;
  guest_share_token?: string | null;
  username?: string | null;
  is_public?: boolean | null;
  visibility_settings?: unknown;
  avatar_color?: string | null;
  avatar_icon?: string | null;
  pinned?: boolean;
  initial_rating_edited?: boolean;
};

type GuestAccountRow = {
  id: string;
  name: string;
  gender?: "male" | "female" | null;
  initial_rating: number;
  rating: number;
  rated_games_played: number;
  share_token: string;
  created_in_group_id?: string | null;
  created_at: Date;
};

type PlayerAccountRow = {
  id: string;
  username: string;
  name: string;
  gender?: "male" | "female" | null;
  is_public?: boolean;
  visibility_settings?: unknown;
  password_hash?: string | null;
  skill_level: "beginner" | "intermediate" | "advanced";
  initial_rating: number;
  rating?: number;
  rated_games_played?: number;
  email?: string | null;
  email_verified?: boolean;
  avatar_color?: string | null;
  avatar_icon?: string | null;
  ui_preferences?: unknown;
  created_at: Date;
};

type OAuthAccountRow = {
  id: string;
  account_id: string;
  provider: string;
  provider_user_id: string;
  email: string | null;
  created_at: Date;
};

type PasswordResetTokenRow = {
  id: string;
  account_id: string;
  token_hash: string;
  expires_at: Date;
  created_at: Date;
};

type EmailVerificationTokenRow = {
  id: string;
  account_id: string;
  email: string;
  token_hash: string;
  expires_at: Date;
  created_at: Date;
};

type PlayerSynergyRow = {
  account_id_1: string;
  account_id_2: string;
  matches_played: number;
  wins: number;
  synergy_score: number;
  weight_sum?: number | null;
  contribution_sum?: number | null;
  weight_sq_sum?: number | null;
  updated_at: Date;
};

type AttendanceRow = {
  session_id: string;
  player_id: string;
  joined_round: number;
  left_round: number | null;
  joined_at?: Date | null;
  left_at?: Date | null;
};

type RoundRow = {
  id: string;
  session_id: string;
  round_number: number;
  status: "started" | "completed" | "cancelled";
  seed: string | number;
  score_breakdown: ScoreBreakdown;
  created_at: Date;
  started_at: Date;
  completed_at: Date | null;
  version: number;
};

type MatchRow = {
  id: string;
  round_id: string;
  court_number: number;
  status: "pending" | "completed" | "cancelled";
  team1_score: number | null;
  team2_score: number | null;
  completed_at: Date | null;
  version: number;
  rated: boolean;
};

type MatchPlayerRow = {
  match_id: string;
  player_id: string;
  team: 1 | 2;
  rating_before: number | null;
  rating_after: number | null;
};

type SitRow = { round_id: string; player_id: string };

type TournamentRow = {
  id: string;
  group_id: string;
  name: string;
  status: "draft" | "active" | "completed";
  divisions: TournamentDivision[] | string;
  brackets: Record<string, TournamentBracket> | string;
  created_at: Date;
  updated_at: Date;
  format?: TournamentFormat | null;
  team_data?: TeamTournamentData | string | null;
};

function parseJsonField<T>(value: unknown, defaultValue: T): T {
  if (value === null || value === undefined) return defaultValue;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return defaultValue;
    }
  }
  if (typeof value === "object") {
    return value as T;
  }
  return defaultValue;
}

const mapTournament = (row: TournamentRow): TournamentRecord => {
  const divisions = parseJsonField<TournamentDivision[]>(row.divisions, []);
  const brackets = parseJsonField<Record<string, TournamentBracket>>(row.brackets, {});
  const teamData = parseJsonField<TeamTournamentData | null>(row.team_data, null);
  return {
    id: row.id,
    groupId: row.group_id,
    name: row.name,
    status: row.status,
    divisions: Array.isArray(divisions) ? divisions : [],
    brackets: typeof brackets === "object" && brackets !== null ? brackets : {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    format: row.format ?? "bracket",
    teamData: teamData && typeof teamData === "object" ? teamData : null,
  };
};

type ChallengeTemplateRow = {
  id: string;
  scope: "system" | "group";
  group_id: string | null;
  title: string;
  slug: string;
  description: string;
  instructions: string;
  skill_category: ChallengeSkillCategory;
  skill_levels?: string[] | null;
  participant_format: ChallengeParticipantFormat;
  tracking_format: ChallengeTrackingFormat;
  score_unit: string;
  higher_is_better: boolean;
  default_target_goal: number | null;
  recommended_duration_minutes: number | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
};

const mapChallengeTemplate = (row: ChallengeTemplateRow): ChallengeTemplateRecord => ({
  id: row.id,
  scope: row.scope,
  groupId: row.group_id,
  title: row.title,
  slug: row.slug,
  description: row.description,
  instructions: row.instructions,
  skillCategory: row.skill_category,
  skillLevels: normalizeDrillSkillLevels(row.skill_levels),
  participantFormat: row.participant_format,
  trackingFormat: row.tracking_format,
  scoreUnit: row.score_unit,
  higherIsBetter: row.higher_is_better,
  defaultTargetGoal: row.default_target_goal,
  recommendedDurationMinutes: row.recommended_duration_minutes,
  isActive: row.is_active,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

type GroupTrainingPlanRow = {
  id: string;
  group_id: string;
  year: number;
  week_number: number;
  title: string;
  focus_notes: string | null;
  status: "draft" | "published" | "archived";
  published_at: Date | null;
  created_by_account_id: string | null;
  created_at: Date;
  updated_at: Date;
};

const mapGroupTrainingPlan = (row: GroupTrainingPlanRow): GroupTrainingPlanRecord => ({
  id: row.id,
  groupId: row.group_id,
  year: row.year,
  weekNumber: row.week_number,
  title: row.title,
  focusNotes: row.focus_notes,
  status: row.status,
  publishedAt: row.published_at,
  createdByAccountId: row.created_by_account_id,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

type GroupTrainingPlanItemRow = {
  id: string;
  plan_id: string;
  challenge_id: string;
  custom_goal_description: string | null;
  target_benchmark: number | null;
  sort_order: number;
  challenge_scope?: "system" | "group";
  challenge_group_id?: string | null;
  challenge_title?: string;
  challenge_slug?: string;
  challenge_description?: string;
  challenge_instructions?: string;
  challenge_skill_category?: ChallengeSkillCategory;
  challenge_skill_levels?: string[] | null;
  challenge_participant_format?: ChallengeParticipantFormat;
  challenge_tracking_format?: ChallengeTrackingFormat;
  challenge_score_unit?: string;
  challenge_higher_is_better?: boolean;
  challenge_default_target_goal?: number | null;
  challenge_recommended_duration_minutes?: number | null;
  challenge_is_active?: boolean;
  challenge_created_at?: Date;
  challenge_updated_at?: Date;
};

const mapGroupTrainingPlanItem = (row: GroupTrainingPlanItemRow): GroupTrainingPlanItemRecord => ({
  id: row.id,
  planId: row.plan_id,
  challengeId: row.challenge_id,
  customGoalDescription: row.custom_goal_description,
  targetBenchmark: row.target_benchmark,
  sortOrder: row.sort_order,
  challenge: row.challenge_title
    ? {
        id: row.challenge_id,
        scope: row.challenge_scope ?? "system",
        groupId: row.challenge_group_id,
        title: row.challenge_title,
        slug: row.challenge_slug ?? "",
        description: row.challenge_description ?? "",
        instructions: row.challenge_instructions ?? "",
        skillCategory: row.challenge_skill_category ?? "dinking",
        skillLevels: normalizeDrillSkillLevels(row.challenge_skill_levels),
        participantFormat: row.challenge_participant_format ?? "individual",
        trackingFormat: row.challenge_tracking_format ?? "highest_score",
        scoreUnit: row.challenge_score_unit ?? "reps",
        higherIsBetter: row.challenge_higher_is_better ?? true,
        defaultTargetGoal: row.challenge_default_target_goal,
        recommendedDurationMinutes: row.challenge_recommended_duration_minutes,
        isActive: row.challenge_is_active ?? true,
        createdAt: row.challenge_created_at ?? new Date(),
        updatedAt: row.challenge_updated_at ?? new Date(),
      }
    : undefined,
});

type PersonalTrainingPlanRow = {
  id: string;
  account_id: string;
  year: number;
  week_number: number;
  title: string;
  focus_notes: string | null;
  status: "active" | "completed" | "archived";
  created_at: Date;
  updated_at: Date;
};

const mapPersonalTrainingPlan = (row: PersonalTrainingPlanRow): PersonalTrainingPlanRecord => ({
  id: row.id,
  accountId: row.account_id,
  year: row.year,
  weekNumber: row.week_number,
  title: row.title,
  focusNotes: row.focus_notes,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

type PersonalTrainingPlanItemRow = GroupTrainingPlanItemRow;

const mapPersonalTrainingPlanItem = (row: PersonalTrainingPlanItemRow): PersonalTrainingPlanItemRecord => ({
  id: row.id,
  planId: row.plan_id,
  challengeId: row.challenge_id,
  customGoalDescription: row.custom_goal_description,
  targetBenchmark: row.target_benchmark !== null ? Number(row.target_benchmark) : null,
  sortOrder: row.sort_order,
  challenge: row.challenge_title
    ? {
        id: row.challenge_id,
        scope: row.challenge_scope ?? "system",
        groupId: row.challenge_group_id,
        title: row.challenge_title,
        slug: row.challenge_slug ?? "",
        description: row.challenge_description ?? "",
        instructions: row.challenge_instructions ?? "",
        skillCategory: row.challenge_skill_category ?? "dinking",
        skillLevels: normalizeDrillSkillLevels(row.challenge_skill_levels),
        participantFormat: row.challenge_participant_format ?? "individual",
        trackingFormat: row.challenge_tracking_format ?? "highest_score",
        scoreUnit: row.challenge_score_unit ?? "reps",
        higherIsBetter: row.challenge_higher_is_better ?? true,
        defaultTargetGoal: row.challenge_default_target_goal !== null ? Number(row.challenge_default_target_goal) : null,
        recommendedDurationMinutes: row.challenge_recommended_duration_minutes,
        isActive: row.challenge_is_active ?? true,
        createdAt: row.challenge_created_at ?? new Date(),
        updatedAt: row.challenge_updated_at ?? new Date(),
      }
    : undefined,
});

type TrainingResultRow = {
  id: string;
  account_id: string | null;
  group_id: string | null;
  plan_item_id: string | null;
  challenge_id: string;
  logged_by_player_id: string | null;
  score_primary: number;
  score_secondary: number | null;
  metric_value: number;
  completed: boolean;
  notes: string | null;
  recorded_at: Date;
  version: number;
};

const mapTrainingResult = (row: TrainingResultRow): TrainingResultRecord => ({
  id: row.id,
  accountId: row.account_id,
  groupId: row.group_id,
  planItemId: row.plan_item_id,
  challengeId: row.challenge_id,
  loggedByPlayerId: row.logged_by_player_id,
  scorePrimary: Number(row.score_primary),
  scoreSecondary: row.score_secondary !== null && row.score_secondary !== undefined ? Number(row.score_secondary) : null,
  metricValue: Number(row.metric_value),
  completed: row.completed,
  notes: row.notes,
  recordedAt: row.recorded_at,
  version: row.version,
});

const mapGroup = (row: GroupRow): GroupRecord => ({
  id: row.id,
  name: row.name,
  createdAt: row.created_at,
  isPublic: row.is_public,
  ownerAccountId: row.owner_account_id,
  organizerPermissions: parseGroupOrganizerPermissions(row.organizer_permissions),
});

const mapSession = (row: SessionRow): SessionRecord => ({
  id: row.id,
  groupId: row.group_id,
  courtCount: row.court_count,
  stayTogetherPairs: row.stay_together_pairs ?? [],
  courtPlayerCounts: row.court_player_counts?.length ? row.court_player_counts as (2 | 3 | 4)[] : undefined,
  status: row.status,
  currentRoundNumber: row.current_round_number,
  startedAt: row.started_at,
  endedAt: row.ended_at,
  version: row.version,
  type: (row.type as SessionType) ?? "regular",
  name: row.name ?? null,
});

const mapPlayer = (row: PlayerRow): PlayerRecord => ({
  id: row.id,
  groupId: row.group_id,
  name: row.name,
  initialRating: row.initial_rating,
  rating: row.rating,
  ratedGamesPlayed: row.rated_games_played,
  active: row.active,
  accountId: row.account_id,
  guestAccountId: row.guest_account_id ?? null,
  guestShareToken: row.guest_share_token ?? null,
  username: row.username ?? null,
  gender: row.gender ?? null,
  isPublic: row.is_public ?? true,
  visibilitySettings: row.visibility_settings
    ? parseProfileVisibilitySettings(row.visibility_settings, row.is_public ?? true)
    : undefined,
  avatarColor: row.avatar_color ?? null,
  avatarIcon: row.avatar_icon ?? null,
  pinned: row.pinned ?? false,
  initialRatingEdited: row.initial_rating_edited ?? false,
});

const mapGuestAccount = (row: GuestAccountRow): GuestAccountRecord => ({
  id: row.id,
  name: row.name,
  gender: row.gender ?? null,
  initialRating: row.initial_rating,
  rating: row.rating,
  ratedGamesPlayed: row.rated_games_played,
  shareToken: row.share_token,
  createdInGroupId: row.created_in_group_id ?? null,
  createdAt: row.created_at,
});

const mapPlayerAccount = (row: PlayerAccountRow): PlayerAccountRecord => ({
  id: row.id,
  username: row.username,
  name: row.name,
  gender: (row.gender as PlayerGender) ?? undefined,
  isPublic: row.is_public ?? true,
  visibilitySettings: parseProfileVisibilitySettings(row.visibility_settings, row.is_public ?? true),
  passwordHash: row.password_hash ?? null,
  skillLevel: row.skill_level,
  initialRating: row.initial_rating,
  rating: row.rating ?? row.initial_rating,
  ratedGamesPlayed: row.rated_games_played ?? 0,
  email: row.email ?? null,
  emailVerified: row.email_verified ?? false,
  avatarColor: row.avatar_color ?? null,
  avatarIcon: row.avatar_icon ?? null,
  uiPreferences: parseUiPreferences(row.ui_preferences),
  createdAt: row.created_at,
});

const mapOAuthAccount = (row: OAuthAccountRow): OAuthAccountRecord => ({
  id: row.id,
  accountId: row.account_id,
  provider: row.provider,
  providerUserId: row.provider_user_id,
  email: row.email,
  createdAt: row.created_at,
});

const mapPasswordResetToken = (row: PasswordResetTokenRow): PasswordResetTokenRecord => ({
  id: row.id,
  accountId: row.account_id,
  tokenHash: row.token_hash,
  expiresAt: row.expires_at,
  createdAt: row.created_at,
});

const mapEmailVerificationToken = (row: EmailVerificationTokenRow): EmailVerificationTokenRecord => ({
  id: row.id,
  accountId: row.account_id,
  email: row.email,
  tokenHash: row.token_hash,
  expiresAt: row.expires_at,
  createdAt: row.created_at,
});

const mapPlayerSynergy = (row: PlayerSynergyRow): PlayerSynergyRecord => ({
  accountId1: row.account_id_1,
  accountId2: row.account_id_2,
  matchesPlayed: row.matches_played,
  wins: row.wins,
  synergyScore: row.synergy_score,
  weightSum: row.weight_sum ?? undefined,
  contributionSum: row.contribution_sum ?? undefined,
  weightSqSum: row.weight_sq_sum ?? undefined,
  updatedAt: row.updated_at,
});

const mapAttendance = (row: AttendanceRow): AttendanceRecord => ({
  sessionId: row.session_id,
  playerId: row.player_id,
  joinedRound: row.joined_round,
  leftRound: row.left_round,
  joinedAt: row.joined_at ?? null,
  leftAt: row.left_at ?? null,
});

const mapRound = (row: RoundRow): RoundRecord => ({
  id: row.id,
  sessionId: row.session_id,
  roundNumber: row.round_number,
  status: row.status,
  seed: Number(row.seed),
  scoreBreakdown: row.score_breakdown,
  createdAt: row.created_at,
  startedAt: row.started_at,
  completedAt: row.completed_at,
  version: row.version,
});

const mapMatch = (row: MatchRow): MatchRecord => ({
  id: row.id,
  roundId: row.round_id,
  courtNumber: row.court_number,
  status: row.status,
  team1Score: row.team1_score,
  team2Score: row.team2_score,
  completedAt: row.completed_at,
  version: row.version,
  rated: row.rated,
});

const mapMatchPlayer = (row: MatchPlayerRow): MatchPlayerRecord => ({
  matchId: row.match_id,
  playerId: row.player_id,
  team: row.team,
  ratingBefore: row.rating_before,
  ratingAfter: row.rating_after,
});

const mapSit = (row: SitRow): RoundSitRecord => ({
  roundId: row.round_id,
  playerId: row.player_id,
});

export class PostgresRepositories implements DomainRepository {
  private readonly query: postgres.Sql;
  private readonly inTransaction: boolean;

  constructor(
    private readonly database: postgres.Sql,
    private readonly activeTransaction?: postgres.TransactionSql,
  ) {
    this.query = (activeTransaction ?? database) as unknown as postgres.Sql;
    this.inTransaction = Boolean(activeTransaction);
  }

  /**
   * Run `operation` atomically. Called on a repository that is already inside a
   * transaction, it opens a savepoint on the same connection (#228): the inner
   * work sees the outer transaction's uncommitted writes and keeps its locks,
   * and a failure rolls back only the inner work. Opening a second connection
   * here instead would hide those writes and could deadlock on a lock the outer
   * transaction already holds.
   */
  async transaction<T>(operation: (repository: DomainRepository) => Promise<T>): Promise<T> {
    if (this.activeTransaction) {
      return (await this.activeTransaction.savepoint((savepoint) =>
        operation(new PostgresRepositories(this.database, savepoint)),
      )) as unknown as T;
    }
    return (await this.database.begin((transaction) =>
      operation(new PostgresRepositories(this.database, transaction)),
    )) as unknown as T;
  }

  async getGroup(groupId: string): Promise<GroupRecord | null> {
    const rows = await this.query<GroupRow[]>`
      select id, name, created_at, is_public, owner_account_id, organizer_permissions
      from groups where id = ${groupId}
    `;
    return rows[0] ? mapGroup(rows[0]) : null;
  }

  async getGroupsByName(name: string): Promise<readonly GroupRecord[]> {
    const rows = await this.query<GroupRow[]>`
      select id, name, created_at, is_public, owner_account_id, organizer_permissions
      from groups where name = ${name.trim()}
    `;
    return rows.map(mapGroup);
  }

  async listPublicGroups(search: string, accountId?: string): Promise<readonly PublicGroupRecord[]> {
    const term = search.trim();
    const rows = await this.query<{
      id: string;
      name: string;
      player_count: number;
      is_member: boolean;
      is_host: boolean;
      is_organizer: boolean;
    }[]>`
      select g.id, g.name, count(distinct p.id)::int as player_count,
        coalesce(bool_or(mine.id is not null), false) as is_member,
        coalesce(g.owner_account_id = ${accountId ?? ""}, false) as is_host,
        (coalesce(g.owner_account_id = ${accountId ?? ""}, false) or coalesce(bool_or(org.account_id is not null), false)) as is_organizer
      from groups g
      left join players p on p.group_id = g.id and p.active = true
      left join players mine on mine.group_id = g.id and mine.account_id = ${accountId ?? ""} and mine.active = true
      left join group_organizers org on org.group_id = g.id and org.account_id = ${accountId ?? ""}
      where g.is_public = true
        and (${term} = '' or strpos(lower(g.name), lower(${term})) > 0)
      group by g.id, g.name, g.owner_account_id
      order by g.name
      limit 50
    `;
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      playerCount: row.player_count,
      isMember: row.is_member,
      isHost: row.is_host,
      isOrganizer: row.is_organizer,
    }));
  }

  async listAccountGroups(accountId: string): Promise<readonly PublicGroupRecord[]> {
    const rows = await this.query<{
      id: string; name: string; player_count: number; is_member: boolean; is_host: boolean; is_organizer: boolean;
    }[]>`
      select g.id, g.name, count(distinct roster.id)::int as player_count,
        coalesce(bool_or(mine.id is not null), false) as is_member,
        coalesce(g.owner_account_id = ${accountId}, false) as is_host,
        (coalesce(g.owner_account_id = ${accountId}, false) or coalesce(bool_or(org.account_id is not null), false)) as is_organizer
      from groups g
      left join players roster on roster.group_id = g.id and roster.active = true
      left join players mine on mine.group_id = g.id and mine.account_id = ${accountId} and mine.active = true
      left join group_organizers org on org.group_id = g.id and org.account_id = ${accountId}
      where g.owner_account_id = ${accountId} or org.account_id = ${accountId} or mine.id is not null
      group by g.id, g.name, g.owner_account_id
      order by g.name
    `;
    return rows.map((row) => ({
      id: row.id, name: row.name, playerCount: row.player_count,
      isMember: row.is_member, isHost: row.is_host, isOrganizer: row.is_organizer,
    }));
  }

  async isGroupOrganizer(groupId: string, accountId: string): Promise<boolean> {
    const rows = await this.query<{ allowed: boolean }[]>`
      select exists (
        select 1 from groups where id = ${groupId} and owner_account_id = ${accountId}
        union all
        select 1 from group_organizers where group_id = ${groupId} and account_id = ${accountId}
      ) as allowed
    `;
    return rows[0]?.allowed === true;
  }

  async addGroupOrganizer(groupId: string, accountId: string): Promise<void> {
    await this.query`
      insert into group_organizers (group_id, account_id)
      select ${groupId}, ${accountId}
      where exists (select 1 from groups where id = ${groupId})
        and exists (select 1 from player_accounts where id = ${accountId})
      on conflict (group_id, account_id) do nothing
    `;
  }

  async removeGroupOrganizer(groupId: string, accountId: string): Promise<void> {
    await this.query`
      delete from group_organizers
      where group_id = ${groupId} and account_id = ${accountId}
    `;
  }

  async listGroupOrganizers(groupId: string): Promise<readonly GroupOrganizerRecord[]> {
    const rows = await this.query<{ account_id: string; username: string; name: string; is_host: boolean }[]>`
      select p.id as account_id, p.username, p.name, true as is_host
      from groups g join player_accounts p on p.id = g.owner_account_id
      where g.id = ${groupId}
      union all
      select p.id as account_id, p.username, p.name, false as is_host
      from group_organizers o join player_accounts p on p.id = o.account_id
      where o.group_id = ${groupId}
      order by is_host desc, name
    `;
    return rows.map((row) => ({ accountId: row.account_id, username: row.username, name: row.name, isHost: row.is_host }));
  }

  async transferGroupHost(groupId: string, newHostAccountId: string): Promise<void> {
    const current = await this.getGroup(groupId);
    if (!current) return;
    const oldHostAccountId = current.ownerAccountId;

    await this.query`update groups set owner_account_id = ${newHostAccountId} where id = ${groupId}`;
    await this.query`delete from group_organizers where group_id = ${groupId} and account_id = ${newHostAccountId}`;
    if (oldHostAccountId) {
      await this.query`
        insert into group_organizers (group_id, account_id)
        select ${groupId}, ${oldHostAccountId}
        where exists (select 1 from groups where id = ${groupId})
          and exists (select 1 from player_accounts where id = ${oldHostAccountId})
        on conflict (group_id, account_id) do nothing
      `;
    }
  }

  async getPlayerAccount(accountId: string): Promise<PlayerAccountRecord | null> {
    const rows = await this.query<PlayerAccountRow[]>`
      select id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, initial_rating, rating, rated_games_played, email, email_verified, avatar_color, avatar_icon, ui_preferences, created_at
      from player_accounts where id = ${accountId}
    `;
    return rows[0] ? mapPlayerAccount(rows[0]) : null;
  }

  async getPlayerAccountByUsername(username: string): Promise<PlayerAccountRecord | null> {
    const rows = await this.query<PlayerAccountRow[]>`
      select id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, initial_rating, rating, rated_games_played, email, email_verified, avatar_color, avatar_icon, ui_preferences, created_at
      from player_accounts where username = ${username.trim().toLowerCase()}
    `;
    return rows[0] ? mapPlayerAccount(rows[0]) : null;
  }

  async getPlayerAccountByEmail(email: string): Promise<PlayerAccountRecord | null> {
    const rows = await this.query<PlayerAccountRow[]>`
      select id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, initial_rating, rating, rated_games_played, email, email_verified, avatar_color, avatar_icon, ui_preferences, created_at
      from player_accounts where lower(trim(email)) = ${email.trim().toLowerCase()}
    `;
    return rows[0] ? mapPlayerAccount(rows[0]) : null;
  }

  async createPlayerAccount(account: PlayerAccountRecord): Promise<void> {
    const visibilityJson = account.visibilitySettings ? JSON.stringify(account.visibilitySettings) : null;
    await this.query`
      insert into player_accounts (id, username, name, gender, is_public, visibility_settings, initial_rating, rating, rated_games_played, password_hash, skill_level, email, email_verified, created_at)
      values (${account.id}, ${account.username.trim().toLowerCase()}, ${account.name}, ${account.gender ?? null}, ${account.isPublic ?? true}, ${visibilityJson}::jsonb, ${account.initialRating}, ${account.initialRating}, 0, ${account.passwordHash ?? null}, ${account.skillLevel}, ${account.email?.trim().toLowerCase() ?? null}, ${account.emailVerified ?? false}, ${account.createdAt})
    `;
  }

  async updatePlayerAccountEmail(accountId: string, email: string | null, emailVerified: boolean): Promise<void> {
    const normalized = email ? email.trim().toLowerCase() : null;
    await this.query`
      update player_accounts
      set email = ${normalized},
          email_verified = ${emailVerified}
      where id = ${accountId}
    `;
  }

  async updatePlayerAccountPassword(accountId: string, passwordHash: string): Promise<void> {
    await this.query`
      update player_accounts
      set password_hash = ${passwordHash}, session_version = session_version + 1
      where id = ${accountId}
    `;
  }

  async getPlayerSessionVersion(accountId: string): Promise<number | null> {
    const rows = await this.query<{ session_version: number }[]>`
      select session_version from player_accounts where id = ${accountId}
    `;
    return rows[0] ? Number(rows[0].session_version) : null;
  }

  async createPasswordResetToken(token: PasswordResetTokenRecord): Promise<void> {
    await this.query`
      insert into password_reset_tokens (id, account_id, token_hash, expires_at, created_at)
      values (${token.id}, ${token.accountId}, ${token.tokenHash}, ${token.expiresAt}, ${token.createdAt})
    `;
  }

  async getPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null> {
    const rows = await this.query<PasswordResetTokenRow[]>`
      select id, account_id, token_hash, expires_at, created_at
      from password_reset_tokens
      where token_hash = ${tokenHash}
    `;
    return rows[0] ? mapPasswordResetToken(rows[0]) : null;
  }

  async deletePasswordResetToken(id: string): Promise<boolean> {
    const rows = await this.query<{ id: string }[]>`delete from password_reset_tokens where id = ${id} returning id`;
    return rows.length > 0;
  }

  async deletePasswordResetTokensForAccount(accountId: string): Promise<void> {
    await this.query`delete from password_reset_tokens where account_id = ${accountId}`;
  }

  async createEmailVerificationToken(token: EmailVerificationTokenRecord): Promise<void> {
    await this.query`
      insert into email_verification_tokens (id, account_id, email, token_hash, expires_at, created_at)
      values (${token.id}, ${token.accountId}, ${token.email.trim().toLowerCase()}, ${token.tokenHash}, ${token.expiresAt}, ${token.createdAt})
    `;
  }

  async getEmailVerificationToken(tokenHash: string): Promise<EmailVerificationTokenRecord | null> {
    const rows = await this.query<EmailVerificationTokenRow[]>`
      select id, account_id, email, token_hash, expires_at, created_at
      from email_verification_tokens
      where token_hash = ${tokenHash}
    `;
    return rows[0] ? mapEmailVerificationToken(rows[0]) : null;
  }

  async deleteEmailVerificationToken(id: string): Promise<boolean> {
    const rows = await this.query<{ id: string }[]>`delete from email_verification_tokens where id = ${id} returning id`;
    return rows.length > 0;
  }

  async deleteEmailVerificationTokensForAccount(accountId: string): Promise<void> {
    await this.query`delete from email_verification_tokens where account_id = ${accountId}`;
  }

  async createOAuthAccount(account: OAuthAccountRecord): Promise<void> {
    await this.query`
      insert into oauth_accounts (id, account_id, provider, provider_user_id, email, created_at)
      values (${account.id}, ${account.accountId}, ${account.provider}, ${account.providerUserId}, ${account.email?.trim().toLowerCase() ?? null}, ${account.createdAt})
      on conflict (provider, provider_user_id) do update set
        email = excluded.email
    `;
  }

  async getOAuthAccount(provider: string, providerUserId: string): Promise<OAuthAccountRecord | null> {
    const rows = await this.query<OAuthAccountRow[]>`
      select id, account_id, provider, provider_user_id, email, created_at
      from oauth_accounts
      where provider = ${provider} and provider_user_id = ${providerUserId}
    `;
    return rows[0] ? mapOAuthAccount(rows[0]) : null;
  }

  async listOAuthAccountsForPlayer(accountId: string): Promise<readonly OAuthAccountRecord[]> {
    const rows = await this.query<OAuthAccountRow[]>`
      select id, account_id, provider, provider_user_id, email, created_at
      from oauth_accounts
      where account_id = ${accountId}
      order by created_at asc
    `;
    return rows.map(mapOAuthAccount);
  }

  async updatePlayerAccountName(accountId: string, name: string): Promise<void> {
    await this.query.begin(async (transaction) => {
      const transactionQuery = transaction as unknown as postgres.Sql;
      await transactionQuery`update player_accounts set name = ${name} where id = ${accountId}`;
      await transactionQuery`update players set name = ${name} where account_id = ${accountId}`;
    });
  }

  async updatePlayerAccountUsername(accountId: string, username: string): Promise<void> {
    await this.query`
      update player_accounts set username = ${username.trim().toLowerCase()}
      where id = ${accountId}
    `;
  }

  async updatePlayerAccountGender(accountId: string, gender: "male" | "female"): Promise<void> {
    await this.query.begin(async (transaction) => {
      const transactionQuery = transaction as unknown as postgres.Sql;
      await transactionQuery`update player_accounts set gender = ${gender} where id = ${accountId}`;
      await transactionQuery`update players set gender = ${gender} where account_id = ${accountId}`;
    });
  }

  async updatePlayerAccountAvatar(accountId: string, avatarColor: string | null, avatarIcon: string | null): Promise<void> {
    await this.query`
      update player_accounts
      set avatar_color = ${avatarColor},
          avatar_icon = ${avatarIcon}
      where id = ${accountId}
    `;
  }

  async updatePlayerAccountUiPreferences(accountId: string, uiPreferences: ResolvedUiPreferences): Promise<void> {
    await this.query`
      update player_accounts
      set ui_preferences = ${JSON.stringify(uiPreferences)}::jsonb
      where id = ${accountId}
    `;
  }

  async updatePlayerPrivacy(accountId: string, isPublic: boolean, visibilitySettings?: ProfileVisibilitySettings): Promise<void> {
    if (visibilitySettings) {
      await this.query`
        update player_accounts
        set is_public = ${isPublic},
            visibility_settings = ${JSON.stringify(visibilitySettings)}::jsonb
        where id = ${accountId}
      `;
    } else {
      await this.query`
        update player_accounts set is_public = ${isPublic}
        where id = ${accountId}
      `;
    }
  }

  async listPairSynergies(accountIds: readonly string[]): Promise<readonly PlayerSynergyRecord[]> {
    if (accountIds.length < 2) return [];
    const rows = await this.query<PlayerSynergyRow[]>`
      select account_id_1, account_id_2, matches_played, wins, synergy_score, weight_sum, contribution_sum, weight_sq_sum, updated_at
      from player_synergy
      where account_id_1 = any(${[...accountIds]}::text[])
        and account_id_2 = any(${[...accountIds]}::text[])
    `;
    return rows.map(mapPlayerSynergy);
  }

  async getPairSynergy(accountIdA: string, accountIdB: string): Promise<PlayerSynergyRecord | null> {
    if (accountIdA === accountIdB) return null;
    const [first, second] = accountIdA < accountIdB ? [accountIdA, accountIdB] : [accountIdB, accountIdA];
    const rows = await this.query<PlayerSynergyRow[]>`
      select account_id_1, account_id_2, matches_played, wins, synergy_score, weight_sum, contribution_sum, weight_sq_sum, updated_at
      from player_synergy
      where account_id_1 = ${first} and account_id_2 = ${second}
    `;
    return rows[0] ? mapPlayerSynergy(rows[0]) : null;
  }

  async getBestPartner(accountId: string): Promise<{ partnerAccountId: string; username: string; synergyScore: number; matchesPlayed: number } | null> {
    const rows = await this.query<{ partner_account_id: string; username: string; synergy_score: number; matches_played: number }[]>`
      select
        case when s.account_id_1 = ${accountId} then s.account_id_2 else s.account_id_1 end as partner_account_id,
        p.username,
        s.synergy_score,
        s.matches_played
      from player_synergy s
      join player_accounts p on p.id = (case when s.account_id_1 = ${accountId} then s.account_id_2 else s.account_id_1 end)
      where (s.account_id_1 = ${accountId} or s.account_id_2 = ${accountId})
        and s.matches_played >= 1
      order by s.synergy_score desc, s.matches_played desc
      limit 1
    `;
    if (!rows[0]) return null;
    return {
      partnerAccountId: rows[0].partner_account_id,
      username: rows[0].username,
      synergyScore: rows[0].synergy_score,
      matchesPlayed: rows[0].matches_played,
    };
  }

  async lockGroupSessionStart(groupId: string): Promise<void> {
    if (!this.inTransaction) throw new Error("Starting a session requires a transaction.");
    await this.query`select pg_advisory_xact_lock(hashtextextended('pickleball:session-start:' || ${groupId}, 0))`;
  }

  async lockSynergyState(): Promise<void> {
    if (!this.inTransaction) throw new Error("Chemistry replay requires a transaction.");
    await this.query`select pg_advisory_xact_lock(hashtextextended('pickleball:synergy-state', 0))`;
  }

  async replaceSynergyState(records: readonly PlayerSynergyRecord[]): Promise<void> {
    if (!this.inTransaction) throw new Error("Chemistry replacement requires a transaction.");
    // The upsert below would quietly accept a pair listed twice with the same
    // values, so reject duplicates up front, before anything is written.
    const pairKeys = new Set(records.map(r => `${r.accountId1}\u0000${r.accountId2}`));
    if (pairKeys.size !== records.length) {
      throw new Error("Chemistry replacement lists the same pair more than once.");
    }
    // Leave the table equal to `records`, but write only what differs (#223): a
    // score save usually changes a few pairs, so deleting and re-inserting every
    // row rewrote the whole table each time. Pairs missing from `records` are
    // deleted, new pairs inserted, and existing pairs updated only when a value
    // changed. The delete and the upsert touch disjoint keys, so one statement is
    // safe. Empty input still clears the table; the caller holds the lock.
    await this.query`
      with incoming as (
        select * from unnest(
          ${records.map(r => r.accountId1)}::text[], ${records.map(r => r.accountId2)}::text[],
          ${records.map(r => r.matchesPlayed)}::int[], ${records.map(r => r.wins)}::int[],
          ${records.map(r => r.synergyScore)}::float8[], ${records.map(r => r.weightSum ?? 0)}::float8[],
          ${records.map(r => r.contributionSum ?? 0)}::float8[], ${records.map(r => r.weightSqSum ?? 0)}::float8[],
          ${records.map(r => r.updatedAt.toISOString())}::timestamptz[])
        as t(account_id_1, account_id_2, matches_played, wins, synergy_score,
          weight_sum, contribution_sum, weight_sq_sum, updated_at)
      ),
      removed as (
        delete from player_synergy s
        where not exists (
          select 1 from incoming i where i.account_id_1 = s.account_id_1 and i.account_id_2 = s.account_id_2
        )
        returning 1
      )
      insert into player_synergy (account_id_1, account_id_2, matches_played, wins, synergy_score,
        weight_sum, contribution_sum, weight_sq_sum, updated_at)
      select * from incoming
      where (select count(*) from removed) >= 0
      on conflict (account_id_1, account_id_2) do update set
        matches_played = excluded.matches_played, wins = excluded.wins,
        synergy_score = excluded.synergy_score, weight_sum = excluded.weight_sum,
        contribution_sum = excluded.contribution_sum, weight_sq_sum = excluded.weight_sq_sum,
        updated_at = excluded.updated_at
      where (player_synergy.matches_played, player_synergy.wins, player_synergy.synergy_score,
          player_synergy.weight_sum, player_synergy.contribution_sum, player_synergy.weight_sq_sum,
          player_synergy.updated_at)
        is distinct from (excluded.matches_played, excluded.wins, excluded.synergy_score,
          excluded.weight_sum, excluded.contribution_sum, excluded.weight_sq_sum, excluded.updated_at)
    `;
  }

  async recordMatchesSynergy(pairResults: readonly PairMatchSynergyResult[]): Promise<void> {
    if (pairResults.length === 0) return;
    if (!this.inTransaction) {
      await this.transaction(repository => repository.recordMatchesSynergy(pairResults));
      return;
    }
    await this.lockSynergyState();
    for (const pair of pairResults) {
      if (pair.accountIdA === pair.accountIdB) continue;
      const [first, second] = pair.accountIdA < pair.accountIdB
        ? [pair.accountIdA, pair.accountIdB]
        : [pair.accountIdB, pair.accountIdA];

      const existing = await this.getPairSynergy(first, second);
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

      await this.query`
        insert into player_synergy (
          account_id_1, account_id_2, matches_played, wins, synergy_score,
          weight_sum, contribution_sum, weight_sq_sum, updated_at
        )
        values (
          ${first},
          ${second},
          ${updated.matchesPlayed},
          ${updated.wins},
          ${updated.synergyScore},
          ${updated.weightSum},
          ${updated.contributionSum},
          ${updated.weightSqSum},
          now()
        )
        on conflict (account_id_1, account_id_2) do update set
          matches_played = excluded.matches_played,
          wins = excluded.wins,
          synergy_score = excluded.synergy_score,
          weight_sum = excluded.weight_sum,
          contribution_sum = excluded.contribution_sum,
          weight_sq_sum = excluded.weight_sq_sum,
          updated_at = now()
      `;
    }
  }

  async searchPlayerAccounts(query: string, limit: number = 10): Promise<readonly PlayerAccountRecord[]> {
    const trimmed = query.trim().toLowerCase().replace(/^@/, "");
    if (!trimmed) return [];
    const searchTerm = `%${trimmed}%`;
    const rows = await this.query<PlayerAccountRow[]>`
      -- Lists and searches feed pages and other players' views: never the password hash or email.
      select id, username, name, gender, is_public, visibility_settings, null::text as password_hash, skill_level, initial_rating, rating, rated_games_played, null::text as email, false as email_verified, avatar_color, avatar_icon, ui_preferences, created_at
      from player_accounts
      where (username ilike ${searchTerm} or name ilike ${searchTerm})
      order by (username = ${trimmed}) desc, username asc
      limit ${limit}
    `;
    return rows.map(mapPlayerAccount);
  }

  async listPlayerAccounts(search: string = "", limit: number = 50): Promise<readonly PlayerAccountRecord[]> {
    const trimmed = search.trim().toLowerCase().replace(/^@/, "");
    const searchTerm = `%${trimmed}%`;
    const rows = await this.query<PlayerAccountRow[]>`
      -- Lists and searches feed pages and other players' views: never the password hash or email.
      select id, username, name, gender, is_public, visibility_settings, null::text as password_hash, skill_level, initial_rating, rating, rated_games_played, null::text as email, false as email_verified, avatar_color, avatar_icon, ui_preferences, created_at
      from player_accounts
      where (${trimmed} = '' or username ilike ${searchTerm} or name ilike ${searchTerm})
      order by (${trimmed} != '' and username = ${trimmed}) desc, name asc, username asc
      limit ${limit}
    `;
    return rows.map(mapPlayerAccount);
  }

  async addPlayerToGroup(accountId: string, groupId: string): Promise<PlayerRecord | null> {
    await this.query`
      insert into players (id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id)
      select 'ply_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
             g.id, a.name, a.gender, a.initial_rating, a.rating, a.rated_games_played, true, a.id
      from groups g cross join player_accounts a
      where g.id = ${groupId} and a.id = ${accountId}
      on conflict (group_id, account_id) where account_id is not null do update set active = true, rating = excluded.rating, rated_games_played = excluded.rated_games_played
    `;

    const existing = await this.query<PlayerRow[]>`
      select p.id, p.group_id, coalesce(a.name, p.name) as name, coalesce(p.gender, a.gender) as gender, p.initial_rating,
             coalesce(a.rating, p.rating) as rating,
             coalesce(a.rated_games_played, p.rated_games_played) as rated_games_played,
             p.active, p.account_id, a.username,
             a.is_public as is_public,
             a.visibility_settings as visibility_settings,
             a.avatar_color as avatar_color,
             a.avatar_icon as avatar_icon
      from players p
      left join player_accounts a on a.id = p.account_id
      where p.account_id = ${accountId} and p.group_id = ${groupId}
    `;
    return existing[0] ? mapPlayer(existing[0]) : null;
  }

  async linkGuestPlayer(groupId: string, playerId: string, accountId: string): Promise<PlayerRecord | null> {
    return (await this.transaction(async (tx) => {
      const txRepo = tx as PostgresRepositories;
      await txRepo.lockSynergyState();
      // Keep the baseline stable through linking/replay, including maintenance corrections.
      const accountRows = await txRepo.query<PlayerAccountRow[]>`
        select id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, initial_rating, rating, rated_games_played, email, email_verified, avatar_color, avatar_icon, ui_preferences, created_at
        from player_accounts
        where id = ${accountId}
        for update
      `;
      if (!accountRows[0]) return null;
      const account = mapPlayerAccount(accountRows[0]);

      const guestRows = await txRepo.query<PlayerRow[]>`
        select id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, guest_account_id
        from players
        where id = ${playerId} and group_id = ${groupId}
      `;
      if (!guestRows[0] || guestRows[0].account_id !== null) {
        return null;
      }
      const oldGuestAccountId = guestRows[0].guest_account_id ?? null;

      // Guard against merging two players who played in the exact same match.
      const collision = await txRepo.query<{ has_collision: boolean }[]>`
        select exists (
          select 1
          from match_players mp1
          join match_players mp2 on mp2.match_id = mp1.match_id
          join players p2 on p2.id = mp2.player_id
          where mp1.player_id = ${playerId}
            and p2.account_id = ${accountId}
            and mp2.player_id <> ${playerId}
        ) as has_collision
      `;
      if (collision[0]?.has_collision) {
        throw new Error("Cannot link: these players played in the same match.");
      }

      const existingInGroup = await txRepo.query<PlayerRow[]>`
        select id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id
        from players
        where group_id = ${groupId} and account_id = ${accountId}
      `;

      if (existingInGroup.length > 0) {
        const targetPlayerId = existingInGroup[0].id;

        // Merge session_attendance
        const sAttendances = await txRepo.query<AttendanceRow[]>`
          select session_id, player_id, joined_round, left_round
          from session_attendance
          where player_id = ${playerId}
        `;
        for (const sa of sAttendances) {
          const targetAtt = await txRepo.query<AttendanceRow[]>`
            select session_id, player_id, joined_round, left_round
            from session_attendance
            where session_id = ${sa.session_id} and player_id = ${targetPlayerId}
          `;
          if (targetAtt[0]) {
            const minJoined = Math.min(targetAtt[0].joined_round, sa.joined_round);
            const mergedLeft =
              targetAtt[0].left_round === null || sa.left_round === null
                ? null
                : Math.max(targetAtt[0].left_round, sa.left_round);
            await txRepo.query`
              update session_attendance
              set joined_round = ${minJoined}, left_round = ${mergedLeft}
              where session_id = ${sa.session_id} and player_id = ${targetPlayerId}
            `;
            await txRepo.query`
              delete from session_attendance
              where session_id = ${sa.session_id} and player_id = ${playerId}
            `;
          } else {
            await txRepo.query`
              update session_attendance
              set player_id = ${targetPlayerId}
              where session_id = ${sa.session_id} and player_id = ${playerId}
            `;
          }
        }

        // Merge match_players
        const sMatches = await txRepo.query<MatchPlayerRow[]>`
          select match_id, player_id, team, rating_before, rating_after
          from match_players
          where player_id = ${playerId}
        `;
        for (const sm of sMatches) {
          const targetMp = await txRepo.query<MatchPlayerRow[]>`
            select match_id, player_id
            from match_players
            where match_id = ${sm.match_id} and player_id = ${targetPlayerId}
          `;
          if (targetMp[0]) {
            await txRepo.query`
              delete from match_players
              where match_id = ${sm.match_id} and player_id = ${playerId}
            `;
          } else {
            await txRepo.query`
              update match_players
              set player_id = ${targetPlayerId}
              where match_id = ${sm.match_id} and player_id = ${playerId}
            `;
          }
        }

        // Merge round_sits
        const sSits = await txRepo.query<SitRow[]>`
          select round_id, player_id
          from round_sits
          where player_id = ${playerId}
        `;
        for (const ss of sSits) {
          const targetSit = await txRepo.query<SitRow[]>`
            select round_id, player_id
            from round_sits
            where round_id = ${ss.round_id} and player_id = ${targetPlayerId}
          `;
          if (targetSit[0]) {
            await txRepo.query`
              delete from round_sits
              where round_id = ${ss.round_id} and player_id = ${playerId}
            `;
          } else {
            await txRepo.query`
              update round_sits
              set player_id = ${targetPlayerId}
              where round_id = ${ss.round_id} and player_id = ${playerId}
            `;
          }
        }

        // Delete guest player
        await txRepo.query`
          delete from players
          where id = ${playerId} and group_id = ${groupId} and account_id is null
        `;

        // Update target player record
        await txRepo.query`
          update players
          set active = true,
              gender = coalesce(players.gender, ${guestRows[0].gender ?? null}, ${account.gender ?? null}),
              name = ${account.name}
          where id = ${targetPlayerId} and group_id = ${groupId}
        `;

        if (oldGuestAccountId) {
          await txRepo.query`
            delete from guest_accounts
            where id = ${oldGuestAccountId}
              and not exists (select 1 from players where guest_account_id = ${oldGuestAccountId})
          `;
        }

        await replayRatingsAndSynergies(groupId, txRepo);

        const finalRows = await txRepo.query<PlayerRow[]>`
          select id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, guest_account_id
          from players
          where id = ${targetPlayerId} and group_id = ${groupId}
        `;
        if (!finalRows[0]) return null;

        return {
          ...mapPlayer(finalRows[0]),
          username: account.username,
        };
      }

      const updatedRows = await txRepo.query<PlayerRow[]>`
        update players
        set account_id = ${accountId},
            guest_account_id = null,
            name = ${account.name},
            gender = coalesce(players.gender, ${account.gender ?? null}),
            initial_rating = ${account.initialRating},
            rating = coalesce(${account.rating ?? null}, initial_rating),
            rated_games_played = ${account.ratedGamesPlayed ?? 0},
            active = true
        where id = ${playerId} and group_id = ${groupId} and account_id is null
        returning id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, guest_account_id
      `;
      if (!updatedRows[0]) return null;

      if (oldGuestAccountId) {
        await txRepo.query`
          delete from guest_accounts
          where id = ${oldGuestAccountId}
            and not exists (select 1 from players where guest_account_id = ${oldGuestAccountId})
        `;
      }

      await replayRatingsAndSynergies(groupId, txRepo);

      return {
        ...mapPlayer(updatedRows[0]),
        username: account.username,
        isPublic: account.isPublic,
        visibilitySettings: account.visibilitySettings,
      };
    })) ?? null;
  }

  async getGuestAccount(guestAccountId: string): Promise<GuestAccountRecord | null> {
    const rows = await this.query<GuestAccountRow[]>`
      select id, name, gender, initial_rating, rating, rated_games_played, share_token, created_in_group_id, created_at
      from guest_accounts
      where id = ${guestAccountId}
    `;
    return rows[0] ? mapGuestAccount(rows[0]) : null;
  }

  async getGuestAccountByShareToken(shareToken: string): Promise<GuestAccountRecord | null> {
    const trimmed = shareToken.trim();
    if (!trimmed) return null;
    const rows = await this.query<GuestAccountRow[]>`
      select id, name, gender, initial_rating, rating, rated_games_played, share_token, created_in_group_id, created_at
      from guest_accounts
      where share_token = ${trimmed}
    `;
    return rows[0] ? mapGuestAccount(rows[0]) : null;
  }

  async getGuestAccountStats(
    guestAccountId: string,
  ): Promise<{ sessions: number; wins: number; losses: number }> {
    const rows = await this.query<
      { sessions: string | number; wins: string | number; losses: string | number }[]
    >`
      select
        count(distinct r.session_id) as sessions,
        count(*) filter (
          where (mp.team = 1 and m.team1_score > m.team2_score)
             or (mp.team = 2 and m.team2_score > m.team1_score)
        ) as wins,
        count(*) filter (
          where (mp.team = 1 and m.team1_score < m.team2_score)
             or (mp.team = 2 and m.team2_score < m.team1_score)
        ) as losses
      from players p
      join match_players mp on mp.player_id = p.id
      join matches m on m.id = mp.match_id
      join rounds r on r.id = m.round_id
      where p.guest_account_id = ${guestAccountId}
        and m.status = 'completed'
        and m.team1_score is not null
        and m.team2_score is not null
    `;
    return {
      sessions: Number(rows[0]?.sessions ?? 0),
      wins: Number(rows[0]?.wins ?? 0),
      losses: Number(rows[0]?.losses ?? 0),
    };
  }

  async listGuestAccountGroups(
    guestAccountId: string,
  ): Promise<readonly { groupId: string; groupName: string; playerId: string; active: boolean }[]> {
    const rows = await this.query<
      { group_id: string; group_name: string; player_id: string; active: boolean }[]
    >`
      select p.group_id, g.name as group_name, p.id as player_id, p.active
      from players p
      join groups g on g.id = p.group_id
      where p.guest_account_id = ${guestAccountId}
      order by g.name asc, p.id asc
    `;
    return rows.map((row) => ({
      groupId: row.group_id,
      groupName: row.group_name,
      playerId: row.player_id,
      active: row.active,
    }));
  }

  async listSharedGroupGuests(
    organizerAccountId: string,
    excludeGroupId: string,
  ): Promise<readonly SharedGroupGuestSummary[]> {
    const rows = await this.query<
      {
        guest_account_id: string;
        name: string;
        gender: "male" | "female" | null;
        initial_rating: number;
        rating: number;
        rated_games_played: number;
        share_token: string;
        source_group_id: string;
        source_group_name: string;
      }[]
    >`
      select distinct on (ga.id)
        ga.id as guest_account_id,
        ga.name,
        ga.gender,
        ga.initial_rating,
        ga.rating,
        ga.rated_games_played,
        ga.share_token,
        g.id as source_group_id,
        g.name as source_group_name
      from guest_accounts ga
      join players p on p.guest_account_id = ga.id and p.active = true
      join groups g on g.id = p.group_id
      where p.group_id <> ${excludeGroupId}
        and (
          g.owner_account_id = ${organizerAccountId}
          or exists (
            select 1 from group_organizers go
            where go.group_id = g.id and go.account_id = ${organizerAccountId}
          )
        )
        and not exists (
          select 1 from players existing
          where existing.group_id = ${excludeGroupId}
            and existing.guest_account_id = ga.id
            and existing.active = true
        )
      order by ga.id, g.created_at desc
    `;
    return rows
      .map((row) => ({
        guestAccountId: row.guest_account_id,
        name: row.name,
        gender: row.gender ?? null,
        initialRating: row.initial_rating,
        rating: row.rating,
        ratedGamesPlayed: row.rated_games_played,
        shareToken: row.share_token,
        sourceGroupId: row.source_group_id,
        sourceGroupName: row.source_group_name,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async addGuestAccountToGroup(guestAccountId: string, groupId: string): Promise<PlayerRecord | null> {
    const guestRows = await this.query<GuestAccountRow[]>`
      select id, name, gender, initial_rating, rating, rated_games_played, share_token, created_in_group_id, created_at
      from guest_accounts
      where id = ${guestAccountId}
    `;
    if (!guestRows[0]) return null;
    const guest = mapGuestAccount(guestRows[0]);

    const existing = await this.query<PlayerRow[]>`
      select p.id, p.group_id, coalesce(ga.name, p.name) as name, coalesce(p.gender, ga.gender) as gender,
             coalesce(ga.initial_rating, p.initial_rating) as initial_rating,
             coalesce(ga.rating, p.rating) as rating,
             coalesce(ga.rated_games_played, p.rated_games_played) as rated_games_played,
             p.active, p.account_id, p.guest_account_id, ga.share_token as guest_share_token,
             p.pinned, p.initial_rating_edited
      from players p
      left join guest_accounts ga on ga.id = p.guest_account_id
      where p.group_id = ${groupId} and p.guest_account_id = ${guestAccountId}
    `;

    if (existing[0]) {
      if (!existing[0].active) {
        await this.query`
          update players
          set active = true, name = ${guest.name}, gender = coalesce(players.gender, ${guest.gender ?? null}),
              initial_rating = ${guest.initialRating}, rating = ${guest.rating}, rated_games_played = ${guest.ratedGamesPlayed}
          where id = ${existing[0].id} and group_id = ${groupId}
        `;
      }
      return {
        ...mapPlayer(existing[0]),
        active: true,
        rating: guest.rating,
        ratedGamesPlayed: guest.ratedGamesPlayed,
      };
    }

    const playerId = `ply_${randomBytes(6).toString("hex")}`;
    await this.query`
      insert into players (
        id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, guest_account_id, pinned
      )
      values (
        ${playerId}, ${groupId}, ${guest.name}, ${guest.gender ?? null},
        ${guest.initialRating}, ${guest.rating}, ${guest.ratedGamesPlayed}, true, null, ${guest.id}, false
      )
    `;

    return {
      id: playerId,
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
  }

  async linkGuestToGuestAccount(
    groupId: string,
    playerId: string,
    targetGuestAccountId: string,
    options?: { startingRatingSource?: "source" | "target" },
  ): Promise<PlayerRecord | null> {
    return (await this.transaction(async (tx) => {
      const txRepo = tx as PostgresRepositories;

      const sourceRows = await txRepo.query<PlayerRow[]>`
        select id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, guest_account_id, initial_rating_edited
        from players
        where id = ${playerId} and group_id = ${groupId}
      `;
      if (!sourceRows[0] || sourceRows[0].account_id !== null) {
        return null;
      }
      const oldGuestAccountId = sourceRows[0].guest_account_id ?? null;

      // Lock both guest accounts in canonical order.
      const lockIds = [targetGuestAccountId, ...(oldGuestAccountId ? [oldGuestAccountId] : [])]
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .sort();
      for (const lockId of lockIds) {
        await txRepo.query`select id from guest_accounts where id = ${lockId} for update`;
      }

      const targetGuestRows = await txRepo.query<GuestAccountRow[]>`
        select id, name, gender, initial_rating, rating, rated_games_played, share_token, created_in_group_id, created_at
        from guest_accounts
        where id = ${targetGuestAccountId}
      `;
      if (!targetGuestRows[0]) return null;
      const targetGuest = mapGuestAccount(targetGuestRows[0]);

      const sourceGuestRows = oldGuestAccountId
        ? await txRepo.query<GuestAccountRow[]>`
            select id, name, gender, initial_rating, rating, rated_games_played, share_token, created_in_group_id, created_at
            from guest_accounts
            where id = ${oldGuestAccountId}
          `
        : [];
      const sourceInitialRating = sourceGuestRows[0]?.initial_rating ?? sourceRows[0].initial_rating;
      const chosenInitialRating =
        options?.startingRatingSource === "source" ? sourceInitialRating : targetGuest.initialRating;

      const editedRows = await txRepo.query<{ any_edited: boolean }[]>`
        select coalesce(bool_or(initial_rating_edited), false) as any_edited
        from players
        where id = ${playerId}
           or guest_account_id = ${targetGuestAccountId}
           ${oldGuestAccountId ? txRepo.query`or guest_account_id = ${oldGuestAccountId}` : txRepo.query``}
      `;
      const combinedInitialRatingEdited = Boolean(editedRows[0]?.any_edited);

      if (oldGuestAccountId === targetGuestAccountId) {
        return {
          ...mapPlayer(sourceRows[0]),
          guestShareToken: targetGuest.shareToken,
        };
      }

      const sourcePlayerRows = oldGuestAccountId
        ? await txRepo.query<PlayerRow[]>`
            select id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, guest_account_id, initial_rating_edited
            from players
            where guest_account_id = ${oldGuestAccountId}
            order by group_id, id
          `
        : sourceRows;

      // Guard against any roster entries for these profiles having played together.
      const collision = await txRepo.query<{ has_collision: boolean }[]>`
        select exists (
          select 1
          from match_players mp1
          join players p1 on p1.id = mp1.player_id
          join match_players mp2 on mp2.match_id = mp1.match_id
          join players p2 on p2.id = mp2.player_id
          where ${oldGuestAccountId
            ? txRepo.query`p1.guest_account_id = ${oldGuestAccountId}`
            : txRepo.query`p1.id = ${playerId}`}
            and p2.guest_account_id = ${targetGuestAccountId}
            and mp2.player_id <> mp1.player_id
        ) as has_collision
      `;
      if (collision[0]?.has_collision) {
        throw new Error("Cannot link: these players played in the same match.");
      }

      let resultPlayerId = playerId;
      for (const sourcePlayer of sourcePlayerRows) {
        const existingInGroup = await txRepo.query<PlayerRow[]>`
          select id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, guest_account_id
          from players
          where group_id = ${sourcePlayer.group_id} and guest_account_id = ${targetGuestAccountId}
          limit 1
        `;

        if (existingInGroup[0]) {
          const targetPlayerId = existingInGroup[0].id;
          if (sourcePlayer.id === playerId) resultPlayerId = targetPlayerId;

          const sAttendances = await txRepo.query<AttendanceRow[]>`
            select session_id, player_id, joined_round, left_round
            from session_attendance
            where player_id = ${sourcePlayer.id}
          `;
          for (const sa of sAttendances) {
            const targetAtt = await txRepo.query<AttendanceRow[]>`
              select session_id, player_id, joined_round, left_round
              from session_attendance
              where session_id = ${sa.session_id} and player_id = ${targetPlayerId}
            `;
            if (targetAtt[0]) {
              const minJoined = Math.min(targetAtt[0].joined_round, sa.joined_round);
              const mergedLeft =
                targetAtt[0].left_round === null || sa.left_round === null
                  ? null
                  : Math.max(targetAtt[0].left_round, sa.left_round);
              await txRepo.query`
                update session_attendance
                set joined_round = ${minJoined}, left_round = ${mergedLeft}
                where session_id = ${sa.session_id} and player_id = ${targetPlayerId}
              `;
              await txRepo.query`
                delete from session_attendance
                where session_id = ${sa.session_id} and player_id = ${sourcePlayer.id}
              `;
            } else {
              await txRepo.query`
                update session_attendance
                set player_id = ${targetPlayerId}
                where session_id = ${sa.session_id} and player_id = ${sourcePlayer.id}
              `;
            }
          }

          await txRepo.query`
            update match_players
            set player_id = ${targetPlayerId}
            where player_id = ${sourcePlayer.id}
          `;

          const sSits = await txRepo.query<SitRow[]>`
            select round_id, player_id
            from round_sits
            where player_id = ${sourcePlayer.id}
          `;
          for (const ss of sSits) {
            const targetSit = await txRepo.query<SitRow[]>`
              select round_id, player_id
              from round_sits
              where round_id = ${ss.round_id} and player_id = ${targetPlayerId}
            `;
            if (targetSit[0]) {
              await txRepo.query`
                delete from round_sits
                where round_id = ${ss.round_id} and player_id = ${sourcePlayer.id}
              `;
            } else {
              await txRepo.query`
                update round_sits
                set player_id = ${targetPlayerId}
                where round_id = ${ss.round_id} and player_id = ${sourcePlayer.id}
              `;
            }
          }

          await txRepo.query`
            delete from players
            where id = ${sourcePlayer.id} and account_id is null
          `;
          await txRepo.query`
            update players
            set active = true,
                gender = coalesce(players.gender, ${sourcePlayer.gender ?? null}, ${targetGuest.gender ?? null}),
                name = ${targetGuest.name}
            where id = ${targetPlayerId}
          `;
        } else {
          await txRepo.query`
            update players
            set guest_account_id = ${targetGuestAccountId},
                name = ${targetGuest.name},
                gender = coalesce(players.gender, ${targetGuest.gender ?? null}),
                initial_rating = ${chosenInitialRating},
                initial_rating_edited = ${combinedInitialRatingEdited}
            where id = ${sourcePlayer.id} and account_id is null
          `;
        }
      }

      await txRepo.query`
        update guest_accounts
        set initial_rating = ${chosenInitialRating}
        where id = ${targetGuestAccountId}
      `;
      await txRepo.query`
        update players
        set initial_rating = ${chosenInitialRating},
            initial_rating_edited = ${combinedInitialRatingEdited}
        where guest_account_id = ${targetGuestAccountId}
      `;

      if (oldGuestAccountId) {
        await txRepo.query`
          delete from guest_accounts
          where id = ${oldGuestAccountId}
            and not exists (select 1 from players where guest_account_id = ${oldGuestAccountId})
        `;
      }

      await replayRatings(groupId, txRepo);

      const finalRows = await txRepo.query<PlayerRow[]>`
        select p.id, p.group_id, coalesce(ga.name, p.name) as name, coalesce(p.gender, ga.gender) as gender,
               coalesce(ga.initial_rating, p.initial_rating) as initial_rating,
               coalesce(ga.rating, p.rating) as rating,
               coalesce(ga.rated_games_played, p.rated_games_played) as rated_games_played,
               p.active, p.account_id, p.guest_account_id, ga.share_token as guest_share_token,
               p.pinned, p.initial_rating_edited
        from players p
        left join guest_accounts ga on ga.id = p.guest_account_id
        where p.id = ${resultPlayerId} and p.group_id = ${groupId}
      `;
      return finalRows[0] ? mapPlayer(finalRows[0]) : null;
    })) ?? null;
  }

  async claimGuestAccount(
    guestAccountId: string,
    accountId: string,
  ): Promise<{ username: string; mergedGroupIds: readonly string[] } | null> {
    return (await this.transaction(async (tx) => {
      const txRepo = tx as PostgresRepositories;
      await txRepo.lockSynergyState();

      const accountRows = await txRepo.query<PlayerAccountRow[]>`
        select id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, initial_rating, rating, rated_games_played, email, email_verified, avatar_color, avatar_icon, ui_preferences, created_at
        from player_accounts
        where id = ${accountId}
        for update
      `;
      if (!accountRows[0]) return null;
      const account = mapPlayerAccount(accountRows[0]);

      const guestRows = await txRepo.query<GuestAccountRow[]>`
        select id, name, gender, initial_rating, rating, rated_games_played, share_token, created_in_group_id, created_at
        from guest_accounts
        where id = ${guestAccountId}
        for update
      `;
      if (!guestRows[0]) return null;

      const guestPlayers = await txRepo.query<PlayerRow[]>`
        select id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, guest_account_id
        from players
        where guest_account_id = ${guestAccountId} and account_id is null
      `;

      // Guard against claiming if the guest and this account ever played in the exact same match.
      const collision = await txRepo.query<{ has_collision: boolean }[]>`
        select exists (
          select 1
          from players gp
          join match_players mp1 on mp1.player_id = gp.id
          join match_players mp2 on mp2.match_id = mp1.match_id
          join players ap on ap.id = mp2.player_id
          where gp.guest_account_id = ${guestAccountId}
            and ap.account_id = ${accountId}
            and mp2.player_id <> mp1.player_id
        ) as has_collision
      `;
      if (collision[0]?.has_collision) {
        throw new Error("Cannot claim: this guest and your account played in the same match.");
      }

      const mergedGroupIds: string[] = [];
      for (const gp of guestPlayers) {
        mergedGroupIds.push(gp.group_id);
        const existingInGroup = await txRepo.query<PlayerRow[]>`
          select id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id
          from players
          where group_id = ${gp.group_id} and account_id = ${accountId}
        `;

        if (existingInGroup[0]) {
          const targetPlayerId = existingInGroup[0].id;

          const sAttendances = await txRepo.query<AttendanceRow[]>`
            select session_id, player_id, joined_round, left_round
            from session_attendance
            where player_id = ${gp.id}
          `;
          for (const sa of sAttendances) {
            const targetAtt = await txRepo.query<AttendanceRow[]>`
              select session_id, player_id, joined_round, left_round
              from session_attendance
              where session_id = ${sa.session_id} and player_id = ${targetPlayerId}
            `;
            if (targetAtt[0]) {
              const minJoined = Math.min(targetAtt[0].joined_round, sa.joined_round);
              const mergedLeft =
                targetAtt[0].left_round === null || sa.left_round === null
                  ? null
                  : Math.max(targetAtt[0].left_round, sa.left_round);
              await txRepo.query`
                update session_attendance
                set joined_round = ${minJoined}, left_round = ${mergedLeft}
                where session_id = ${sa.session_id} and player_id = ${targetPlayerId}
              `;
              await txRepo.query`
                delete from session_attendance
                where session_id = ${sa.session_id} and player_id = ${gp.id}
              `;
            } else {
              await txRepo.query`
                update session_attendance
                set player_id = ${targetPlayerId}
                where session_id = ${sa.session_id} and player_id = ${gp.id}
              `;
            }
          }

          const sMatches = await txRepo.query<MatchPlayerRow[]>`
            select match_id, player_id, team, rating_before, rating_after
            from match_players
            where player_id = ${gp.id}
          `;
          for (const sm of sMatches) {
            const targetMp = await txRepo.query<MatchPlayerRow[]>`
              select match_id, player_id
              from match_players
              where match_id = ${sm.match_id} and player_id = ${targetPlayerId}
            `;
            if (targetMp[0]) {
              await txRepo.query`
                delete from match_players
                where match_id = ${sm.match_id} and player_id = ${gp.id}
              `;
            } else {
              await txRepo.query`
                update match_players
                set player_id = ${targetPlayerId}
                where match_id = ${sm.match_id} and player_id = ${gp.id}
              `;
            }
          }

          const sSits = await txRepo.query<SitRow[]>`
            select round_id, player_id
            from round_sits
            where player_id = ${gp.id}
          `;
          for (const ss of sSits) {
            const targetSit = await txRepo.query<SitRow[]>`
              select round_id, player_id
              from round_sits
              where round_id = ${ss.round_id} and player_id = ${targetPlayerId}
            `;
            if (targetSit[0]) {
              await txRepo.query`
                delete from round_sits
                where round_id = ${ss.round_id} and player_id = ${gp.id}
              `;
            } else {
              await txRepo.query`
                update round_sits
                set player_id = ${targetPlayerId}
                where round_id = ${ss.round_id} and player_id = ${gp.id}
              `;
            }
          }

          await txRepo.query`
            delete from players
            where id = ${gp.id} and group_id = ${gp.group_id} and account_id is null
          `;
          await txRepo.query`
            update players
            set active = true,
                gender = coalesce(players.gender, ${gp.gender ?? null}, ${account.gender ?? null}),
                name = ${account.name}
            where id = ${targetPlayerId} and group_id = ${gp.group_id}
          `;
        } else {
          await txRepo.query`
            update players
            set account_id = ${accountId},
                guest_account_id = null,
                name = ${account.name},
                gender = coalesce(players.gender, ${account.gender ?? null}),
                initial_rating = ${account.initialRating},
                rating = coalesce(${account.rating ?? null}, initial_rating),
                rated_games_played = ${account.ratedGamesPlayed ?? 0},
                active = true
            where id = ${gp.id} and group_id = ${gp.group_id} and account_id is null
          `;
        }
      }

      await txRepo.query`
        delete from guest_accounts
        where id = ${guestAccountId}
      `;

      await replayRatingsAndSynergies(mergedGroupIds[0] ?? "", txRepo);

      return {
        username: account.username,
        mergedGroupIds,
      };
    })) ?? null;
  }

  async countGuestAccountRatedGroups(guestAccountId: string): Promise<number> {
    const rows = await this.query<{ group_count: string | number }[]>`
      select count(distinct p.group_id) as group_count
      from players p
      where p.guest_account_id = ${guestAccountId}
        and exists (
          select 1
          from match_players mp
          join matches m on m.id = mp.match_id
          where mp.player_id = p.id and m.status = 'completed'
        )
    `;
    return Number(rows[0]?.group_count ?? 0);
  }


  async joinPublicGroup(accountId: string, groupId: string): Promise<PlayerRecord | null> {
    await this.query`
      insert into players (id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id)
      select 'ply_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
             g.id, a.name, a.gender, a.initial_rating, a.rating, a.rated_games_played, true, a.id
      from groups g cross join player_accounts a
      where g.id = ${groupId} and (g.is_public = true or g.owner_account_id = ${accountId}) and a.id = ${accountId}
      on conflict (group_id, account_id) where account_id is not null do update set active = true, rating = excluded.rating, rated_games_played = excluded.rated_games_played
    `;

    const existing = await this.query<PlayerRow[]>`
      select p.id, p.group_id, coalesce(a.name, p.name) as name, coalesce(p.gender, a.gender) as gender, p.initial_rating,
             coalesce(a.rating, p.rating) as rating,
             coalesce(a.rated_games_played, p.rated_games_played) as rated_games_played,
             p.active, p.account_id, a.username,
             a.is_public as is_public,
             a.visibility_settings as visibility_settings
      from players p
      left join player_accounts a on a.id = p.account_id
      where p.account_id = ${accountId} and p.group_id = ${groupId}
    `;
    return existing[0] ? mapPlayer(existing[0]) : null;
  }

  async leavePublicGroup(accountId: string, groupId: string): Promise<boolean> {
    await this.query`
      delete from group_organizers
      where group_id = ${groupId} and account_id = ${accountId}
    `;
    const rows = await this.query<{ id: string }[]>`
      update players set active = false
      where group_id = ${groupId}
        and account_id = ${accountId}
        and active = true
        and not exists (
          select 1 from groups where id = ${groupId} and owner_account_id = ${accountId}
        )
      returning id
    `;
    return rows.length > 0;
  }

  async updateGroupVisibility(groupId: string, isPublic: boolean): Promise<void> {
    await this.query`update groups set is_public = ${isPublic} where id = ${groupId}`;
  }

  async updateGroupName(groupId: string, name: string): Promise<void> {
    await this.query`update groups set name = ${name} where id = ${groupId}`;
  }

  async updateGroupOrganizerPermissions(groupId: string, permissions: GroupOrganizerPermissions): Promise<void> {
    await this.query`update groups set organizer_permissions = ${JSON.stringify(permissions)}::jsonb where id = ${groupId}`;
  }

  async deleteGroup(groupId: string): Promise<void> {
    await this.query`delete from groups where id = ${groupId}`;
  }

  async listPlayerSessionHistory(accountId: string): Promise<readonly PlayerSessionHistoryRecord[]> {
    const rows = await this.query<{
      session_id: string;
      group_id: string;
      group_name: string;
      started_at: Date;
      wins: number;
      losses: number;
      rating: number;
      type?: string | null;
      session_name?: string | null;
    }[]>`
      with memberships as (
        select p.id, p.group_id, coalesce(a.initial_rating, p.initial_rating) as initial_rating
        from players p left join player_accounts a on a.id = p.account_id
        where p.account_id = ${accountId}
      ), results as (
        select mp.player_id, s.id as session_id,
          count(*) filter (where
            (mp.team = 1 and m.team1_score > m.team2_score) or
            (mp.team = 2 and m.team2_score > m.team1_score)
          )::int as wins,
          count(*) filter (where
            (mp.team = 1 and m.team1_score < m.team2_score) or
            (mp.team = 2 and m.team2_score < m.team1_score)
          )::int as losses,
          (array_agg(mp.rating_after order by m.completed_at desc, m.id desc)
            filter (where mp.rating_after is not null and m.rated = true))[1] as rating
        from memberships p
        join match_players mp on mp.player_id = p.id
        join matches m on m.id = mp.match_id and m.status = 'completed'
        join rounds r on r.id = m.round_id
        join sessions s on s.id = r.session_id
        group by mp.player_id, s.id
      ), player_sessions as (
        select sa.player_id, sa.session_id
        from session_attendance sa
        union
        select mp.player_id, r.session_id
        from match_players mp
        join matches m on m.id = mp.match_id
        join rounds r on r.id = m.round_id
      )
      select s.id as session_id, g.id as group_id, g.name as group_name,
        s.started_at, coalesce(res.wins, 0)::int as wins,
        coalesce(res.losses, 0)::int as losses,
        coalesce(res.rating, prior.rating, membership.initial_rating)::float8 as rating,
        s.type as type,
        s.name as session_name
      from memberships membership
      join groups g on g.id = membership.group_id
      join player_sessions ps on ps.player_id = membership.id
      join sessions s on s.id = ps.session_id
      left join results res on res.player_id = membership.id and res.session_id = s.id
      left join lateral (
        select mp.rating_after as rating
        from players history_player
        join match_players mp on mp.player_id = history_player.id
        join matches m on m.id = mp.match_id
        where history_player.account_id = ${accountId}
          and m.status = 'completed' and m.rated = true
          and mp.rating_after is not null and m.completed_at <= s.started_at
        order by m.completed_at desc, m.id desc
        limit 1
      ) prior on res.rating is null
      order by s.started_at desc, g.name
    `;
    return rows.map((row) => ({
      sessionId: row.session_id,
      groupId: row.group_id,
      groupName: row.group_name,
      startedAt: row.started_at,
      wins: row.wins,
      losses: row.losses,
      rating: row.rating,
      type: (row.type as SessionType) ?? "regular",
      sessionName: row.session_name ?? null,
    }));
  }

  async listPlayerRecapMatches(accountId: string, year: number): Promise<readonly PlayerRecapMatch[]> {
    const yearStart = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    const yearEnd = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0));
    const matchRows = await this.query<{
      match_id: string;
      session_id: string;
      group_id: string;
      group_name: string;
      completed_at: Date;
      rated: boolean;
      player_team: number;
      team1_score: number;
      team2_score: number;
      rating_before: number | null;
      rating_after: number | null;
    }[]>`
      select
        m.id as match_id,
        s.id as session_id,
        g.id as group_id,
        g.name as group_name,
        coalesce(m.completed_at, s.started_at) as completed_at,
        coalesce(m.rated, true) as rated,
        mp_self.team as player_team,
        m.team1_score,
        m.team2_score,
        mp_self.rating_before::float8 as rating_before,
        mp_self.rating_after::float8 as rating_after
      from players p
      join match_players mp_self on mp_self.player_id = p.id
      join matches m on m.id = mp_self.match_id and m.status = 'completed'
      join rounds r on r.id = m.round_id
      join sessions s on s.id = r.session_id
      join groups g on g.id = s.group_id
      where p.account_id = ${accountId}
        and m.team1_score is not null
        and m.team2_score is not null
        and coalesce(m.completed_at, s.started_at) >= ${yearStart}
        and coalesce(m.completed_at, s.started_at) < ${yearEnd}
      order by coalesce(m.completed_at, s.started_at) asc, m.id asc
    `;
    if (matchRows.length === 0) return [];

    const matchIds = matchRows.map((row) => row.match_id);
    const participantRows = await this.query<{
      match_id: string;
      player_id: string;
      account_id: string | null;
      name: string;
      username: string | null;
      avatar_color: string | null;
      avatar_icon: string | null;
      team: number;
      rating_before: number | null;
      rating_after: number | null;
    }[]>`
      select
        mp.match_id,
        mp.player_id,
        p.account_id,
        coalesce(pa.name, p.name) as name,
        pa.username,
        pa.avatar_color,
        pa.avatar_icon,
        mp.team,
        mp.rating_before::float8 as rating_before,
        mp.rating_after::float8 as rating_after
      from match_players mp
      join players p on p.id = mp.player_id
      left join player_accounts pa on pa.id = p.account_id
      where mp.match_id = any(${matchIds})
      order by mp.team asc, mp.player_id asc
    `;

    const participantsByMatch = new Map<string, PlayerRecapParticipant[]>();
    for (const row of participantRows) {
      const list = participantsByMatch.get(row.match_id) ?? [];
      list.push({
        playerId: row.player_id,
        accountId: row.account_id,
        name: row.name,
        username: row.username,
        avatarColor: row.avatar_color,
        avatarIcon: row.avatar_icon,
        team: row.team === 1 ? 1 : 2,
        ratingBefore: row.rating_before,
        ratingAfter: row.rating_after,
      });
      participantsByMatch.set(row.match_id, list);
    }

    return matchRows.map((row) => ({
      matchId: row.match_id,
      sessionId: row.session_id,
      groupId: row.group_id,
      groupName: row.group_name,
      completedAt: row.completed_at,
      rated: row.rated,
      playerTeam: row.player_team === 1 ? 1 : 2,
      team1Score: row.team1_score,
      team2Score: row.team2_score,
      ratingBefore: row.rating_before,
      ratingAfter: row.rating_after,
      participants: participantsByMatch.get(row.match_id) ?? [],
    }));
  }

  async listGroupRecapMatches(groupId: string, year: number): Promise<readonly GroupRecapMatch[]> {
    const yearStart = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    const yearEnd = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0));
    const matchRows = await this.query<{
      match_id: string;
      completed_at: Date;
      rated: boolean;
      team1_score: number;
      team2_score: number;
    }[]>`
      select
        m.id as match_id,
        coalesce(m.completed_at, s.started_at) as completed_at,
        coalesce(m.rated, true) as rated,
        m.team1_score,
        m.team2_score
      from matches m
      join rounds r on r.id = m.round_id
      join sessions s on s.id = r.session_id
      where s.group_id = ${groupId}
        and m.status = 'completed'
        and m.team1_score is not null
        and m.team2_score is not null
        and coalesce(m.completed_at, s.started_at) >= ${yearStart}
        and coalesce(m.completed_at, s.started_at) < ${yearEnd}
      order by coalesce(m.completed_at, s.started_at) asc, m.id asc
    `;
    if (matchRows.length === 0) return [];

    const matchIds = matchRows.map((row) => row.match_id);
    const participantRows = await this.query<{
      match_id: string;
      player_id: string;
      account_id: string | null;
      name: string;
      username: string | null;
      avatar_color: string | null;
      avatar_icon: string | null;
      team: number;
      rating_before: number | null;
      rating_after: number | null;
    }[]>`
      select
        mp.match_id,
        mp.player_id,
        p.account_id,
        coalesce(pa.name, p.name) as name,
        pa.username,
        pa.avatar_color,
        pa.avatar_icon,
        mp.team,
        mp.rating_before::float8 as rating_before,
        mp.rating_after::float8 as rating_after
      from match_players mp
      join players p on p.id = mp.player_id
      left join player_accounts pa on pa.id = p.account_id
      where mp.match_id = any(${matchIds})
      order by mp.team asc, mp.player_id asc
    `;

    const participantsByMatch = new Map<string, PlayerRecapParticipant[]>();
    for (const row of participantRows) {
      const list = participantsByMatch.get(row.match_id) ?? [];
      list.push({
        playerId: row.player_id,
        accountId: row.account_id,
        name: row.name,
        username: row.username,
        avatarColor: row.avatar_color,
        avatarIcon: row.avatar_icon,
        team: row.team === 1 ? 1 : 2,
        ratingBefore: row.rating_before,
        ratingAfter: row.rating_after,
      });
      participantsByMatch.set(row.match_id, list);
    }

    return matchRows.map((row) => ({
      matchId: row.match_id,
      groupId,
      completedAt: row.completed_at,
      rated: row.rated,
      team1Score: row.team1_score,
      team2Score: row.team2_score,
      participants: participantsByMatch.get(row.match_id) ?? [],
    }));
  }

  async insertGroup(group: GroupRecord): Promise<void> {
    const permissions = JSON.stringify(group.organizerPermissions ?? DEFAULT_GROUP_ORGANIZER_PERMISSIONS);
    await this.query`
      insert into groups (id, name, created_at, is_public, owner_account_id, organizer_permissions)
      values (${group.id}, ${group.name}, ${group.createdAt}, ${group.isPublic ?? false}, ${group.ownerAccountId ?? null}, ${permissions}::jsonb)
    `;
  }

  async listSessions(groupId: string): Promise<readonly SessionRecord[]> {
    const rows = await this.query<SessionRow[]>`
      select id, group_id, court_count, court_player_counts, stay_together_pairs, status, current_round_number,
             started_at, ended_at, version, type, name
      from sessions where group_id = ${groupId}
      order by started_at desc
    `;
    return rows.map(mapSession);
  }

  async createPlayer(player: PlayerRecord): Promise<void> {
    let guestAccountId = player.guestAccountId ?? null;
    if (!player.accountId && !guestAccountId) {
      guestAccountId = `guest_${player.id}`;
      const shareToken = player.guestShareToken ?? randomBytes(16).toString("hex");
      await this.query`
        insert into guest_accounts (
          id, name, gender, initial_rating, rating, rated_games_played, share_token, created_in_group_id
        )
        values (
          ${guestAccountId}, ${player.name}, ${player.gender ?? null},
          ${player.initialRating}, ${player.rating}, ${player.ratedGamesPlayed},
          ${shareToken}, ${player.groupId}
        )
        on conflict (id) do nothing
      `;
    }
    await this.query`
      insert into players (id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, guest_account_id, pinned)
      values (${player.id}, ${player.groupId}, ${player.name}, ${player.gender ?? null}, ${player.initialRating}, ${player.rating}, ${player.ratedGamesPlayed}, ${player.active}, ${player.accountId ?? null}, ${guestAccountId}, ${player.pinned ?? false})
    `;
  }

  async updatePlayer(player: Partial<PlayerRecord> & { id: string; groupId: string }): Promise<void> {
    const identityRows = await this.query<{ account_id: string | null; guest_account_id: string | null }[]>`
      select account_id, guest_account_id from players where id = ${player.id} and group_id = ${player.groupId}
    `;
    const accountId = identityRows[0]?.account_id ?? null;
    const guestAccountId = identityRows[0]?.guest_account_id ?? null;

    if (player.name !== undefined) {
      await this.query`
        update players set name = ${player.name}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
      if (guestAccountId) {
        await this.query`
          update guest_accounts set name = ${player.name}
          where id = ${guestAccountId}
        `;
        await this.query`
          update players set name = ${player.name}
          where guest_account_id = ${guestAccountId}
        `;
      }
    }
    if (player.gender !== undefined) {
      await this.query`
        update players set gender = ${player.gender ?? null}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
      if (guestAccountId) {
        await this.query`
          update guest_accounts set gender = ${player.gender ?? null}
          where id = ${guestAccountId}
        `;
        await this.query`
          update players set gender = ${player.gender ?? null}
          where guest_account_id = ${guestAccountId}
        `;
      }
    }
    if (player.active !== undefined) {
      await this.query`
        update players set active = ${player.active}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
    }
    if (player.pinned !== undefined) {
      await this.query`
        update players set pinned = ${player.pinned}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
    }
    if (player.initialRatingEdited !== undefined) {
      await this.query`
        update players set initial_rating_edited = ${player.initialRatingEdited}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
      if (guestAccountId) {
        await this.query`
          update players set initial_rating_edited = ${player.initialRatingEdited}
          where guest_account_id = ${guestAccountId}
        `;
      }
    }
    if (player.initialRating !== undefined) {
      await this.query`
        update players set initial_rating = ${player.initialRating}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
      if (accountId) {
        await this.query`
          update player_accounts set initial_rating = ${player.initialRating}
          where id = ${accountId}
        `;
        await this.query`
          update players set initial_rating = ${player.initialRating}
          where account_id = ${accountId}
        `;
      } else if (guestAccountId) {
        await this.query`
          update guest_accounts set initial_rating = ${player.initialRating}
          where id = ${guestAccountId}
        `;
        await this.query`
          update players set initial_rating = ${player.initialRating}
          where guest_account_id = ${guestAccountId}
        `;
      }
    }
  }

  async removePlayerFromGroup(playerId: string, groupId: string): Promise<boolean> {
    const playerRows = await this.query<{ account_id: string | null; guest_account_id: string | null; rated_games_played: number }[]>`
      select account_id, guest_account_id, rated_games_played from players where id = ${playerId} and group_id = ${groupId}
    `;
    if (!playerRows[0]) return false;
    const accountId = playerRows[0].account_id;
    const guestAccountId = playerRows[0].guest_account_id;

    if (accountId) {
      const isOwner = await this.query<{ is_owner: boolean }[]>`
        select exists (select 1 from groups where id = ${groupId} and owner_account_id = ${accountId}) as is_owner
      `;
      if (isOwner[0]?.is_owner) return false;

      await this.query`
        delete from group_organizers
        where group_id = ${groupId} and account_id = ${accountId}
      `;
    }

    if (!accountId) {
      const matchRows = await this.query<{ has_matches: boolean }[]>`
        select exists (select 1 from match_players where player_id = ${playerId}) as has_matches
      `;
      const hasMatches = Boolean(matchRows[0]?.has_matches);
      const gamesPlayed = playerRows[0].rated_games_played ?? 0;

      if (!hasMatches && gamesPlayed === 0) {
        await this.query`
          delete from round_sits where player_id = ${playerId}
        `;
        await this.query`
          delete from session_attendance where player_id = ${playerId}
        `;
        const deleted = await this.query<{ id: string }[]>`
          delete from players
          where id = ${playerId} and group_id = ${groupId}
          returning id
        `;
        if (deleted.length > 0 && guestAccountId) {
          await this.query`
            delete from guest_accounts
            where id = ${guestAccountId}
              and not exists (select 1 from players where guest_account_id = ${guestAccountId})
          `;
        }
        return deleted.length > 0;
      }
    }

    const updated = await this.query<{ id: string }[]>`
      update players set active = false
      where id = ${playerId} and group_id = ${groupId}
      returning id
    `;
    if (updated.length > 0) {
      await this.query`
        update session_attendance sa
        set left_round = coalesce(s.current_round_number + 1, 1)
        from sessions s
        where sa.session_id = s.id
          and s.group_id = ${groupId}
          and s.status = 'active'
          and sa.player_id = ${playerId}
          and sa.left_round is null
      `;
    }
    return updated.length > 0;
  }

  async deletePlayer(playerId: string, groupId: string): Promise<void> {
    await this.removePlayerFromGroup(playerId, groupId);
  }

  async mergeGuestPlayers(
    groupId: string,
    targetPlayerId: string,
    sourcePlayerIds: readonly string[],
    mergedName: string,
  ): Promise<PlayerRecord> {
    return (await this.transaction(async (tx) => {
      const txRepo = tx as PostgresRepositories;
      const targetRows = await txRepo.query<PlayerRow[]>`
        select id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id
        from players
        where id = ${targetPlayerId} and group_id = ${groupId}
      `;
      if (!targetRows[0] || targetRows[0].account_id !== null) {
        throw new Error("Target player is not a valid guest player in this group.");
      }

      for (const sId of sourcePlayerIds) {
        if (sId === targetPlayerId) continue;
        const sRows = await txRepo.query<PlayerRow[]>`
          select id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id
          from players
          where id = ${sId} and group_id = ${groupId}
        `;
        if (!sRows[0] || sRows[0].account_id !== null) {
          throw new Error("One or more players to merge are not valid guest players in this group.");
        }
      }

      for (const sId of sourcePlayerIds) {
        if (sId === targetPlayerId) continue;

        // session_attendance
        const sAttendances = await txRepo.query<AttendanceRow[]>`
          select session_id, player_id, joined_round, left_round
          from session_attendance
          where player_id = ${sId}
        `;
        for (const sa of sAttendances) {
          const targetAtt = await txRepo.query<AttendanceRow[]>`
            select session_id, player_id, joined_round, left_round
            from session_attendance
            where session_id = ${sa.session_id} and player_id = ${targetPlayerId}
          `;
          if (targetAtt[0]) {
            const minJoined = Math.min(targetAtt[0].joined_round, sa.joined_round);
            const mergedLeft =
              targetAtt[0].left_round === null || sa.left_round === null
                ? null
                : Math.max(targetAtt[0].left_round, sa.left_round);
            await txRepo.query`
              update session_attendance
              set joined_round = ${minJoined}, left_round = ${mergedLeft}
              where session_id = ${sa.session_id} and player_id = ${targetPlayerId}
            `;
            await txRepo.query`
              delete from session_attendance
              where session_id = ${sa.session_id} and player_id = ${sId}
            `;
          } else {
            await txRepo.query`
              update session_attendance
              set player_id = ${targetPlayerId}
              where session_id = ${sa.session_id} and player_id = ${sId}
            `;
          }
        }

        // match_players
        const sMatches = await txRepo.query<MatchPlayerRow[]>`
          select match_id, player_id, team, rating_before, rating_after
          from match_players
          where player_id = ${sId}
        `;
        for (const sm of sMatches) {
          const targetMp = await txRepo.query<MatchPlayerRow[]>`
            select match_id, player_id
            from match_players
            where match_id = ${sm.match_id} and player_id = ${targetPlayerId}
          `;
          if (targetMp[0]) {
            await txRepo.query`
              delete from match_players
              where match_id = ${sm.match_id} and player_id = ${sId}
            `;
          } else {
            await txRepo.query`
              update match_players
              set player_id = ${targetPlayerId}
              where match_id = ${sm.match_id} and player_id = ${sId}
            `;
          }
        }

        // round_sits
        const sSits = await txRepo.query<SitRow[]>`
          select round_id, player_id
          from round_sits
          where player_id = ${sId}
        `;
        for (const ss of sSits) {
          const targetSit = await txRepo.query<SitRow[]>`
            select round_id, player_id
            from round_sits
            where round_id = ${ss.round_id} and player_id = ${targetPlayerId}
          `;
          if (targetSit[0]) {
            await txRepo.query`
              delete from round_sits
              where round_id = ${ss.round_id} and player_id = ${sId}
            `;
          } else {
            await txRepo.query`
              update round_sits
              set player_id = ${targetPlayerId}
              where round_id = ${ss.round_id} and player_id = ${sId}
            `;
          }
        }

        // delete source guest player row
        await txRepo.query`
          delete from players
          where id = ${sId} and group_id = ${groupId} and account_id is null
        `;
      }

      // Update target player name
      await txRepo.query`
        update players
        set name = ${mergedName.trim()}
        where id = ${targetPlayerId} and group_id = ${groupId}
      `;

      await replayRatings(groupId, txRepo);

      const finalRows = await txRepo.query<PlayerRow[]>`
        select id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id
        from players
        where id = ${targetPlayerId} and group_id = ${groupId}
      `;
      if (!finalRows[0]) throw new Error("Failed to retrieve merged player.");
      return mapPlayer(finalRows[0]);
    })) as PlayerRecord;
  }


  async lockPartnerRequests(sessionId: string): Promise<void> {
    if (!this.inTransaction) throw new Error("Partner requests require a transaction.");
    await this.query`select pg_advisory_xact_lock(hashtextextended('pickleball:partner-requests:' || ${sessionId}, 0))`;
  }
  async listPartnerRequests(sessionId: string): Promise<readonly PartnerRequestRecord[]> {
    const rows = await this.query<PartnerRequestRow[]>`select id, session_id, requester_player_id, partner_player_id, status, created_at, resolved_at, version
      from session_partner_requests where session_id = ${sessionId}
      order by (status = 'pending') desc, created_at desc, id desc`;
    return rows.map(mapPartnerRequest);
  }
  async getPartnerRequest(requestId: string): Promise<PartnerRequestRecord | null> {
    const rows = await this.query<PartnerRequestRow[]>`select id, session_id, requester_player_id, partner_player_id, status, created_at, resolved_at, version
      from session_partner_requests where id = ${requestId}`;
    return rows[0] ? mapPartnerRequest(rows[0]) : null;
  }
  async insertPartnerRequest(request: PartnerRequestRecord): Promise<void> {
    await this.query`insert into session_partner_requests (id, session_id, requester_player_id, partner_player_id, status, created_at, resolved_at, version)
      values (${request.id}, ${request.sessionId}, ${request.requesterPlayerId}, ${request.partnerPlayerId}, ${request.status}, ${request.createdAt}, ${request.resolvedAt}, ${request.version})`;
  }
  async updatePartnerRequest(request: PartnerRequestRecord, expectedVersion: number): Promise<PartnerRequestRecord> {
    const version = expectedVersion + 1;
    const rows = await this.query`update session_partner_requests set status = ${request.status}, resolved_at = ${request.resolvedAt}, version = ${version}
      where id = ${request.id} and session_id = ${request.sessionId} and version = ${expectedVersion} returning id`;
    if (!rows.length) throw new RepositoryConflictError("The request changed. Refresh and try again.");
    return { ...request, version };
  }

  async getSession(sessionId: string): Promise<SessionRecord | null> {
    const rows = await this.query<SessionRow[]>`
      select id, group_id, court_count, court_player_counts, stay_together_pairs, status, current_round_number,
             started_at, ended_at, version, type, name
      from sessions where id = ${sessionId}
    `;
    return rows[0] ? mapSession(rows[0]) : null;
  }

  async updateSessionName(sessionId: string, name: string): Promise<void> {
    await this.query`
      update sessions
      set name = ${name}
      where id = ${sessionId}
    `;
  }

  async deleteSession(sessionId: string, groupId: string): Promise<void> {
    await this.query`
      delete from sessions
      where id = ${sessionId} and group_id = ${groupId}
    `;
  }

  async listPlayers(groupId?: string, options?: { includeInactive?: boolean }): Promise<readonly PlayerRecord[]> {
    const rows = options?.includeInactive
      ? await this.query<PlayerRow[]>`
          select p.id, p.group_id, coalesce(a.name, ga.name, p.name) as name,
                 coalesce(p.gender, a.gender, ga.gender) as gender,
                 coalesce(ga.initial_rating, p.initial_rating) as initial_rating,
                 coalesce(a.rating, ga.rating, p.rating) as rating,
                 coalesce(a.rated_games_played, ga.rated_games_played, p.rated_games_played) as rated_games_played,
                 p.active, p.account_id, p.guest_account_id, ga.share_token as guest_share_token,
                 p.pinned, p.initial_rating_edited,
                 a.username as username,
                 a.is_public as is_public,
                 a.visibility_settings as visibility_settings,
                 a.avatar_color as avatar_color,
                 a.avatar_icon as avatar_icon
          from players p
          left join player_accounts a on a.id = p.account_id
          left join guest_accounts ga on ga.id = p.guest_account_id
          where ${groupId ? this.query`p.group_id = ${groupId}` : this.query`1=1`}
          order by p.created_at, p.id
        `
      : await this.query<PlayerRow[]>`
          select p.id, p.group_id, coalesce(a.name, ga.name, p.name) as name,
                 coalesce(p.gender, a.gender, ga.gender) as gender,
                 coalesce(ga.initial_rating, p.initial_rating) as initial_rating,
                 coalesce(a.rating, ga.rating, p.rating) as rating,
                 coalesce(a.rated_games_played, ga.rated_games_played, p.rated_games_played) as rated_games_played,
                 p.active, p.account_id, p.guest_account_id, ga.share_token as guest_share_token,
                 p.pinned, p.initial_rating_edited,
                 a.username as username,
                 a.is_public as is_public,
                 a.visibility_settings as visibility_settings,
                 a.avatar_color as avatar_color,
                 a.avatar_icon as avatar_icon
          from players p
          left join player_accounts a on a.id = p.account_id
          left join guest_accounts ga on ga.id = p.guest_account_id
          where ${groupId ? this.query`p.group_id = ${groupId}` : this.query`1=1`}
            and p.active = true
          order by p.created_at, p.id
        `;
    return rows.map(mapPlayer);
  }

  async listAttendance(sessionId: string): Promise<readonly AttendanceRecord[]> {
    const rows = await this.query<AttendanceRow[]>`
      select session_id, player_id, joined_round, left_round, joined_at, left_at
      from session_attendance where session_id = ${sessionId} order by player_id
    `;
    return rows.map(mapAttendance);
  }

  async listLiveStampRounds(sessionId: string): Promise<readonly LiveStampRound[]> {
    type StampRow = { round_id: string; round_status: RoundRecord["status"]; match_id: string | null;
      court_number: number | null; match_status: MatchRecord["status"] | null;
      team1_score: number | null; team2_score: number | null };
    // One flat join over only the columns the fingerprint reads (#234); the poll
    // runs every few seconds per viewer, so skip match players, sits and JSON.
    const rows = await this.query<StampRow[]>`
      select r.id as round_id, r.status as round_status, m.id as match_id, m.court_number,
             m.status as match_status, m.team1_score, m.team2_score
      from rounds r left join matches m on m.round_id = r.id
      where r.session_id = ${sessionId}
      order by r.round_number, m.court_number, m.id
    `;
    const rounds: { round: LiveStampRound["round"]; matches: LiveStampRound["matches"][number][] }[] = [];
    for (const row of rows) {
      let current = rounds.at(-1);
      if (current?.round.id !== row.round_id) {
        current = { round: { id: row.round_id, status: row.round_status }, matches: [] };
        rounds.push(current);
      }
      if (row.match_id !== null) {
        current.matches.push({ id: row.match_id, courtNumber: row.court_number!, status: row.match_status!,
          team1Score: row.team1_score, team2Score: row.team2_score });
      }
    }
    return rounds;
  }

  async listOpenPlaySyncRounds(sessionId: string): Promise<readonly OpenPlaySyncRound[]> {
    type SyncRow = Pick<RoundRow, "status" | "created_at" | "started_at" | "completed_at" | "version"> & {
      round_id: string; match_id: string | null; court_number: number | null;
      match_status: MatchRecord["status"] | null; team1_score: number | null; team2_score: number | null;
      match_completed_at: Date | null; player_id: string | null; team: 1 | 2 | null };
    // One flat join over only what the Open Play sync stamp and inactivity check read
    // (#234). Unchanged polls are most of the traffic, so skip ratings, sits and JSON.
    const rows = await this.query<SyncRow[]>`
      select r.id as round_id, r.status, r.created_at, r.started_at, r.completed_at, r.version,
             m.id as match_id, m.court_number, m.status as match_status, m.team1_score, m.team2_score,
             m.completed_at as match_completed_at, mp.player_id, mp.team
      from rounds r
      left join matches m on m.round_id = r.id
      left join match_players mp on mp.match_id = m.id
      where r.session_id = ${sessionId}
      order by r.round_number, m.court_number, m.id, mp.player_id
    `;
    type Building = { round: OpenPlaySyncRound["round"]; matches: OpenPlaySyncRound["matches"][number][];
      matchPlayers: OpenPlaySyncRound["matchPlayers"][number][] };
    const rounds: Building[] = [];
    for (const row of rows) {
      let current = rounds.at(-1);
      if (current?.round.id !== row.round_id) {
        current = { round: { id: row.round_id, status: row.status, createdAt: row.created_at,
          startedAt: row.started_at, completedAt: row.completed_at, version: row.version }, matches: [], matchPlayers: [] };
        rounds.push(current);
      }
      if (row.match_id === null) continue;
      if (current.matches.at(-1)?.id !== row.match_id) {
        current.matches.push({ id: row.match_id, courtNumber: row.court_number!, status: row.match_status!,
          team1Score: row.team1_score, team2Score: row.team2_score, completedAt: row.match_completed_at });
      }
      if (row.player_id !== null) current.matchPlayers.push({ matchId: row.match_id, team: row.team!, playerId: row.player_id });
    }
    return rounds;
  }

  async listStartedRounds(sessionId: string): Promise<readonly StartedRoundRecord[]> {
    type JsonMatch = Omit<MatchRow, "completed_at"> & { completed_at: string | null };
    type JsonMember = Omit<MatchPlayerRow, "rating_before" | "rating_after"> & {
      rating_before: number | string | null; rating_after: number | string | null;
    };
    type HistoryRow = RoundRow & { match_rows: JsonMatch[]; member_rows: JsonMember[]; sit_rows: SitRow[] };
    // One command keeps the whole history on the caller's connection/snapshot.
    // Explicit projections and aggregate ordering retain the public row contract.
    const rows = await this.query<HistoryRow[]>`
      select r.id, r.session_id, r.round_number, r.status, r.seed, r.score_breakdown,
             r.created_at, r.started_at, r.completed_at, r.version,
        coalesce((
          select jsonb_agg(to_jsonb(child) order by child.court_number)
          from (
            select m.id, m.round_id, m.court_number, m.status, m.team1_score,
                   m.team2_score, m.completed_at, m.version, m.rated
            from matches m where m.round_id = r.id
          ) child
        ), '[]'::jsonb) as match_rows,
        coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'match_id', mp.match_id,
              'player_id', mp.player_id,
              'team', mp.team,
              'rating_before', mp.rating_before,
              'rating_after', mp.rating_after
            )
            order by mp.match_id, mp.team, mp.player_id
          )
          from match_players mp join matches m on m.id = mp.match_id
          where m.round_id = r.id
        ), '[]'::jsonb) as member_rows,
        coalesce((
          select jsonb_agg(to_jsonb(child) order by child.player_id)
          from (
            select rs.round_id, rs.player_id from round_sits rs where rs.round_id = r.id
          ) child
        ), '[]'::jsonb) as sit_rows
      from rounds r where r.session_id = ${sessionId} order by r.round_number
    `;
    return rows.map(row => ({
      round: mapRound(row),
      matches: row.match_rows.map(match => mapMatch({ ...match,
        completed_at: match.completed_at === null ? null : new Date(match.completed_at),
      })),
      // PostgreSQL JSON represents non-finite float8 values as strings.
      matchPlayers: row.member_rows.map(member => mapMatchPlayer({ ...member,
        rating_before: member.rating_before === null ? null : Number(member.rating_before),
        rating_after: member.rating_after === null ? null : Number(member.rating_after),
      })),
      sits: row.sit_rows.map(mapSit),
    }));
  }

  async getRound(roundId: string): Promise<RoundRecord | null> {
    const rows = await this.query<RoundRow[]>`
      select id, session_id, round_number, status, seed, score_breakdown,
             created_at, started_at, completed_at, version
      from rounds where id = ${roundId}
    `;
    return rows[0] ? mapRound(rows[0]) : null;
  }

  async getRoundCompletionContext(roundId: string): Promise<RoundCompletionContext | null> {
    type CompletionRow = RoundRow & {
      pending_id: string | null; court_number: number; pending_status: MatchRow["status"];
      team1_score: number | null; team2_score: number | null; pending_completed_at: Date | null;
      pending_version: number; rated: boolean; player_count: number;
    };
    // Keep the round even when it has no pending matches. Use this.query so a
    // completion transaction reads its own writes on its pinned connection.
    const rows = await this.query<CompletionRow[]>`
      select r.id, r.session_id, r.round_number, r.status, r.seed, r.score_breakdown,
             r.created_at, r.started_at, r.completed_at, r.version,
             m.id as pending_id, m.court_number, m.status as pending_status,
             m.team1_score, m.team2_score, m.completed_at as pending_completed_at,
             m.version as pending_version, m.rated,
             (select count(*)::int from match_players mp where mp.match_id = m.id) as player_count
      from rounds r
      left join matches m on m.round_id = r.id and m.status = 'pending'
      where r.id = ${roundId}
      order by m.court_number
    `;
    if (!rows[0]) return null;
    return { round: mapRound(rows[0]), pendingMatches: rows.flatMap(row => row.pending_id === null ? [] : [{
      match: mapMatch({ id: row.pending_id, round_id: row.id, court_number: row.court_number,
        status: row.pending_status, team1_score: row.team1_score, team2_score: row.team2_score,
        completed_at: row.pending_completed_at, version: row.pending_version, rated: row.rated }),
      playerCount: row.player_count,
    }]) };
  }

  async getMatch(matchId: string): Promise<MatchRecord | null> {
    const rows = await this.query<MatchRow[]>`
      select id, round_id, court_number, status, team1_score, team2_score,
             completed_at, version, rated
      from matches where id = ${matchId}
    `;
    return rows[0] ? mapMatch(rows[0]) : null;
  }

  async getMatchResultContexts(matchIds: readonly string[]): Promise<readonly MatchResultContext[]> {
    if (matchIds.length === 0) return [];
    const rows = await this.query<(MatchRow & {
      group_id: string; session_id: string;
      round_status: MatchResultContext["roundStatus"];
      session_status: MatchResultContext["sessionStatus"];
    })[]>`
      select m.id, m.round_id, m.court_number, m.status, m.team1_score, m.team2_score,
             m.completed_at, m.version, m.rated, s.group_id, s.id as session_id,
             r.status as round_status, s.status as session_status
      from matches m
      join rounds r on r.id = m.round_id
      join sessions s on s.id = r.session_id
      where m.id = any(${[...matchIds]}::text[])
    `;
    return rows.map(row => ({ match: mapMatch(row), groupId: row.group_id,
      sessionId: row.session_id, roundStatus: row.round_status, sessionStatus: row.session_status }));
  }

  async insertSession(session: SessionRecord, attendance: readonly AttendanceRecord[]) {
    await this.query`
      insert into sessions (
        id, group_id, court_count, court_player_counts, stay_together_pairs, status, current_round_number,
        started_at, ended_at, version, type, name
      ) values (
        ${session.id}, ${session.groupId}, ${session.courtCount}, ${session.courtPlayerCounts ?? []}, ${this.query.json((session.stayTogetherPairs ?? []).map(pair => [...pair]))}, ${session.status},
        ${session.currentRoundNumber}, ${session.startedAt}, ${session.endedAt}, ${session.version},
        ${session.type ?? "regular"}, ${session.name ?? null}
      )
    `;
    if (attendance.length > 0) {
      const rows = attendance.map((a) => ({
        session_id: a.sessionId,
        player_id: a.playerId,
        joined_round: a.joinedRound,
        left_round: a.leftRound,
        joined_at: a.joinedAt ?? null,
        left_at: a.leftAt ?? null,
      }));
      await this.query`
        insert into session_attendance ${this.query(rows, "session_id", "player_id", "joined_round", "left_round", "joined_at", "left_at")}
        on conflict (session_id, player_id) do update set
          joined_round = excluded.joined_round,
          left_round = excluded.left_round,
          joined_at = coalesce(excluded.joined_at, session_attendance.joined_at),
          left_at = excluded.left_at
      `;
    }
  }

  async updateSession(session: SessionRecord, expectedVersion: number): Promise<SessionRecord> {
    const version = expectedVersion + 1;
    const rows = await this.query<{ id: string }[]>`
      update sessions set
        court_count = ${session.courtCount}, court_player_counts = ${session.courtPlayerCounts ?? []}, stay_together_pairs = ${this.query.json((session.stayTogetherPairs ?? []).map(pair => [...pair]))}, status = ${session.status},
        current_round_number = ${session.currentRoundNumber}, started_at = ${session.startedAt}, ended_at = ${session.endedAt},
        version = ${version}, name = ${session.name ?? null}
      where id = ${session.id} and version = ${expectedVersion}
      returning id
    `;
    if (rows.length === 0) throw new RepositoryConflictError();
    return { ...session, version };
  }

  async saveAttendance(attendance: AttendanceRecord) {
    const joinedAt = attendance.joinedAt ?? null;
    const leftAt = attendance.leftRound === null ? null : (attendance.leftAt ?? null);
    await this.query`
      insert into session_attendance (session_id, player_id, joined_round, left_round, joined_at, left_at)
      values (
        ${attendance.sessionId}, ${attendance.playerId},
        ${attendance.joinedRound}, ${attendance.leftRound},
        ${joinedAt}, ${leftAt}
      )
      on conflict (session_id, player_id) do update set
        joined_round = excluded.joined_round,
        left_round = excluded.left_round,
        joined_at = coalesce(excluded.joined_at, session_attendance.joined_at),
        left_at = excluded.left_at
    `;
  }

  async addRoundSit(roundId: string, playerId: string) {
    await this.query`
      insert into round_sits (round_id, player_id)
      values (${roundId}, ${playerId})
      on conflict (round_id, player_id) do nothing
    `;
  }

  async removeRoundSit(roundId: string, playerId: string) {
    await this.query`
      delete from round_sits
      where round_id = ${roundId} and player_id = ${playerId}
    `;
  }

  async insertStartedRound(record: StartedRoundRecord) {
    const existing = await this.query<{ id: string }[]>`
      select id from rounds where id = ${record.round.id}
    `;
    if (existing.length > 0) return;

    const { round, matches, matchPlayers, sits } = record;
    // RETURNING dependencies preserve parent-before-child writes in a single
    // command; the caller's transaction and session version check stay intact.
    await this.query`
      with inserted_round as (
        insert into rounds (
          id, session_id, round_number, status, seed, score_breakdown,
          created_at, started_at, completed_at, version
        ) values (
          ${round.id}, ${round.sessionId}, ${round.roundNumber}, ${round.status},
          ${round.seed}, ${this.query.json(round.scoreBreakdown as unknown as postgres.JSONValue)},
          ${round.createdAt}, ${round.startedAt}, ${round.completedAt}, ${round.version}
        ) returning id
      ), inserted_matches as (
        insert into matches (
          id, round_id, court_number, status, team1_score, team2_score, completed_at, version, rated
        )
        select v.* from unnest(
          ${matches.map(match => match.id)}::text[],
          ${matches.map(match => match.roundId)}::text[],
          ${matches.map(match => match.courtNumber)}::int[],
          ${matches.map(match => match.status)}::text[],
          ${matches.map(match => match.team1Score)}::int[],
          ${matches.map(match => match.team2Score)}::int[],
          ${matches.map(match => match.completedAt?.toISOString() ?? null)}::timestamptz[],
          ${matches.map(match => match.version)}::int[],
          ${this.query.array(matches.map(match => match.rated ?? true), 16)}::boolean[]
        ) as v(id, round_id, court_number, status, team1_score, team2_score, completed_at, version, rated)
        where exists (select 1 from inserted_round)
        returning id
      ), inserted_members as (
        insert into match_players (match_id, player_id, team, rating_before, rating_after)
        select v.* from unnest(
          ${matchPlayers.map(member => member.matchId)}::text[],
          ${matchPlayers.map(member => member.playerId)}::text[],
          ${matchPlayers.map(member => member.team)}::smallint[],
          ${matchPlayers.map(member => member.ratingBefore)}::float8[],
          ${matchPlayers.map(member => member.ratingAfter)}::float8[]
        ) as v(match_id, player_id, team, rating_before, rating_after)
        where exists (select 1 from inserted_round)
          and (select count(*) from inserted_matches) >= 0
        returning match_id
      )
      insert into round_sits (round_id, player_id)
      select v.* from unnest(
        ${sits.map(sit => sit.roundId)}::text[],
        ${sits.map(sit => sit.playerId)}::text[]
      ) as v(round_id, player_id)
      where exists (select 1 from inserted_round)
        and (select count(*) from inserted_members) >= 0
    `;
  }

  async insertMatch(match: MatchRecord, matchPlayers: readonly MatchPlayerRecord[]): Promise<void> {
    await this.query`
      insert into matches (
        id, round_id, court_number, status, team1_score, team2_score, completed_at, version, rated
      ) values (
        ${match.id}, ${match.roundId}, ${match.courtNumber}, ${match.status},
        ${match.team1Score}, ${match.team2Score}, ${match.completedAt}, ${match.version}, ${match.rated ?? true}
      )
    `;
    if (matchPlayers.length > 0) {
      const mpRows = matchPlayers.map((mp) => ({
        match_id: mp.matchId,
        player_id: mp.playerId,
        team: mp.team,
        rating_before: mp.ratingBefore,
        rating_after: mp.ratingAfter,
      }));
      await this.query`
        insert into match_players ${this.query(
          mpRows,
          "match_id",
          "player_id",
          "team",
          "rating_before",
          "rating_after",
        )}
      `;
    }
  }

  async updateMatch(match: MatchRecord, expectedVersion: number): Promise<MatchRecord> {
    const version = expectedVersion + 1;
    const rows = await this.query<{ id: string }[]>`
      update matches set
        status = ${match.status}, team1_score = ${match.team1Score},
        team2_score = ${match.team2Score}, completed_at = ${match.completedAt},
        rated = ${match.rated ?? true},
        version = ${version}
      where id = ${match.id} and version = ${expectedVersion}
      returning id
    `;
    if (rows.length === 0) throw new RepositoryConflictError();
    return { ...match, version };
  }

  async updateMatches(updates: readonly VersionedUpdate<MatchRecord>[]): Promise<readonly MatchRecord[]> {
    if (updates.length === 0) return [];
    if (new Set(updates.map(update => update.record.id)).size !== updates.length) throw new RepositoryConflictError();
    // A partial version conflict must roll back the rows that did match too.
    // Transactional callers must let the conflict escape their callback.
    if (!this.inTransaction) {
      return this.transaction(repository => repository.updateMatches(updates));
    }
    const matches = updates.map(update => ({ ...update.record, version: update.expectedVersion + 1 }));
    const rows = await this.query<{ id: string }[]>`
      update matches as m
      set status = v.status, team1_score = v.team1_score, team2_score = v.team2_score,
          completed_at = v.completed_at, version = v.version, rated = v.rated
      from unnest(
        ${matches.map(match => match.id)}::text[],
        ${matches.map(match => match.status)}::text[],
        ${matches.map(match => match.team1Score)}::int[],
        ${matches.map(match => match.team2Score)}::int[],
        ${matches.map(match => match.completedAt?.toISOString() ?? null)}::timestamptz[],
        ${matches.map(match => match.version)}::int[],
        ${this.query.array(matches.map(match => match.rated ?? true), 16)}::boolean[],
        ${updates.map(update => update.expectedVersion)}::int[]
      ) as v(id, status, team1_score, team2_score, completed_at, version, rated, expected_version)
      where m.id = v.id and m.version = v.expected_version
      returning m.id
    `;
    if (rows.length !== matches.length) throw new RepositoryConflictError();
    return matches;
  }

  async updateMatchPlayers(matchId: string, matchPlayers: readonly MatchPlayerRecord[]): Promise<void> {
    await this.query`delete from match_players where match_id = ${matchId}`;
    if (matchPlayers.length > 0) {
      const mpRows = matchPlayers.map((mp) => ({
        match_id: mp.matchId,
        player_id: mp.playerId,
        team: mp.team,
        rating_before: mp.ratingBefore,
        rating_after: mp.ratingAfter,
      }));
      await this.query`
        insert into match_players ${this.query(
          mpRows,
          "match_id",
          "player_id",
          "team",
          "rating_before",
          "rating_after",
        )}
      `;
    }
  }

  async deleteMatch(matchId: string) {
    await this.query`delete from match_players where match_id = ${matchId}`;
    await this.query`delete from matches where id = ${matchId}`;
  }

  async updateRound(round: RoundRecord, expectedVersion: number): Promise<RoundRecord> {
    const version = expectedVersion + 1;
    const rows = await this.query<{ id: string }[]>`
      update rounds set
        status = ${round.status}, created_at = ${round.createdAt}, started_at = ${round.startedAt}, completed_at = ${round.completedAt}, version = ${version}
      where id = ${round.id} and version = ${expectedVersion}
      returning id
    `;
    if (rows.length === 0) throw new RepositoryConflictError();
    return { ...round, version };
  }

  async deleteRound(roundId: string) {
    await this.query`delete from rounds where id = ${roundId}`;
  }

  async listReplayMatches(groupId?: string): Promise<readonly ReplayMatch[]> {
    type ReplayRow = Pick<MatchRow, "id" | "status" | "team1_score" | "team2_score" | "completed_at"> & {
      group_id: string; team1: string[]; team2: string[]; synergy_eligible: boolean;
    };
    // Return one row per doubles match instead of repeating its metadata for
    // every participant. Explicit aggregate ordering preserves replay inputs.
    const rows = await this.query<ReplayRow[]>`
      select m.id, m.status, m.team1_score, m.team2_score, m.completed_at,
             s.group_id, (r.status = 'completed' or s.type = 'open_play') as synergy_eligible,
             array_agg(mp.player_id order by mp.player_id) filter (where mp.team = 1) as team1,
             array_agg(mp.player_id order by mp.player_id) filter (where mp.team = 2) as team2
      from matches m
      join rounds r on r.id = m.round_id
      join sessions s on s.id = r.session_id
      join match_players mp on mp.match_id = m.id
      where ${groupId ? this.query`s.group_id = ${groupId}` : this.query`1=1`}
        and m.status in ('completed', 'cancelled')
        and m.rated = true
        and m.completed_at is not null
      group by m.id, s.group_id, r.status, s.type
      having count(*) filter (where mp.team = 1) = 2
         and count(*) filter (where mp.team = 2) = 2
      order by m.completed_at, m.id
    `;
    return rows.flatMap((row): ReplayMatch[] => {
      if (!row.completed_at) return [];
      return [{
        id: row.id, groupId: row.group_id, synergyEligible: row.synergy_eligible,
        status: row.status === "cancelled" ? "cancelled" : "completed",
        completedAt: row.completed_at,
        team1: [row.team1[0], row.team1[1]], team2: [row.team2[0], row.team2[1]],
        team1Score: row.team1_score ?? 0, team2Score: row.team2_score ?? 0,
      }];
    });
  }

  async replaceRatingState(
    groupId: string,
    players: readonly (Pick<PlayerRecord, "id" | "rating" | "ratedGamesPlayed"> & {
      accountId?: string | null;
      guestAccountId?: string | null;
    })[],
    snapshots: ReadonlyMap<string, readonly RatingSnapshot[]>,
  ) {
    let ratingWrites = this.query``;
    if (players.length > 0) {
      // Preserve the existing last-input-wins rule for account aliases. Roster
      // propagation must also run when the account itself is already current.
      const accountMap = new Map<string, { rating: number; ratedGamesPlayed: number }>();
      const guestAccountMap = new Map<string, { rating: number; ratedGamesPlayed: number }>();
      for (const player of players) {
        if (player.accountId) accountMap.set(player.accountId, player);
        if (player.guestAccountId) guestAccountMap.set(player.guestAccountId, player);
      }
      const accountIds = [...accountMap.keys()];
      const guestAccountIds = [...guestAccountMap.keys()];
      ratingWrites = this.query`
        desired_players as (
          select * from unnest(
            ${players.map(player => player.id)}::text[],
            ${players.map(player => player.rating)}::float8[],
            ${players.map(player => player.ratedGamesPlayed)}::int[]
          ) as v(id, rating, games)
        ), desired_accounts as (
          select * from unnest(
            ${accountIds}::text[],
            ${accountIds.map(id => accountMap.get(id)!.rating)}::float8[],
            ${accountIds.map(id => accountMap.get(id)!.ratedGamesPlayed)}::int[]
          ) as v(account_id, rating, games)
        ), desired_guest_accounts as (
          select * from unnest(
            ${guestAccountIds}::text[],
            ${guestAccountIds.map(id => guestAccountMap.get(id)!.rating)}::float8[],
            ${guestAccountIds.map(id => guestAccountMap.get(id)!.ratedGamesPlayed)}::int[]
          ) as v(guest_account_id, rating, games)
        ), updated_accounts as (
          update player_accounts as a
          set rating = v.rating, rated_games_played = v.games
          from desired_accounts v
          where a.id = v.account_id
            and (a.rating, a.rated_games_played) is distinct from (v.rating, v.games)
          returning a.id
        ), updated_guest_accounts as (
          update guest_accounts as ga
          set rating = v.rating, rated_games_played = v.games
          from desired_guest_accounts v
          where ga.id = v.guest_account_id
            and (ga.rating, ga.rated_games_played) is distinct from (v.rating, v.games)
          returning ga.id
        ), desired_rosters as (
          select p.id,
                 coalesce(a.rating, ga.rating, d.rating) as rating,
                 coalesce(a.games, ga.games, d.games) as games
          from players p
          left join desired_players d on d.id = p.id
          left join desired_accounts a on a.account_id = p.account_id
          left join desired_guest_accounts ga on ga.guest_account_id = p.guest_account_id
          where d.id is not null or a.account_id is not null or ga.guest_account_id is not null
        ), updated_rosters as (
          update players as p
          set rating = v.rating, rated_games_played = v.games
          from desired_rosters v
          where p.id = v.id
            and (p.rating, p.rated_games_played) is distinct from (v.rating, v.games)
          returning p.id
        ),
      `;
    }

    const snapshotMatchIds: string[] = [];
    const snapshotPlayerIds: string[] = [];
    const snapshotRatingBefores: (number | null)[] = [];
    const snapshotRatingAfters: (number | null)[] = [];
    for (const [matchId, entries] of snapshots) {
      for (const entry of entries) {
        snapshotMatchIds.push(matchId);
        snapshotPlayerIds.push(entry.playerId);
        snapshotRatingBefores.push(entry.ratingBefore);
        snapshotRatingAfters.push(entry.ratingAfter);
      }
    }

    // One command reconciles ratings and snapshots from the same replay values.
    // They modify separate tables and do not read each other's writes. An empty
    // player list still requires only snapshot-table write permissions.
    // Scoped rows absent from replay become null; supplied snapshots apply globally.
    await this.query`
      with ${ratingWrites} desired_snapshots as (
        select * from unnest(
          ${snapshotMatchIds}::text[],
          ${snapshotPlayerIds}::text[],
          ${snapshotRatingBefores}::float8[],
          ${snapshotRatingAfters}::float8[]
        ) as v(match_id, player_id, rating_before, rating_after)
      ), targets as (
        select mp.match_id, mp.player_id
        from match_players mp
        join matches m on m.id = mp.match_id
        join rounds r on r.id = m.round_id
        join sessions s on s.id = r.session_id
        where ${groupId ? this.query`s.group_id = ${groupId}` : this.query`1=1`}
        union
        select match_id, player_id from desired_snapshots
      )
      update match_players as mp
      set rating_before = v.rating_before, rating_after = v.rating_after
      from targets t
      left join desired_snapshots v on v.match_id = t.match_id and v.player_id = t.player_id
      where mp.match_id = t.match_id and mp.player_id = t.player_id
        and (mp.rating_before, mp.rating_after) is distinct from (v.rating_before, v.rating_after)
    `;
  }

  async getTournament(tournamentId: string): Promise<TournamentRecord | null> {
    const rows = await this.query<TournamentRow[]>`
      select id, group_id, name, status, divisions, brackets, created_at, updated_at, format, team_data
      from tournaments
      where id = ${tournamentId}
    `;
    return rows[0] ? mapTournament(rows[0]) : null;
  }

  async listTournaments(groupId: string): Promise<readonly TournamentRecord[]> {
    const rows = await this.query<TournamentRow[]>`
      select id, group_id, name, status, divisions, brackets, created_at, updated_at, format, team_data
      from tournaments
      where group_id = ${groupId}
      order by created_at desc
    `;
    return rows.map(mapTournament);
  }

  async createTournament(tournament: TournamentRecord): Promise<void> {
    await this.query`
      insert into tournaments (
        id, group_id, name, status, divisions, brackets, created_at, updated_at, format, team_data
      ) values (
        ${tournament.id},
        ${tournament.groupId},
        ${tournament.name},
        ${tournament.status},
        ${JSON.stringify(tournament.divisions)},
        ${JSON.stringify(tournament.brackets)},
        ${tournament.createdAt},
        ${tournament.updatedAt},
        ${tournament.format ?? "bracket"},
        ${tournament.teamData ? JSON.stringify(tournament.teamData) : null}
      )
    `;
  }

  async updateTournament(tournament: TournamentRecord): Promise<void> {
    await this.query`
      update tournaments set
        name = ${tournament.name},
        status = ${tournament.status},
        divisions = ${JSON.stringify(tournament.divisions)},
        brackets = ${JSON.stringify(tournament.brackets)},
        format = ${tournament.format ?? "bracket"},
        team_data = ${tournament.teamData ? JSON.stringify(tournament.teamData) : null},
        updated_at = ${tournament.updatedAt}
      where id = ${tournament.id}
    `;
  }

  async deleteTournament(tournamentId: string, groupId: string): Promise<void> {
    await this.query`
      delete from tournaments
      where id = ${tournamentId} and group_id = ${groupId}
    `;
  }

  async listChallengeTemplates(groupId?: string): Promise<readonly ChallengeTemplateRecord[]> {
    const rows = groupId
      ? await this.query<ChallengeTemplateRow[]>`
          select * from challenge_templates
          where is_active = true and (scope = 'system' or group_id = ${groupId})
          order by title asc
        `
      : await this.query<ChallengeTemplateRow[]>`
          select * from challenge_templates
          where is_active = true and scope = 'system'
          order by title asc
        `;
    return rows.map(mapChallengeTemplate);
  }

  async getChallengeTemplate(id: string): Promise<ChallengeTemplateRecord | null> {
    const rows = await this.query<ChallengeTemplateRow[]>`
      select * from challenge_templates
      where id = ${id}
    `;
    return rows[0] ? mapChallengeTemplate(rows[0]) : null;
  }

  async getWeeklyTrainingPlan(
    groupId: string,
    year: number,
    weekNumber: number,
  ): Promise<{ plan: GroupTrainingPlanRecord; items: readonly GroupTrainingPlanItemRecord[] } | null> {
    const planRows = await this.query<GroupTrainingPlanRow[]>`
      select * from group_training_plans
      where group_id = ${groupId} and year = ${year} and week_number = ${weekNumber}
    `;
    if (!planRows[0]) return null;
    const plan = mapGroupTrainingPlan(planRows[0]);

    const itemRows = await this.query<GroupTrainingPlanItemRow[]>`
      select
        i.id, i.plan_id, i.challenge_id, i.custom_goal_description, i.target_benchmark, i.sort_order,
        c.scope as challenge_scope, c.group_id as challenge_group_id, c.title as challenge_title,
        c.slug as challenge_slug, c.description as challenge_description, c.instructions as challenge_instructions,
        c.skill_category as challenge_skill_category, c.skill_levels as challenge_skill_levels, c.participant_format as challenge_participant_format,
        c.tracking_format as challenge_tracking_format, c.score_unit as challenge_score_unit,
        c.higher_is_better as challenge_higher_is_better, c.default_target_goal as challenge_default_target_goal,
        c.recommended_duration_minutes as challenge_recommended_duration_minutes,
        c.is_active as challenge_is_active, c.created_at as challenge_created_at, c.updated_at as challenge_updated_at
      from group_training_plan_items i
      left join challenge_templates c on c.id = i.challenge_id
      where i.plan_id = ${plan.id}
      order by i.sort_order asc
    `;

    return {
      plan,
      items: itemRows.map(mapGroupTrainingPlanItem),
    };
  }

  async listActiveGroupTrainingPlans(
    groupIds: readonly string[],
  ): Promise<readonly { plan: GroupTrainingPlanRecord; groupName: string; challengeCount: number; completedCount: number }[]> {
    if (groupIds.length === 0) return [];
    const rows = await this.query<{
      id: string;
      group_id: string;
      group_name: string;
      year: number;
      week_number: number;
      title: string;
      focus_notes: string | null;
      status: "draft" | "published" | "archived";
      published_at: Date | null;
      created_by_account_id: string | null;
      created_at: Date;
      updated_at: Date;
      challenge_count: string | number;
    }[]>`
      select
        p.*,
        g.name as group_name,
        count(i.id) as challenge_count
      from group_training_plans p
      join groups g on g.id = p.group_id
      left join group_training_plan_items i on i.plan_id = p.id
      where p.group_id in ${this.query(groupIds as string[])}
        and p.status = 'published'
      group by p.id, g.name
      order by p.created_at desc
    `;

    return rows.map((r) => ({
      plan: mapGroupTrainingPlan(r),
      groupName: r.group_name,
      challengeCount: Number(r.challenge_count),
      completedCount: 0,
    }));
  }

  async createWeeklyTrainingPlan(
    plan: GroupTrainingPlanRecord,
    items: readonly GroupTrainingPlanItemRecord[],
  ): Promise<void> {
    await this.transaction(async (repo) => {
      const pRepo = repo as PostgresRepositories;
      await pRepo.query`
        insert into group_training_plans (
          id, group_id, year, week_number, title, focus_notes, status, published_at, created_by_account_id, created_at, updated_at
        ) values (
          ${plan.id}, ${plan.groupId}, ${plan.year}, ${plan.weekNumber}, ${plan.title},
          ${plan.focusNotes ?? null}, ${plan.status}, ${plan.publishedAt ?? null},
          ${plan.createdByAccountId ?? null}, ${plan.createdAt}, ${plan.updatedAt}
        )
        on conflict (group_id, year, week_number) do update set
          title = excluded.title,
          focus_notes = excluded.focus_notes,
          status = excluded.status,
          published_at = excluded.published_at,
          updated_at = excluded.updated_at
      `;

      await pRepo.query`
        delete from group_training_plan_items where plan_id = ${plan.id}
      `;

      for (const item of items) {
        await pRepo.query`
          insert into group_training_plan_items (
            id, plan_id, challenge_id, custom_goal_description, target_benchmark, sort_order
          ) values (
            ${item.id}, ${item.planId}, ${item.challengeId}, ${item.customGoalDescription ?? null},
            ${item.targetBenchmark ?? null}, ${item.sortOrder}
          )
        `;
      }
    });
  }

  async recordTrainingResult(
    result: TrainingResultRecord,
    participants: readonly TrainingResultParticipantRecord[],
  ): Promise<void> {
    await this.transaction(async (repo) => {
      const pRepo = repo as PostgresRepositories;
      await pRepo.query`
        insert into training_results (
          id, account_id, group_id, plan_item_id, challenge_id, logged_by_player_id,
          score_primary, score_secondary, metric_value, completed, notes, recorded_at, version
        ) values (
          ${result.id}, ${result.accountId ?? null}, ${result.groupId ?? null},
          ${result.planItemId ?? null}, ${result.challengeId}, ${result.loggedByPlayerId ?? null},
          ${result.scorePrimary}, ${result.scoreSecondary ?? null}, ${result.metricValue},
          ${result.completed}, ${result.notes ?? null}, ${result.recordedAt}, ${result.version}
        )
      `;

      for (const part of participants) {
        await pRepo.query`
          insert into training_result_participants (
            id, result_id, player_id, account_id, role, status, score_primary, score_secondary, metric_value
          ) values (
            ${part.id}, ${result.id}, ${part.playerId ?? null}, ${part.accountId ?? null}, ${part.role},
            ${part.status ?? "accepted"}, ${part.scorePrimary ?? null}, ${part.scoreSecondary ?? null}, ${part.metricValue ?? null}
          )
          on conflict do nothing
        `;
      }
    });
  }

  async listTrainingResultsForChallenge(
    challengeId: string,
    options?: { accountId?: string; playerId?: string; groupId?: string; limit?: number },
  ): Promise<readonly TrainingResultRecord[]> {
    const limit = options?.limit ?? 50;
    let rows: TrainingResultRow[];

    if (options?.accountId && options?.groupId) {
      rows = await this.query<TrainingResultRow[]>`
        select distinct r.* from training_results r
        left join training_result_participants p on p.result_id = r.id
        where r.challenge_id = ${challengeId}
          and r.group_id = ${options.groupId}
          and (r.account_id = ${options.accountId} or (p.account_id = ${options.accountId} and p.status = 'accepted'))
        order by r.recorded_at desc
        limit ${limit}
      `;
    } else if (options?.accountId) {
      rows = await this.query<TrainingResultRow[]>`
        select distinct r.* from training_results r
        left join training_result_participants p on p.result_id = r.id
        where r.challenge_id = ${challengeId}
          and (r.account_id = ${options.accountId} or (p.account_id = ${options.accountId} and p.status = 'accepted'))
        order by r.recorded_at desc
        limit ${limit}
      `;
    } else if (options?.playerId) {
      rows = await this.query<TrainingResultRow[]>`
        select distinct r.* from training_results r
        left join training_result_participants p on p.result_id = r.id
        where r.challenge_id = ${challengeId}
          and (r.logged_by_player_id = ${options.playerId} or (p.player_id = ${options.playerId} and p.status = 'accepted'))
        order by r.recorded_at desc
        limit ${limit}
      `;
    } else if (options?.groupId) {
      rows = await this.query<TrainingResultRow[]>`
        select r.* from training_results r
        where r.challenge_id = ${challengeId} and r.group_id = ${options.groupId}
        order by r.recorded_at desc
        limit ${limit}
      `;
    } else {
      rows = await this.query<TrainingResultRow[]>`
        select r.* from training_results r
        where r.challenge_id = ${challengeId}
        order by r.recorded_at desc
        limit ${limit}
      `;
    }

    if (rows.length === 0) return [];

    const partsByResult = await this.loadTrainingResultParticipants(rows.map((r) => r.id));

    return rows.map((r) => {
      const base = mapTrainingResult(r);
      const parts = partsByResult.get(r.id) ?? [];
      if (options?.accountId && base.accountId !== options.accountId) {
        const myPart = parts.find((p) => p.accountId === options.accountId && p.status === "accepted");
        if (myPart && myPart.metricValue != null) {
          return {
            ...base,
            scorePrimary: myPart.scorePrimary ?? base.scorePrimary,
            scoreSecondary: myPart.scoreSecondary ?? base.scoreSecondary,
            metricValue: myPart.metricValue,
            participants: parts,
          };
        }
      }
      return {
        ...base,
        participants: parts,
      };
    });
  }

  private async loadTrainingResultParticipants(
    resultIds: readonly string[],
  ): Promise<Map<string, TrainingResultParticipantRecord[]>> {
    const partsByResult = new Map<string, TrainingResultParticipantRecord[]>();
    if (resultIds.length === 0) return partsByResult;

    const participantRows = await this.query<{
      id: string;
      result_id: string;
      player_id: string | null;
      account_id: string | null;
      role: "primary" | "partner" | "opponent" | "feeder" | "group_member";
      status: "pending" | "accepted" | "rejected" | null;
      score_primary: number | null;
      score_secondary: number | null;
      metric_value: number | null;
      player_name: string | null;
      account_name: string | null;
      username: string | null;
    }[]>`
      select
        p.*,
        pl.name as player_name,
        acc.name as account_name,
        acc.username as username
      from training_result_participants p
      left join players pl on pl.id = p.player_id
      left join player_accounts acc on acc.id = p.account_id
      where p.result_id in ${this.query([...resultIds])}
    `;

    for (const pr of participantRows) {
      const list = partsByResult.get(pr.result_id) ?? [];
      list.push({
        id: pr.id,
        resultId: pr.result_id,
        playerId: pr.player_id,
        accountId: pr.account_id,
        role: pr.role,
        status: pr.status ?? "accepted",
        scorePrimary: pr.score_primary != null ? Number(pr.score_primary) : null,
        scoreSecondary: pr.score_secondary != null ? Number(pr.score_secondary) : null,
        metricValue: pr.metric_value != null ? Number(pr.metric_value) : null,
        playerName: pr.player_name ?? pr.account_name ?? undefined,
        playerUsername: pr.username ?? undefined,
      });
      partsByResult.set(pr.result_id, list);
    }

    return partsByResult;
  }

  async listTrainingResultsForPlan(planId: string): Promise<readonly TrainingResultRecord[]> {
    const rows = await this.query<TrainingResultRow[]>`
      select r.* from training_results r
      join group_training_plan_items i on i.id = r.plan_item_id
      where i.plan_id = ${planId}
      order by r.recorded_at desc
    `;
    return rows.map(mapTrainingResult);
  }

  async getPlayerPersonalBests(
    accountId?: string,
    playerId?: string,
  ): Promise<ReadonlyMap<string, number>> {
    if (!accountId && !playerId) return new Map();

    const rows = accountId
      ? await this.query<{ challenge_id: string; higher_is_better: boolean; best_metric: number }[]>`
          select
            r.challenge_id,
            c.higher_is_better,
            case when c.higher_is_better
              then max(case when r.account_id = ${accountId} then r.metric_value else coalesce(p.metric_value, r.metric_value) end)
              else min(case when r.account_id = ${accountId} then r.metric_value else coalesce(p.metric_value, r.metric_value) end)
            end as best_metric
          from training_results r
          join challenge_templates c on c.id = r.challenge_id
          left join training_result_participants p on p.result_id = r.id and p.account_id = ${accountId} and p.status = 'accepted'
          where r.account_id = ${accountId} or p.id is not null
          group by r.challenge_id, c.higher_is_better
        `
      : await this.query<{ challenge_id: string; higher_is_better: boolean; best_metric: number }[]>`
          select
            r.challenge_id,
            c.higher_is_better,
            case when c.higher_is_better
              then max(case when r.logged_by_player_id = ${playerId!} then r.metric_value else coalesce(p.metric_value, r.metric_value) end)
              else min(case when r.logged_by_player_id = ${playerId!} then r.metric_value else coalesce(p.metric_value, r.metric_value) end)
            end as best_metric
          from training_results r
          join challenge_templates c on c.id = r.challenge_id
          left join training_result_participants p on p.result_id = r.id and p.player_id = ${playerId!} and p.status = 'accepted'
          where r.logged_by_player_id = ${playerId!} or p.id is not null
          group by r.challenge_id, c.higher_is_better
        `;

    const map = new Map<string, number>();
    for (const r of rows) {
      map.set(r.challenge_id, Number(r.best_metric));
    }
    return map;
  }

  async listAccountTrainingResultsSince(accountId: string, since: Date): Promise<readonly TrainingResultRecord[]> {
    const rows = await this.query<TrainingResultRow[]>`
      select distinct r.* from training_results r
      left join training_result_participants p on p.result_id = r.id and p.account_id = ${accountId} and p.status = 'accepted'
      where (r.account_id = ${accountId} or p.id is not null)
        and r.recorded_at >= ${since}
      order by r.recorded_at desc
    `;
    return rows.map(mapTrainingResult);
  }

  async getPlayerLatestTrainingResults(
    accountId?: string,
    playerId?: string,
  ): Promise<ReadonlyMap<string, TrainingResultRecord>> {
    if (!accountId && !playerId) return new Map();

    const rows = accountId
      ? await this.query<TrainingResultRow[]>`
          select distinct on (r.challenge_id) r.* from training_results r
          left join training_result_participants p on p.result_id = r.id and p.account_id = ${accountId} and p.status = 'accepted'
          where r.account_id = ${accountId} or p.id is not null
          order by r.challenge_id, r.recorded_at desc, r.id desc
        `
      : await this.query<TrainingResultRow[]>`
          select distinct on (r.challenge_id) r.* from training_results r
          left join training_result_participants p on p.result_id = r.id and p.player_id = ${playerId!} and p.status = 'accepted'
          where r.logged_by_player_id = ${playerId!} or p.id is not null
          order by r.challenge_id, r.recorded_at desc, r.id desc
        `;

    return new Map(rows.map((row) => {
      const result = mapTrainingResult(row);
      return [result.challengeId, result] as const;
    }));
  }

  async getPlayerTrainingProgress(
    accountId?: string,
    playerId?: string,
  ): Promise<TrainingProgressSummary> {
    if (!accountId && !playerId) {
      return {
        totalCompleted: 0,
        personalBestsCount: 0,
        totalImprovementPoints: 0,
        currentStreakDays: 0,
        currentStreakWeeks: 0,
        totalDaysPracticed: 0,
      };
    }

    const rows = accountId
      ? await this.query<{ count: string; distinct_dates: (string | Date)[]; recorded_dates: Date[] }[]>`
          select
            count(distinct r.id) as count,
            array_agg(distinct (r.recorded_at at time zone 'UTC')::date) as distinct_dates,
            array_agg(r.recorded_at) as recorded_dates
          from training_results r
          left join training_result_participants p on p.result_id = r.id and p.account_id = ${accountId} and p.status = 'accepted'
          where r.account_id = ${accountId} or p.id is not null
        `
      : await this.query<{ count: string; distinct_dates: (string | Date)[]; recorded_dates: Date[] }[]>`
          select
            count(distinct r.id) as count,
            array_agg(distinct (r.recorded_at at time zone 'UTC')::date) as distinct_dates,
            array_agg(r.recorded_at) as recorded_dates
          from training_results r
          left join training_result_participants p on p.result_id = r.id and p.player_id = ${playerId!} and p.status = 'accepted'
          where r.logged_by_player_id = ${playerId!} or p.id is not null
        `;

    const totalCompleted = Number(rows[0]?.count ?? 0);
    const pbs = await this.getPlayerPersonalBests(accountId, playerId);
    const personalBestsCount = pbs.size;
    const totalImprovementPoints = totalCompleted * 10 + personalBestsCount * 25;

    const totalDaysPracticed = (rows[0]?.distinct_dates ?? []).filter(Boolean).length;
    const recordedDates = (rows[0]?.recorded_dates ?? [])
      .filter(Boolean)
      .map((d) => new Date(d));
    const currentStreakWeeks = calculateWeeklyStreak(recordedDates);

    return {
      totalCompleted,
      personalBestsCount,
      totalImprovementPoints,
      currentStreakDays: totalDaysPracticed,
      currentStreakWeeks,
      totalDaysPracticed,
    };
  }

  async deleteTrainingResult(resultId: string, actorId: string): Promise<boolean> {
    const rows = await this.query<{ id: string; account_id: string | null; logged_by_player_id: string | null; group_id: string | null }[]>`
      select id, account_id, logged_by_player_id, group_id from training_results where id = ${resultId}
    `;
    if (!rows[0]) return false;

    const res = rows[0];
    const isOwner = res.account_id === actorId || res.logged_by_player_id === actorId;
    let isOrg = false;
    if (res.group_id) {
      isOrg = await this.isGroupOrganizer(res.group_id, actorId);
    }

    if (isOwner || isOrg) {
      await this.query`delete from training_results where id = ${resultId}`;
      return true;
    }

    const deletedParticipant = await this.query<{ id: string }[]>`
      delete from training_result_participants
      where result_id = ${resultId}
        and (account_id = ${actorId} or player_id = ${actorId})
      returning id
    `;
    return deletedParticipant.length > 0;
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
    const rows = await this.query<TrainingResultRow[]>`
      select * from training_results where id = ${resultId}
    `;
    if (!rows[0]) return null;

    const res = rows[0];
    const isOwner = res.account_id === actorId || res.logged_by_player_id === actorId;

    if (!isOwner) {
      const updatedPart = await this.query<{ id: string }[]>`
        update training_result_participants
        set
          score_primary = ${updates.scorePrimary},
          score_secondary = ${updates.scoreSecondary ?? null},
          metric_value = ${updates.metricValue}
        where result_id = ${resultId}
          and (account_id = ${actorId} or player_id = ${actorId})
          and status = 'accepted'
        returning id
      `;

      if (updatedPart.length > 0) {
        const partsByResult = await this.loadTrainingResultParticipants([resultId]);
        return {
          ...mapTrainingResult(res),
          scorePrimary: updates.scorePrimary,
          scoreSecondary: updates.scoreSecondary ?? null,
          metricValue: updates.metricValue,
          participants: partsByResult.get(resultId) ?? [],
        };
      }

      const isOrg = res.group_id ? await this.isGroupOrganizer(res.group_id, actorId) : false;
      if (!isOrg) {
        return null;
      }
    }

    const updatedRows = await this.query<TrainingResultRow[]>`
      update training_results
      set
        score_primary = ${updates.scorePrimary},
        score_secondary = ${updates.scoreSecondary ?? null},
        metric_value = ${updates.metricValue},
        notes = ${updates.notes ?? null},
        recorded_at = ${updates.recordedAt},
        version = version + 1
      where id = ${resultId}
      returning *
    `;
    if (!updatedRows[0]) return null;
    const partsByResult = await this.loadTrainingResultParticipants([resultId]);
    return {
      ...mapTrainingResult(updatedRows[0]),
      participants: partsByResult.get(resultId) ?? [],
    };
  }

  async listPendingPartnerTrainingRequests(accountId: string): Promise<readonly PartnerTrainingRequest[]> {
    const rows = await this.query<{
      participant_id: string;
      result_id: string;
      challenge_id: string;
      challenge_title: string;
      tracking_format: ChallengeTrackingFormat;
      score_unit: string;
      recorded_by_name: string | null;
      recorded_by_username: string | null;
      recorder_score_primary: number;
      recorder_score_secondary: number | null;
      recorder_metric_value: number;
      partner_score_primary: number | null;
      partner_score_secondary: number | null;
      partner_metric_value: number | null;
      notes: string | null;
      recorded_at: Date;
    }[]>`
      select
        p.id as participant_id,
        r.id as result_id,
        r.challenge_id,
        c.title as challenge_title,
        c.tracking_format,
        c.score_unit,
        acc.name as recorded_by_name,
        acc.username as recorded_by_username,
        r.score_primary as recorder_score_primary,
        r.score_secondary as recorder_score_secondary,
        r.metric_value as recorder_metric_value,
        p.score_primary as partner_score_primary,
        p.score_secondary as partner_score_secondary,
        p.metric_value as partner_metric_value,
        r.notes,
        r.recorded_at
      from training_result_participants p
      join training_results r on r.id = p.result_id
      join challenge_templates c on c.id = r.challenge_id
      left join player_accounts acc on acc.id = r.account_id
      where p.account_id = ${accountId}
        and p.role = 'partner'
        and p.status = 'pending'
      order by r.recorded_at desc
    `;

    return rows.map((row) => ({
      participantId: row.participant_id,
      resultId: row.result_id,
      challengeId: row.challenge_id,
      challengeTitle: row.challenge_title,
      trackingFormat: row.tracking_format,
      scoreUnit: row.score_unit,
      recordedByName: row.recorded_by_name ?? "A training partner",
      recordedByUsername: row.recorded_by_username,
      recorderScorePrimary: Number(row.recorder_score_primary),
      recorderScoreSecondary: row.recorder_score_secondary != null ? Number(row.recorder_score_secondary) : null,
      recorderMetricValue: Number(row.recorder_metric_value),
      partnerScorePrimary: Number(row.partner_score_primary ?? row.recorder_score_primary),
      partnerScoreSecondary:
        row.partner_score_secondary != null
          ? Number(row.partner_score_secondary)
          : row.recorder_score_secondary != null
          ? Number(row.recorder_score_secondary)
          : null,
      partnerMetricValue: Number(row.partner_metric_value ?? row.recorder_metric_value),
      notes: row.notes,
      recordedAt: new Date(row.recorded_at),
    }));
  }

  async respondToPartnerTrainingRequest(
    participantId: string,
    accountId: string,
    decision: "accepted" | "rejected",
  ): Promise<boolean> {
    const rows = await this.query<{ id: string }[]>`
      update training_result_participants
      set status = ${decision}
      where id = ${participantId}
        and account_id = ${accountId}
        and role = 'partner'
      returning id
    `;
    return rows.length > 0;
  }

  async getPersonalWeeklyTrainingPlan(
    accountId: string,
    year: number,
    weekNumber: number,
  ): Promise<{ plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[] } | null> {
    const planRows = await this.query<PersonalTrainingPlanRow[]>`
      select * from personal_training_plans
      where account_id = ${accountId} and year = ${year} and week_number = ${weekNumber}
    `;
    if (!planRows[0]) return null;
    const plan = mapPersonalTrainingPlan(planRows[0]);

    const itemRows = await this.query<PersonalTrainingPlanItemRow[]>`
      select
        i.id, i.plan_id, i.challenge_id, i.custom_goal_description, i.target_benchmark, i.sort_order,
        c.scope as challenge_scope, c.group_id as challenge_group_id, c.title as challenge_title,
        c.slug as challenge_slug, c.description as challenge_description, c.instructions as challenge_instructions,
        c.skill_category as challenge_skill_category, c.skill_levels as challenge_skill_levels, c.participant_format as challenge_participant_format,
        c.tracking_format as challenge_tracking_format, c.score_unit as challenge_score_unit,
        c.higher_is_better as challenge_higher_is_better, c.default_target_goal as challenge_default_target_goal,
        c.recommended_duration_minutes as challenge_recommended_duration_minutes,
        c.is_active as challenge_is_active, c.created_at as challenge_created_at, c.updated_at as challenge_updated_at
      from personal_training_plan_items i
      left join challenge_templates c on c.id = i.challenge_id
      where i.plan_id = ${plan.id}
      order by i.sort_order asc
    `;

    return {
      plan,
      items: itemRows.map(mapPersonalTrainingPlanItem),
    };
  }

  async savePersonalWeeklyTrainingPlan(
    plan: PersonalTrainingPlanRecord,
    items: readonly PersonalTrainingPlanItemRecord[],
  ): Promise<void> {
    await this.transaction(async (repo) => {
      const pRepo = repo as PostgresRepositories;
      await pRepo.query`
        insert into personal_training_plans (
          id, account_id, year, week_number, title, focus_notes, status, created_at, updated_at
        ) values (
          ${plan.id}, ${plan.accountId}, ${plan.year}, ${plan.weekNumber}, ${plan.title},
          ${plan.focusNotes ?? null}, ${plan.status}, ${plan.createdAt}, ${plan.updatedAt}
        )
        on conflict (account_id, year, week_number) do update set
          title = excluded.title,
          focus_notes = excluded.focus_notes,
          status = excluded.status,
          updated_at = excluded.updated_at
      `;

      await pRepo.query`
        delete from personal_training_plan_items where plan_id = ${plan.id}
      `;

      for (const item of items) {
        await pRepo.query`
          insert into personal_training_plan_items (
            id, plan_id, challenge_id, custom_goal_description, target_benchmark, sort_order
          ) values (
            ${item.id}, ${item.planId}, ${item.challengeId}, ${item.customGoalDescription ?? null},
            ${item.targetBenchmark ?? null}, ${item.sortOrder}
          )
        `;
      }
    });
  }

  async listTrainingResultsForPersonalPlan(planId: string): Promise<readonly TrainingResultRecord[]> {
    const planRows = await this.query<PersonalTrainingPlanRow[]>`
      select * from personal_training_plans where id = ${planId}
    `;
    if (!planRows[0]) return [];
    const plan = planRows[0];
    const { start, end } = getWeekRange(Number(plan.year), Number(plan.week_number));

    const rows = await this.query<TrainingResultRow[]>`
      select r.* from training_results r
      join personal_training_plan_items i on i.challenge_id = r.challenge_id
      where i.plan_id = ${planId}
        and r.account_id = ${plan.account_id}
        and r.recorded_at >= ${start}
        and r.recorded_at < ${end}
      order by r.recorded_at desc
    `;
    return rows.map(mapTrainingResult);
  }

  async listPersonalTrainingPlans(
    accountId: string,
  ): Promise<readonly { plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[]; completedChallengeIds: readonly string[] }[]> {
    const planRows = await this.query<PersonalTrainingPlanRow[]>`
      select * from personal_training_plans
      where account_id = ${accountId}
      order by year desc, week_number desc
    `;
    if (planRows.length === 0) return [];

    const planIds = planRows.map((r) => r.id);
    const itemRows = await this.query<PersonalTrainingPlanItemRow[]>`
      select
        i.id, i.plan_id, i.challenge_id, i.custom_goal_description, i.target_benchmark, i.sort_order,
        c.scope as challenge_scope, c.group_id as challenge_group_id, c.title as challenge_title,
        c.slug as challenge_slug, c.description as challenge_description, c.instructions as challenge_instructions,
        c.skill_category as challenge_skill_category, c.skill_levels as challenge_skill_levels, c.participant_format as challenge_participant_format,
        c.tracking_format as challenge_tracking_format, c.score_unit as challenge_score_unit,
        c.higher_is_better as challenge_higher_is_better, c.default_target_goal as challenge_default_target_goal,
        c.recommended_duration_minutes as challenge_recommended_duration_minutes,
        c.is_active as challenge_is_active, c.created_at as challenge_created_at, c.updated_at as challenge_updated_at
      from personal_training_plan_items i
      left join challenge_templates c on c.id = i.challenge_id
      where i.plan_id = any(${planIds})
      order by i.sort_order asc
    `;

    const results = await this.listAccountTrainingResults(accountId);

    const itemsByPlanId = new Map<string, PersonalTrainingPlanItemRecord[]>();
    for (const row of itemRows) {
      const item = mapPersonalTrainingPlanItem(row);
      const list = itemsByPlanId.get(item.planId) ?? [];
      list.push(item);
      itemsByPlanId.set(item.planId, list);
    }

    return planRows.map((row) => {
      const plan = mapPersonalTrainingPlan(row);
      const items = itemsByPlanId.get(plan.id) ?? [];
      const { start, end } = getWeekRange(plan.year, plan.weekNumber);
      const completedChallengeIds = Array.from(
        new Set(
          results
            .filter(
              (r) =>
                r.recordedAt >= start &&
                r.recordedAt < end &&
                items.some((i) => i.challengeId === r.challengeId),
            )
            .map((r) => r.challengeId),
        ),
      );
      return { plan, items, completedChallengeIds };
    });
  }

  async listAccountTrainingResults(
    accountId: string,
    limit: number = 1000,
  ): Promise<readonly TrainingResultRecord[]> {
    const rows = await this.query<TrainingResultRow[]>`
      select distinct r.* from training_results r
      left join training_result_participants p on p.result_id = r.id
      where (r.account_id = ${accountId} or (p.account_id = ${accountId} and p.status = 'accepted'))
      order by r.recorded_at desc
      limit ${limit}
    `;
    if (rows.length === 0) return [];
    const partsByResult = await this.loadTrainingResultParticipants(rows.map((r) => r.id));
    return rows.map((r) => {
      const base = mapTrainingResult(r);
      const parts = partsByResult.get(r.id) ?? [];
      if (base.accountId !== accountId) {
        const myPart = parts.find((p) => p.accountId === accountId && p.status === "accepted");
        if (myPart && myPart.metricValue != null) {
          return {
            ...base,
            scorePrimary: myPart.scorePrimary ?? base.scorePrimary,
            scoreSecondary: myPart.scoreSecondary ?? base.scoreSecondary,
            metricValue: myPart.metricValue,
            participants: parts,
          };
        }
      }
      return {
        ...base,
        participants: parts,
      };
    });
  }
}

