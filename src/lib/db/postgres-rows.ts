/** Row shapes and row-to-record mappers shared by the Postgres repository areas (#224). */
import { parseGroupOrganizerPermissions } from "@/lib/auth/group-permissions";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";
import type { AttendanceRecord, PartnerRequestRecord, GroupRecord, GuestAccountRecord, MatchPlayerRecord, MatchRecord, PlayerRecord, PlayerSynergyRecord, RosterEntry, RoundRecord, RoundSitRecord, SessionRecord, SessionType, TournamentRecord, TournamentDivision, TournamentBracket, TournamentFormat, TeamTournamentData, ChallengeTemplateRecord, ChallengeTrackingFormat, ChallengeParticipantFormat, ChallengeSkillCategory, GroupTrainingPlanRecord, GroupTrainingPlanItemRecord, PersonalTrainingPlanRecord, PersonalTrainingPlanItemRecord, TrainingResultRecord } from "@/lib/domain/types";
import type { ScoreBreakdown } from "@/lib/matchmaking/types";
import { normalizeDrillSkillLevels } from "@/lib/domain/drill-skill-levels";

export type PartnerRequestRow = {
  id: string; session_id: string; requester_player_id: string; partner_player_id: string;
  status: PartnerRequestRecord["status"]; created_at: Date; resolved_at: Date | null; version: number;
};
export const mapPartnerRequest = (row: PartnerRequestRow): PartnerRequestRecord => ({
  id: row.id, sessionId: row.session_id, requesterPlayerId: row.requester_player_id,
  partnerPlayerId: row.partner_player_id, status: row.status, createdAt: row.created_at, resolvedAt: row.resolved_at, version: row.version,
});

export type GroupRow = {
  id: string;
  name: string;
  created_at: Date;
  is_public: boolean;
  owner_account_id: string | null;
  organizer_permissions?: unknown;
};

export type SessionRow = {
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
  recorded_at?: Date | null;
};

export type PlayerRow = {
  id: string;
  competitor_id?: string | null;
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

/** A stored roster row, with no rating (#229). */
export type RosterEntryRow = {
  id: string;
  competitor_id: string;
  group_id: string;
  name: string;
  gender?: "male" | "female" | null;
  active: boolean;
  account_id: string | null;
  guest_account_id?: string | null;
  pinned?: boolean;
  initial_rating_edited?: boolean;
};

export type GuestAccountRow = {
  id: string;
  competitor_id?: string | null;
  name: string;
  gender?: "male" | "female" | null;
  initial_rating: number;
  rating: number;
  rated_games_played: number;
  share_token: string;
  created_in_group_id?: string | null;
  created_at: Date;
};

export type PlayerSynergyRow = {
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

export type AttendanceRow = {
  session_id: string;
  player_id: string;
  joined_round: number;
  left_round: number | null;
  joined_at?: Date | null;
  left_at?: Date | null;
};

export type RoundRow = {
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

export type MatchRow = {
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

export type MatchPlayerRow = {
  match_id: string;
  player_id: string;
  team: 1 | 2;
  rating_before: number | null;
  rating_after: number | null;
};

export type SitRow = { round_id: string; player_id: string };

export type TournamentRow = {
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

export function parseJsonField<T>(value: unknown, defaultValue: T): T {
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

export const mapTournament = (row: TournamentRow): TournamentRecord => {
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

export type ChallengeTemplateRow = {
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
  video_url?: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
};

export const mapChallengeTemplate = (row: ChallengeTemplateRow): ChallengeTemplateRecord => ({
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
  videoUrl: row.video_url ?? null,
  isActive: row.is_active,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export type GroupTrainingPlanRow = {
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

export const mapGroupTrainingPlan = (row: GroupTrainingPlanRow): GroupTrainingPlanRecord => ({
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

export type GroupTrainingPlanItemRow = {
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
  challenge_video_url?: string | null;
  challenge_is_active?: boolean;
  challenge_created_at?: Date;
  challenge_updated_at?: Date;
};

export const mapGroupTrainingPlanItem = (row: GroupTrainingPlanItemRow): GroupTrainingPlanItemRecord => ({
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
        videoUrl: row.challenge_video_url ?? null,
        isActive: row.challenge_is_active ?? true,
        createdAt: row.challenge_created_at ?? new Date(),
        updatedAt: row.challenge_updated_at ?? new Date(),
      }
    : undefined,
});

export type PersonalTrainingPlanRow = {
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

export const mapPersonalTrainingPlan = (row: PersonalTrainingPlanRow): PersonalTrainingPlanRecord => ({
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

export type PersonalTrainingPlanItemRow = GroupTrainingPlanItemRow;

export const mapPersonalTrainingPlanItem = (row: PersonalTrainingPlanItemRow): PersonalTrainingPlanItemRecord => ({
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
        videoUrl: row.challenge_video_url ?? null,
        isActive: row.challenge_is_active ?? true,
        createdAt: row.challenge_created_at ?? new Date(),
        updatedAt: row.challenge_updated_at ?? new Date(),
      }
    : undefined,
});

export type TrainingResultRow = {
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

export const mapTrainingResult = (row: TrainingResultRow): TrainingResultRecord => ({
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

export const mapGroup = (row: GroupRow): GroupRecord => ({
  id: row.id,
  name: row.name,
  createdAt: row.created_at,
  isPublic: row.is_public,
  ownerAccountId: row.owner_account_id,
  organizerPermissions: parseGroupOrganizerPermissions(row.organizer_permissions),
});

export const mapSession = (row: SessionRow): SessionRecord => ({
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
  ...(row.recorded_at ? { recordedAt: row.recorded_at } : {}),
});

export const mapPlayer = (row: PlayerRow): PlayerRecord => ({
  id: row.id,
  groupId: row.group_id,
  name: row.name,
  initialRating: row.initial_rating,
  rating: row.rating,
  ratedGamesPlayed: row.rated_games_played,
  active: row.active,
  accountId: row.account_id,
  guestAccountId: row.guest_account_id ?? null,
  competitorId: row.competitor_id ?? null,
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

export const mapRosterEntry = (row: RosterEntryRow): RosterEntry => ({
  id: row.id,
  groupId: row.group_id,
  competitorId: row.competitor_id,
  name: row.name,
  gender: row.gender ?? null,
  active: row.active,
  accountId: row.account_id,
  guestAccountId: row.guest_account_id ?? null,
  pinned: row.pinned ?? false,
  initialRatingEdited: row.initial_rating_edited ?? false,
});

export const mapGuestAccount = (row: GuestAccountRow): GuestAccountRecord => ({
  id: row.id,
  competitorId: row.competitor_id ?? null,
  name: row.name,
  gender: row.gender ?? null,
  initialRating: row.initial_rating,
  rating: row.rating,
  ratedGamesPlayed: row.rated_games_played,
  shareToken: row.share_token,
  createdInGroupId: row.created_in_group_id ?? null,
  createdAt: row.created_at,
});

export const mapPlayerSynergy = (row: PlayerSynergyRow): PlayerSynergyRecord => ({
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

export const mapAttendance = (row: AttendanceRow): AttendanceRecord => ({
  sessionId: row.session_id,
  playerId: row.player_id,
  joinedRound: row.joined_round,
  leftRound: row.left_round,
  joinedAt: row.joined_at ?? null,
  leftAt: row.left_at ?? null,
});

export const mapRound = (row: RoundRow): RoundRecord => ({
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

export const mapMatch = (row: MatchRow): MatchRecord => ({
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

export const mapMatchPlayer = (row: MatchPlayerRow): MatchPlayerRecord => ({
  matchId: row.match_id,
  playerId: row.player_id,
  team: row.team,
  ratingBefore: row.rating_before,
  ratingAfter: row.rating_after,
});

export const mapSit = (row: SitRow): RoundSitRecord => ({
  roundId: row.round_id,
  playerId: row.player_id,
});
