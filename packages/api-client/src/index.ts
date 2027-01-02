import type {
  AttendanceRecord,
  ChallengeTemplateRecord,
  MatchPlayerRecord,
  MatchRecord,
  PairSynergiesMap,
  PartnerRequestRecord,
  PartnerRequestView,
  PlayerGender,
  PlayerRecord,
  PlayerSkillLevel,
  ResolvedUiPreferences,
  RoundProposal,
  RoundRecord,
  SessionGame,
  SessionRecord,
  StartedRoundRecord,
  TemporaryGroupState,
  TournamentDivision,
  TournamentRecord,
  TournamentStatus,
  UiPreferencesPatch,
} from "@relly/core";
import type { PlayerRecapData } from "@relly/core/recap/pages";

export interface ApiSuccessEnvelope<T> {
  readonly ok: true;
  readonly data: T;
}

export interface ApiErrorEnvelope {
  readonly ok: false;
  readonly error: string;
  readonly code: string;
  readonly field?: string;
}

export type ApiEnvelope<T> = ApiSuccessEnvelope<T> | ApiErrorEnvelope;

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field?: string;

  constructor(status: number, code: string, message: string, field?: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

export interface ApiSelfAccount {
  readonly id: string;
  readonly username: string;
  readonly name: string;
  readonly gender: PlayerGender | null;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly skillLevel: PlayerSkillLevel;
  readonly rating: number;
  readonly dupr: string;
  readonly ratedGamesPlayed: number;
  readonly isPublic: boolean;
  readonly avatarColor: string | null;
  readonly avatarIcon: string | null;
  readonly createdAt: string;
}

export interface AuthSessionResponse {
  readonly token: string;
  readonly expiresAt: string;
  readonly account: ApiSelfAccount;
}

export type OAuthExchangeResponse =
  | ({ readonly status: "signed_in" } & AuthSessionResponse)
  | {
      readonly status: "needs_profile";
      readonly provider: "apple" | "google";
      readonly email: string | null;
      readonly suggestedName: string | null;
      readonly suggestedUsername: string | null;
    };

export interface HomeGroup {
  readonly id: string;
  readonly name: string;
  readonly liveSession: {
    readonly id: string;
    readonly roundNumber: number;
    readonly type: "regular" | "open_play";
  } | null;
}

/** An open poll the viewer can vote in. */
export interface HomeCourtPoll {
  readonly pollId: string;
  readonly groupId: string;
  readonly groupName: string;
  readonly pollType: "vote" | "open_signup";
  readonly title: string | null;
  readonly viewerVoted: boolean;
  readonly slotCount: number;
  readonly playAtIso: string;
  readonly votingDeadlineIso: string;
}

export interface HomeResponse {
  /** Groups with a live session first, then by name. */
  readonly groups: readonly HomeGroup[];
  readonly courtPolls: readonly HomeCourtPoll[];
  readonly heroPrompt: {
    readonly prefix: string | null;
    readonly text: string;
    readonly pose: "wave" | "hyped";
  };
  /** `seen` hides the invitation; `opened` also takes the mascot off the recap card. */
  readonly recap: {
    readonly year: number;
    readonly seen: boolean;
    readonly opened: boolean;
  } | null;
}

export interface ProfileSessionHistoryItem {
  readonly sessionId: string;
  readonly groupId: string;
  readonly groupName: string;
  readonly sessionName: string | null;
  readonly sessionType: "regular" | "open_play";
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly wins: number;
  readonly losses: number;
  readonly ratingBefore: number;
  readonly ratingAfter: number;
}

export interface ProfilePartnerSummary {
  readonly accountId: string;
  readonly username: string;
  readonly name: string;
  readonly matchesPlayed: number;
  readonly wins: number;
  readonly winRate: number;
  readonly synergyScore: number | null;
}

export interface ProfileRivalSummary {
  readonly accountId: string;
  readonly username: string;
  readonly name: string;
  readonly matchesPlayed: number;
  readonly wins: number;
  readonly losses: number;
  readonly winRate: number;
}

export interface ProfileRangeStats {
  readonly gamesPlayed: number;
  readonly sessionsPlayed: number;
  readonly wins: number;
  readonly losses: number;
  readonly winRate: number | null;
  readonly expectedWinRate: number | null;
  readonly winRateVsExpected: number | null;
  readonly avgOpponentDupr: number | null;
  readonly avgMargin: number | null;
  readonly avgScoreFor: number | null;
  readonly avgScoreAgainst: number | null;
  readonly underdogWins: number;
  readonly underdogLosses: number;
  readonly underdogWinRate: number | null;
  readonly closeWins: number;
  readonly closeLosses: number;
}

export interface ProfileRecentGameItem {
  readonly matchId: string;
  readonly won: boolean;
  readonly opponents: readonly string[];
  readonly partner: string | null;
  readonly ownScore: number;
  readonly oppScore: number;
  readonly completedAt: string;
}

export interface ProfileOverviewResponse {
  readonly account: ApiSelfAccount;
  readonly stats: {
    readonly sessionCount: number;
    readonly wins: number;
    readonly losses: number;
    readonly winRatePercent: number;
  };
  readonly bestPartner: {
    readonly username: string;
    readonly synergyScore: number;
    readonly matchesPlayed: number;
  } | null;
  readonly history: readonly ProfileSessionHistoryItem[];
  readonly recentForm: {
    readonly results: readonly ("W" | "L")[];
    readonly currentStreak: { readonly type: "W" | "L"; readonly count: number } | null;
    readonly longestWinStreak: number;
    readonly ratingDelta30dDupr: number | null;
  };
  readonly ratingMilestones: {
    readonly peakDupr: number | null;
    readonly bestSessionGainDupr: number | null;
  };
  readonly dashboard: {
    readonly defaultRange?: "7d" | "30d" | "90d" | "all";
    readonly recentGames?: readonly ProfileRecentGameItem[];
    readonly ranges?: Record<string, ProfileRangeStats>;
  };
  readonly matchups: {
    readonly topChemistryPartners: readonly ProfilePartnerSummary[];
    readonly mostPlayedPartners: readonly ProfilePartnerSummary[];
    readonly rivals: {
      readonly toughest: ProfileRivalSummary | null;
      readonly favorite: ProfileRivalSummary | null;
    };
  };
}

export interface PublicPlayerProfileResponse {
  readonly isOwner: boolean;
  readonly canViewProfile: boolean;
  readonly isRestrictedByGroup: boolean;
  readonly permissions?: {
    readonly canViewRatingStats: boolean;
    readonly canViewActivities: boolean;
    readonly canViewChemistry: boolean;
    readonly canViewGroups: boolean;
  };
  readonly player: {
    readonly id: string;
    readonly username: string;
    readonly name: string;
    readonly gender?: PlayerGender | null;
    readonly avatarColor?: string | null;
    readonly avatarIcon?: string | null;
    readonly dupr?: string | null;
    readonly visibilityLabel?: string;
  };
  readonly stats?: {
    readonly sessionCount: number;
    readonly wins: number;
    readonly losses: number;
    readonly winRatePercent: number;
  } | null;
  readonly bestPartner?: {
    readonly username: string;
    readonly synergyScore: number;
    readonly matchesPlayed: number;
  } | null;
  readonly history?: readonly ProfileSessionHistoryItem[];
  readonly ratingMilestones?: {
    readonly peakDupr: number | null;
    readonly bestSessionGainDupr: number | null;
  } | null;
  readonly dashboard?: {
    readonly defaultRange?: "7d" | "30d" | "90d" | "all";
    readonly recentGames?: readonly ProfileRecentGameItem[];
    readonly ranges?: Record<string, ProfileRangeStats>;
  } | null;
  readonly matchups?: {
    readonly topChemistryPartners: readonly ProfilePartnerSummary[];
    readonly mostPlayedPartners: readonly ProfilePartnerSummary[];
    readonly rivals: {
      readonly toughest: ProfileRivalSummary | null;
      readonly favorite: ProfileRivalSummary | null;
    };
  } | null;
  readonly groups?: readonly {
    readonly id: string;
    readonly name: string;
    readonly playerCount: number;
  }[];
}

export interface TrainingPlanItemSummary {
  readonly id: string;
  readonly planId: string;
  readonly challengeId: string;
  readonly customGoalDescription?: string | null;
  readonly targetBenchmark?: number | null;
  readonly sortOrder: number;
  readonly challenge?: ChallengeTemplateRecord;
}

export interface TrainingPlanSummary {
  readonly plan: {
    readonly id: string;
    readonly accountId: string;
    readonly year: number;
    readonly weekNumber: number;
    readonly title: string;
    readonly focusNotes?: string | null;
  };
  readonly items: readonly TrainingPlanItemSummary[];
  readonly completedChallengeIds: readonly string[];
}

export interface TrainingResultItem {
  readonly id: string;
  readonly challengeId: string;
  readonly accountId?: string | null;
  readonly groupId?: string | null;
  readonly scorePrimary: number;
  readonly scoreSecondary?: number | null;
  readonly metricValue: number;
  readonly notes?: string | null;
  readonly recordedAt: string;
}

export interface TrainingSummaryResponse {
  readonly plans: readonly TrainingPlanSummary[];
  readonly recentResults: readonly TrainingResultItem[];
  readonly drills: readonly ChallengeTemplateRecord[];
  readonly currentYear: number;
  readonly currentWeekNumber: number;
  readonly streakWeeks: number;
  readonly personalBests: Readonly<Record<string, number>>;
}

export interface PollSummaryItem {
  readonly id: string;
  readonly groupId: string;
  readonly pollType: "vote" | "open_signup";
  readonly title: string | null;
  readonly status: "draft" | "published" | "confirmed" | "closed";
  readonly playAt: string;
  readonly votingDeadline: string;
  readonly confirmedOptionId: string | null;
  readonly createdAt: string;
  readonly votingOpen?: boolean;
  readonly totalResponded?: number;
  readonly audienceCount?: number;
  readonly options?: readonly SerializedPollOptionItem[];
}

export interface SerializedPollOptionItem {
  readonly id: string;
  readonly courtName: string;
  readonly address: string | null;
  readonly mapUrl: string | null;
  readonly playAt: string | null;
  readonly voteCount: number;
  readonly voters: readonly {
    readonly accountId: string;
    readonly name: string;
    readonly avatarColor: string | null;
  }[];
}

export interface SerializedPollDetail {
  readonly id: string;
  readonly groupId: string;
  readonly pollType: "vote" | "open_signup";
  readonly title: string | null;
  readonly status: "draft" | "published" | "confirmed" | "closed";
  readonly playAt: string;
  readonly votingDeadline: string;
  readonly confirmedOptionId: string | null;
  readonly canConfirm?: boolean;
  readonly canDelete?: boolean;
  readonly votingOpen?: boolean;
  readonly viewerOptionIds?: readonly string[];
  readonly viewerCantMakeIt?: boolean;
  readonly cantMakeItCount?: number;
  readonly cantMakeItVoters?: readonly {
    readonly accountId: string;
    readonly name: string;
    readonly avatarColor: string | null;
  }[];
  readonly options: readonly SerializedPollOptionItem[];
}

export interface GroupSummary {
  readonly id: string;
  readonly name: string;
  readonly isPublic: boolean;
  readonly isHost: boolean;
  readonly playerCount: number;
  readonly activeSession: {
    readonly id: string;
    readonly name: string | null;
    readonly type: "structured" | "open_play";
    readonly currentRoundNumber: number;
    readonly startedAt: string;
  } | null;
  readonly createdAt: string;
}

export interface RosterPlayerSummary {
  readonly id: string;
  readonly name: string;
  readonly username?: string | null;
  readonly gender?: PlayerGender | null;
  readonly accountId: string | null;
  readonly guestShareToken?: string | null;
  readonly rating: number;
  readonly dupr: string;
  readonly ratedGamesPlayed: number;
  readonly avatarColor?: string | null;
  readonly avatarIcon?: string | null;
  readonly pinned?: boolean;
  readonly isHost?: boolean;
  readonly isOrganizer?: boolean;
  readonly rank?: number | null;
}

export interface GroupDashboardResponse {
  readonly group: {
    readonly id: string;
    readonly name: string;
    readonly isPublic: boolean;
    readonly createdAt: string;
  };
  readonly permissions: {
    readonly isHost: boolean;
    readonly canOrganize: boolean;
    readonly canManageRoster: boolean;
    readonly canStartSession: boolean;
  };
  readonly activeSession: {
    readonly id: string;
    readonly name: string | null;
    readonly type: "structured" | "open_play";
    readonly courtCount: number;
    readonly currentRoundNumber: number;
    readonly startedAt: string;
  } | null;
  readonly roster: readonly RosterPlayerSummary[];
  readonly recentSessions: readonly {
    readonly id: string;
    readonly name: string | null;
    readonly type: "structured" | "open_play";
    readonly status: string;
    readonly courtCount: number;
    readonly currentRoundNumber: number;
    readonly startedAt: string;
    readonly endedAt: string | null;
  }[];
}

/** A record as JSON carries it: dates arrive as ISO strings. */
export type Jsonified<T> = T extends Date
  ? string
  : T extends readonly (infer Item)[]
    ? readonly Jsonified<Item>[]
    : T extends object
      ? { readonly [Key in keyof T]: Jsonified<T[Key]> }
      : T;

/** Everything a session screen shows, for whoever is asking. Dates arrive as ISO strings. */
export interface SessionSnapshotResponse {
  readonly groupName: string | null;
  readonly session: SessionRecord;
  /** A rating the player keeps private is null. */
  readonly players: readonly (Omit<PlayerRecord, "rating" | "initialRating"> & {
    readonly rating: number | null;
    readonly initialRating: number | null;
  })[];
  readonly attendance: readonly AttendanceRecord[];
  readonly startedRounds: readonly StartedRoundRecord[];
  readonly games?: readonly SessionGame[];
  readonly viewer: {
    readonly playerId: string | null;
    readonly isHost: boolean;
    readonly isOrganizer: boolean;
    readonly isMember: boolean;
    /** May log, edit or delete games once the session has ended. */
    readonly canRevise: boolean;
    readonly canOrganize: boolean;
    readonly canReviseCompletedSession: boolean;
    readonly uiPreferences: ResolvedUiPreferences;
  };
  readonly partnerRequests: readonly PartnerRequestRecord[];
  readonly pairSynergies: PairSynergiesMap;
}

/** Who an organizer could add to a group: matching accounts, and guests from their other groups. */
export interface PlayerCandidatesResponse {
  readonly accounts: readonly {
    readonly accountId: string;
    readonly username: string;
    readonly name: string;
    readonly rating: number | null;
    readonly dupr: string | null;
    readonly isRestricted: boolean;
    readonly alreadyInGroup: boolean;
  }[];
  readonly guests: readonly {
    readonly guestAccountId: string;
    readonly name: string;
    readonly rating: number;
    readonly dupr: string;
    readonly sourceGroupName: string;
  }[];
}

export interface MatchScoreInput {
  readonly matchId: string;
  readonly team1Score: number;
  readonly team2Score: number;
  readonly matchVersion?: number;
}

export interface LineupInput {
  readonly courts: readonly {
    readonly courtNumber: number;
    readonly team1: readonly string[];
    readonly team2: readonly string[];
  }[];
  readonly sitting: readonly string[];
  readonly seed: number;
}

export type ApiTournament = Omit<TournamentRecord, "createdAt" | "updatedAt"> & {
  readonly createdAt: string;
  readonly updatedAt: string;
};

export interface TournamentDetailResponse {
  readonly tournament: ApiTournament;
  /** Everyone who has been on the roster, to name the players on team lines. */
  readonly players: readonly { readonly id: string; readonly name: string }[];
  readonly permissions: { readonly canOrganize: boolean };
}

export interface TournamentResponse {
  readonly tournament: ApiTournament;
}

/** Which poll alerts a player gets. Final court confirmations are always sent. */
export interface PollAlertPreferences {
  readonly notifyNewCourtProposals: boolean;
  readonly notifyPollVotes: boolean;
  readonly notifyNewTimeProposals: boolean;
}

/** Nothing set means the account's defaults; a poll's settings win over its group's. */
export interface PollAlertScope {
  readonly groupId?: string;
  readonly pollId?: string;
}

export interface ScopedPollAlertPreferences {
  readonly preferences: PollAlertPreferences;
  readonly source: "poll" | "group" | "global" | "default";
  readonly hasOverride: boolean;
}

function pollAlertScopeQuery(scope: PollAlertScope): string {
  const parts = Object.entries(scope).flatMap(([key, id]) => (id ? [`${key}=${encodeURIComponent(id)}`] : []));
  return parts.length > 0 ? `?${parts.join("&")}` : "";
}

/** A group the player organizes, and the members a quick session's players can be linked to. */
export interface QuickSessionGroup {
  readonly id: string;
  readonly name: string;
  readonly players: readonly { readonly id: string; readonly name: string }[];
}

export interface RellyApiClientOptions {
  readonly baseUrl: string;
  readonly getToken?: () => string | null | Promise<string | null>;
  readonly onUnauthorized?: () => void | Promise<void>;
  readonly fetch?: typeof globalThis.fetch;
}

export interface RequestOptions {
  /** Sending the same key again never saves the write twice: the server answers with the first one. */
  readonly idempotencyKey?: string;
  readonly signal?: AbortSignal;
}

const tournamentPath = (groupId: string, tournamentId: string) =>
  `/api/v1/groups/${groupId}/tournaments/${tournamentId}`;

export function createRellyApiClient(options: RellyApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const fetchFn = options.fetch ?? globalThis.fetch;

  async function request<T>(
    method: string,
    path: string,
    body?: unknown,
    reqOptions?: RequestOptions,
  ): Promise<T> {
    const headers: Record<string, string> = {
      accept: "application/json",
    };
    const token = options.getToken ? await options.getToken() : null;
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    if (reqOptions?.idempotencyKey) headers["x-idempotency-key"] = reqOptions.idempotencyKey;

    const response = await fetchFn(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: reqOptions?.signal,
    });

    const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;

    if (response.status === 401 && options.onUnauthorized) {
      await options.onUnauthorized();
    }

    if (!response.ok || !payload || !payload.ok) {
      const err = payload && !payload.ok ? payload : null;
      throw new ApiClientError(
        response.status,
        err?.code ?? "http_error",
        err?.error ?? `Request failed (${response.status}).`,
        err?.field,
      );
    }

    return payload.data;
  }

  return {
    auth: {
      login: (input: { identifier: string; password: string }) =>
        request<AuthSessionResponse>("POST", "/api/v1/auth/login", input),
      signup: (input: {
        username: string;
        name: string;
        gender: PlayerGender;
        password: string;
        skillLevel?: PlayerSkillLevel;
        customRating?: boolean;
        initialRating?: number;
        email?: string | null;
      }) => request<AuthSessionResponse>("POST", "/api/v1/auth/signup", input),
      me: () => request<{ account: ApiSelfAccount }>("GET", "/api/v1/auth/me"),
      refresh: () => request<AuthSessionResponse>("POST", "/api/v1/auth/refresh"),
      /** Answers the same message whether or not the account exists. */
      forgotPassword: (input: { identifier: string }) =>
        request<{ message: string }>("POST", "/api/v1/auth/forgot-password", input),
      /** `token` is the emailed 6-digit code or a reset link's token. `session` replaces this device's, if signed in. */
      resetPassword: (input: { token: string; password: string; email?: string }) =>
        request<{ session: AuthSessionResponse | null }>("POST", "/api/v1/auth/reset-password", input),
      verifyEmail: (input: { token: string; email?: string }) =>
        request<{ email: string }>("POST", "/api/v1/auth/verify-email", input),
      changeEmail: (input: { email: string }) =>
        request<{ email: string }>("PUT", "/api/v1/auth/email", input),
      resendEmailCode: () => request<{ email: string }>("POST", "/api/v1/auth/email/resend"),
      deleteAccount: () => request<{ deleted: true }>("DELETE", "/api/v1/auth/account"),
      oauthApple: (input: {
        idToken: string;
        fullName?: string | null;
        signup?: {
          username: string;
          name: string;
          gender: PlayerGender;
          skillLevel?: PlayerSkillLevel;
          customRating?: boolean;
          initialRating?: number;
        };
      }) => request<OAuthExchangeResponse>("POST", "/api/v1/auth/oauth/apple", input),
      oauthGoogle: (input: {
        idToken: string;
        fullName?: string | null;
        signup?: {
          username: string;
          name: string;
          gender: PlayerGender;
          skillLevel?: PlayerSkillLevel;
          customRating?: boolean;
          initialRating?: number;
        };
      }) => request<OAuthExchangeResponse>("POST", "/api/v1/auth/oauth/google", input),
    },

    profile: {
      get: () => request<ProfileOverviewResponse>("GET", "/api/v1/profile"),
      update: (input: {
        name?: string;
        gender?: PlayerGender;
        avatarColor?: string | null;
        avatarIcon?: string | null;
        isPublic?: boolean;
      }) => request<{ account: ApiSelfAccount }>("PATCH", "/api/v1/profile", input),
      updateUiPreferences: (patch: UiPreferencesPatch) =>
        request<{ uiPreferences: ResolvedUiPreferences }>("PATCH", "/api/v1/profile/ui-preferences", patch),
    },

    /** Sessions played on this phone without the server (Quick Play), saved into a group. */
    quickSessions: {
      listGroups: () => request<{ groups: readonly QuickSessionGroup[] }>("GET", "/api/v1/quick-sessions"),
      save: (input: TemporaryGroupState & {
        readonly targetGroupId?: string;
        readonly playerMappings?: Readonly<Record<string, string>>;
      }, reqOptions?: RequestOptions) =>
        request<{ groupId: string }>("POST", "/api/v1/quick-sessions", input, reqOptions),
    },

    home: {
      get: () => request<HomeResponse>("GET", "/api/v1/home"),
    },

    recap: {
      get: () => request<{ recap: PlayerRecapData }>("GET", "/api/v1/recap"),
      markStatus: (status: "seen" | "opened") =>
        request<{ year: number; status: "seen" | "opened" }>("POST", "/api/v1/recap", { status }),
    },

    groups: {
      list: () => request<{ groups: readonly GroupSummary[] }>("GET", "/api/v1/groups"),
      create: (input: { name: string; isPublic?: boolean }) =>
        request<{ group: GroupSummary }>("POST", "/api/v1/groups", input),
      get: (groupId: string) =>
        request<GroupDashboardResponse>("GET", `/api/v1/groups/${groupId}`),
      join: (groupId: string) =>
        request<{ joined: true; groupId: string }>("POST", `/api/v1/groups/${groupId}/join`),
      listPlayers: (groupId: string) =>
        request<{ players: readonly RosterPlayerSummary[] }>("GET", `/api/v1/groups/${groupId}/players`),
      addPlayer: (
        groupId: string,
        input: { name: string; gender?: PlayerGender | null; initialRating?: number },
      ) =>
        request<{ player: RosterPlayerSummary }>("POST", `/api/v1/groups/${groupId}/players`, input),
      addAccount: (groupId: string, accountId: string) =>
        request<{ player: RosterPlayerSummary }>("POST", `/api/v1/groups/${groupId}/players`, {
          accountId,
        }),
      addSharedGuest: (groupId: string, guestAccountId: string) =>
        request<{ player: RosterPlayerSummary }>("POST", `/api/v1/groups/${groupId}/players`, {
          guestAccountId,
        }),
      addGuestProfile: (groupId: string, guestAccountId: string) =>
        request<{ player: RosterPlayerSummary }>("POST", `/api/v1/groups/${groupId}/players`, {
          guestAccountId,
        }),
      playerCandidates: (groupId: string, query = "") =>
        request<PlayerCandidatesResponse>(
          "GET",
          `/api/v1/groups/${groupId}/players/candidates?q=${encodeURIComponent(query)}`,
        ),
      listPlayerCandidates: (groupId: string, query = "") =>
        request<PlayerCandidatesResponse>(
          "GET",
          `/api/v1/groups/${groupId}/players/candidates?q=${encodeURIComponent(query)}`,
        ),
      updatePlayer: (
        groupId: string,
        playerId: string,
        input: {
          pinned?: boolean;
          name?: string;
          gender?: PlayerGender | null;
          organizerAction?: "promote" | "demote";
        },
      ) =>
        request<{ updated: true }>(
          "PATCH",
          `/api/v1/groups/${groupId}/players/${playerId}`,
          input,
        ),
      removePlayer: (groupId: string, playerId: string) =>
        request<{ deleted: true }>("DELETE", `/api/v1/groups/${groupId}/players/${playerId}`),
      importPlayers: (
        groupId: string,
        entries: readonly {
          name: string;
          gender?: PlayerGender | null;
          rating?: number;
        }[],
        /** Also checks everyone in to this session, skipping those already there. */
        sessionId?: string,
      ) =>
        request<{ addedCount: number; skippedCount?: number; errors?: readonly string[] }>(
          "POST",
          `/api/v1/groups/${groupId}/players/import`,
          { entries, ...(sessionId ? { sessionId } : {}) },
        ),
    },

    sessions: {
      start: (
        groupId: string,
        input: {
          name?: string;
          courtCount: number;
          courtPlayerCounts?: readonly (2 | 3 | 4)[];
          playerIds: readonly string[];
          stayTogetherPairs?: readonly (readonly [string, string])[];
        },
      ) => request<{ session: unknown }>("POST", `/api/v1/groups/${groupId}/sessions`, input),
      get: <T = SessionSnapshotResponse>(groupId: string, sessionId: string) =>
        request<T>("GET", `/api/v1/groups/${groupId}/sessions/${sessionId}`),
      updateMatch: (
        groupId: string,
        sessionId: string,
        matchId: string,
        input: { team1Score: number; team2Score: number; matchVersion?: number },
      ) =>
        request<{ match: MatchRecord }>(
          "PATCH",
          `/api/v1/groups/${groupId}/sessions/${sessionId}/matches/${matchId}`,
          input,
        ),
      proposeRound: (
        groupId: string,
        sessionId: string,
        input: { seed?: number; temperature?: number } = {},
      ) =>
        request<{ proposal: RoundProposal }>(
          "POST",
          `/api/v1/groups/${groupId}/sessions/${sessionId}/rounds/propose`,
          input,
        ),
      startRound: (
        groupId: string,
        sessionId: string,
        input: { proposal: LineupInput; sessionVersion?: number },
        reqOptions?: RequestOptions,
      ) =>
        request<{ round: unknown }>(
          "POST",
          `/api/v1/groups/${groupId}/sessions/${sessionId}/rounds/start`,
          input,
          reqOptions,
        ),
      completeRound: (
        groupId: string,
        sessionId: string,
        input: {
          roundId: string;
          expectedVersion?: number;
          results?: readonly MatchScoreInput[];
        },
        reqOptions?: RequestOptions,
      ) =>
        request<unknown>(
          "POST",
          `/api/v1/groups/${groupId}/sessions/${sessionId}/rounds/complete`,
          input,
          reqOptions,
        ),
      undoLatestRound: (groupId: string, sessionId: string) =>
        request<{ round: unknown }>(
          "POST",
          `/api/v1/groups/${groupId}/sessions/${sessionId}/rounds/undo`,
        ),
      recordResults: (
        groupId: string,
        sessionId: string,
        input: {
          results: readonly MatchScoreInput[];
        },
      ) =>
        request<{ matches: readonly unknown[] }>(
          "POST",
          `/api/v1/groups/${groupId}/sessions/${sessionId}/results`,
          input,
        ),
      changeAttendance: (
        groupId: string,
        sessionId: string,
        input: { playerId: string; present: boolean },
      ) =>
        request<{ attendance: unknown }>(
          "PATCH",
          `/api/v1/groups/${groupId}/sessions/${sessionId}/attendance`,
          input,
        ),
      end: (groupId: string, sessionId: string) =>
        request<{ session: unknown }>(
          "POST",
          `/api/v1/groups/${groupId}/sessions/${sessionId}/end`,
        ),
      rename: (groupId: string, sessionId: string, name: string) =>
        request<{ renamed: boolean; name: string }>("PATCH", `/api/v1/groups/${groupId}/sessions/${sessionId}`, { name }),
      delete: (groupId: string, sessionId: string) =>
        request<{ deleted: true }>("DELETE", `/api/v1/groups/${groupId}/sessions/${sessionId}`),
      duplicate: (groupId: string, sessionId: string) =>
        request<{ session: SessionRecord }>("POST", `/api/v1/groups/${groupId}/sessions/${sessionId}/duplicate`),
      setMyAttendance: (groupId: string, sessionId: string, present: boolean) =>
        request<{ leftRound: number | null }>("PATCH", `/api/v1/groups/${groupId}/sessions/${sessionId}/attendance/me`, { present }),
      updateCourts: (groupId: string, sessionId: string, courtPlayerCounts: readonly (2 | 3 | 4)[]) =>
        request<{ session: Jsonified<SessionRecord>; proposal?: RoundProposal }>("PATCH", `/api/v1/groups/${groupId}/sessions/${sessionId}/courts`, { courtPlayerCounts }),
      updateStayTogether: (groupId: string, sessionId: string, input: { sessionVersion: number; pairs: readonly (readonly [string, string])[] }) =>
        request<{ session: Jsonified<SessionRecord> }>("PUT", `/api/v1/groups/${groupId}/sessions/${sessionId}/stay-together`, input),
      addGuest: (groupId: string, sessionId: string, input: { guestName: string; gender: PlayerGender; initialRating: number }) =>
        request<{ player: { id: string; name: string } }>("POST", `/api/v1/groups/${groupId}/sessions/${sessionId}/guests`, input),
      recordPickupGame: (groupId: string, sessionId: string, input: {
        team1PlayerIds: readonly string[];
        team2PlayerIds: readonly string[];
        team1Score: number;
        team2Score: number;
        rated: boolean;
      }) =>
        request<{ match: Jsonified<MatchRecord>; matchPlayers: readonly MatchPlayerRecord[] }>("POST", `/api/v1/groups/${groupId}/sessions/${sessionId}/pickup-games`, input),
      reshuffleRound: (groupId: string, sessionId: string, input: { roundId: string; seed?: number; temperature?: number }) =>
        request<{ proposal: RoundProposal }>("POST", `/api/v1/groups/${groupId}/sessions/${sessionId}/rounds/reshuffle`, input),
      /** Saves the round's scores, completes it and starts the next, all or nothing. */
      advanceRound: (groupId: string, sessionId: string, input: {
        roundId: string;
        roundVersion?: number;
        sessionVersion?: number;
        results: readonly MatchScoreInput[];
        proposal?: LineupInput;
      }, reqOptions?: RequestOptions) =>
        request<{ completedRound: Jsonified<RoundRecord>; startedRound: Jsonified<StartedRoundRecord> }>("POST", `/api/v1/groups/${groupId}/sessions/${sessionId}/rounds/advance`, input, reqOptions),
      recordResult: (groupId: string, sessionId: string, matchId: string, input: Omit<MatchScoreInput, "matchId">, reqOptions?: RequestOptions) =>
        request<{ match: MatchRecord }>("PATCH", `/api/v1/groups/${groupId}/sessions/${sessionId}/matches/${matchId}`, input, reqOptions),
      cancelMatch: (groupId: string, sessionId: string, matchId: string) =>
        request<{ match: MatchRecord }>("DELETE", `/api/v1/groups/${groupId}/sessions/${sessionId}/matches/${matchId}`),
      partnerRequests: (groupId: string, sessionId: string) =>
        request<Jsonified<PartnerRequestView>>("GET", `/api/v1/groups/${groupId}/sessions/${sessionId}/partner-requests`),
      requestPartner: (groupId: string, sessionId: string, partnerPlayerId: string) =>
        request<Jsonified<PartnerRequestView>>("POST", `/api/v1/groups/${groupId}/sessions/${sessionId}/partner-requests`, { partnerPlayerId }),
      decidePartnerRequest: (groupId: string, sessionId: string, requestId: string, decision: "approved" | "declined") =>
        request<Jsonified<PartnerRequestView>>("PATCH", `/api/v1/groups/${groupId}/sessions/${sessionId}/partner-requests/${requestId}`, { decision }),
      cancelPartnerRequest: (groupId: string, sessionId: string, requestId: string) =>
        request<Jsonified<PartnerRequestView>>("DELETE", `/api/v1/groups/${groupId}/sessions/${sessionId}/partner-requests/${requestId}`),
    },

    openPlay: {
      start: (groupId: string, input: { name?: string; startedAt?: string } = {}) =>
        request<{ session: unknown }>("POST", `/api/v1/groups/${groupId}/open-play`, input),
      join: (groupId: string, sessionId: string) =>
        request<{ session: unknown }>(
          "POST",
          `/api/v1/groups/${groupId}/open-play/${sessionId}/join`,
        ),
      addPlayer: (groupId: string, sessionId: string, input: { playerId: string }) =>
        request<{ session: unknown }>(
          "POST",
          `/api/v1/groups/${groupId}/open-play/${sessionId}/players`,
          input,
        ),
      removePlayer: (groupId: string, sessionId: string, playerId: string) =>
        request<{ session: unknown }>(
          "DELETE",
          `/api/v1/groups/${groupId}/open-play/${sessionId}/players/${playerId}`,
        ),
      addGuest: (
        groupId: string,
        sessionId: string,
        input: { name: string; gender: PlayerGender; initialRating?: number },
      ) =>
        request<{ session: unknown; guest: PlayerRecord }>(
          "POST",
          `/api/v1/groups/${groupId}/open-play/${sessionId}/guests`,
          input,
        ),
      changeDate: (groupId: string, sessionId: string, startedAt: string) =>
        request<{ session: SessionRecord }>(
          "PATCH",
          `/api/v1/groups/${groupId}/open-play/${sessionId}`,
          { startedAt },
        ),
      submitGame: (
        groupId: string,
        sessionId: string,
        input: {
          team1PlayerIds: readonly string[];
          team2PlayerIds: readonly string[];
          team1Score: number;
          team2Score: number;
          courtNumber?: number;
          repeatWindowMs?: number;
        },
        reqOptions?: RequestOptions,
      ) =>
        request<{ session: unknown; match: unknown }>(
          "POST",
          `/api/v1/groups/${groupId}/open-play/${sessionId}/games`,
          input,
          reqOptions,
        ),
      updateGame: (
        groupId: string,
        sessionId: string,
        matchId: string,
        input: {
          team1PlayerIds: readonly string[];
          team2PlayerIds: readonly string[];
          team1Score: number;
          team2Score: number;
          expectedVersion?: number;
        },
      ) =>
        request<{ session: unknown; match: unknown }>(
          "PATCH",
          `/api/v1/groups/${groupId}/open-play/${sessionId}/games/${matchId}`,
          input,
        ),
      deleteGame: (groupId: string, sessionId: string, matchId: string) =>
        request<{ session: unknown; id: string }>(
          "DELETE",
          `/api/v1/groups/${groupId}/open-play/${sessionId}/games/${matchId}`,
        ),
      end: (groupId: string, sessionId: string) =>
        request<{ session: unknown }>(
          "POST",
          `/api/v1/groups/${groupId}/open-play/${sessionId}/end`,
        ),
    },

    tournaments: {
      list: (groupId: string) =>
        request<{ tournaments: readonly ApiTournament[] }>(
          "GET",
          `/api/v1/groups/${groupId}/tournaments`,
        ),
      get: (groupId: string, tournamentId: string) =>
        request<TournamentDetailResponse>("GET", tournamentPath(groupId, tournamentId)),
      create: (
        groupId: string,
        input: {
          name: string;
          divisions: readonly TournamentDivision[];
          playerIds: readonly string[];
          playerGenders?: Readonly<Record<string, PlayerGender | null>>;
        },
      ) => request<TournamentResponse>("POST", `/api/v1/groups/${groupId}/tournaments`, input),
      createTeam: (
        groupId: string,
        input: {
          name: string;
          teams: readonly {
            name: string;
            color: string;
            pairPlayerIds: readonly (readonly [string, string])[];
            soloPlayerIds: readonly string[];
          }[];
          scoringType?: "games_won" | "points_diff";
        },
      ) =>
        request<TournamentResponse>("POST", `/api/v1/groups/${groupId}/tournaments`, {
          ...input,
          format: "team_dual",
        }),
      rename: (groupId: string, tournamentId: string, name: string) =>
        request<TournamentResponse>("PATCH", tournamentPath(groupId, tournamentId), { name }),
      setStatus: (groupId: string, tournamentId: string, status: TournamentStatus) =>
        request<TournamentResponse>("PATCH", tournamentPath(groupId, tournamentId), { status }),
      delete: (groupId: string, tournamentId: string) =>
        request<{ deleted: true }>("DELETE", tournamentPath(groupId, tournamentId)),
      recordMatch: (
        groupId: string,
        tournamentId: string,
        matchId: string,
        input: {
          division: TournamentDivision;
          winnerId: string | null;
          score1?: number | null;
          score2?: number | null;
        },
      ) =>
        request<TournamentResponse>(
          "PATCH",
          `${tournamentPath(groupId, tournamentId)}/matches/${matchId}`,
          input,
        ),
      editSlot: (
        groupId: string,
        tournamentId: string,
        matchId: string,
        input: { division: TournamentDivision; slot: 1 | 2; newParticipantId: string | null },
      ) =>
        request<TournamentResponse>(
          "PATCH",
          `${tournamentPath(groupId, tournamentId)}/matches/${matchId}/slot`,
          input,
        ),
      swapSlots: (
        groupId: string,
        tournamentId: string,
        input: {
          division: TournamentDivision;
          match1Id: string;
          slot1: 1 | 2;
          match2Id: string;
          slot2: 1 | 2;
        },
      ) =>
        request<TournamentResponse>(
          "POST",
          `${tournamentPath(groupId, tournamentId)}/matches/swap`,
          input,
        ),
      reshuffleDivision: (groupId: string, tournamentId: string, division: TournamentDivision) =>
        request<TournamentResponse>(
          "POST",
          `${tournamentPath(groupId, tournamentId)}/divisions/${division}/reshuffle`,
        ),
      addLine: (
        groupId: string,
        tournamentId: string,
        input: {
          name: string;
          type: "doubles" | "singles";
          team1PlayerIds: readonly string[];
          team2PlayerIds: readonly string[];
        },
      ) =>
        request<TournamentResponse>(
          "POST",
          `${tournamentPath(groupId, tournamentId)}/lines`,
          input,
        ),
      updateLine: (
        groupId: string,
        tournamentId: string,
        lineId: string,
        input: {
          team1Score: number | null;
          team2Score: number | null;
          team1PlayerIds?: readonly string[];
          team2PlayerIds?: readonly string[];
        },
      ) =>
        request<TournamentResponse>(
          "PATCH",
          `${tournamentPath(groupId, tournamentId)}/lines/${lineId}`,
          input,
        ),
    },

    polls: {
      list: (groupId: string) =>
        request<{ polls: readonly PollSummaryItem[] }>(
          "GET",
          `/api/v1/groups/${groupId}/polls`,
        ),
      create: (
        groupId: string,
        input: {
          pollType: "vote" | "open_signup";
          title?: string | null;
          playAt: string;
          votingDeadline?: string;
          publish?: boolean;
          audienceMode?: "all_group" | "selected";
          audienceAccountIds?: readonly string[];
          options: readonly { courtName: string; address?: string | null; playAt?: string | null }[];
        },
      ) =>
        request<{ poll: SerializedPollDetail }>(
          "POST",
          `/api/v1/groups/${groupId}/polls`,
          input,
        ),
      get: (groupId: string, pollId: string) =>
        request<{ poll: SerializedPollDetail }>(
          "GET",
          `/api/v1/groups/${groupId}/polls/${pollId}`,
        ),
      vote: (
        groupId: string,
        pollId: string,
        input: { optionIds: readonly string[]; cantMakeIt: boolean },
      ) =>
        request<{ poll: SerializedPollDetail }>(
          "POST",
          `/api/v1/groups/${groupId}/polls/${pollId}/vote`,
          input,
        ),
      confirm: (
        groupId: string,
        pollId: string,
        input: { optionId: string; playAt?: string },
      ) =>
        request<{ poll: SerializedPollDetail }>(
          "POST",
          `/api/v1/groups/${groupId}/polls/${pollId}/confirm`,
          input,
        ),
      delete: (groupId: string, pollId: string) =>
        request<{ deleted: true }>(
          "DELETE",
          `/api/v1/groups/${groupId}/polls/${pollId}`,
        ),
    },

    push: {
      registerToken: (
        input: { token: string; deviceId: string; deviceLabel?: string | null },
        reqOptions?: RequestOptions,
      ) => request<{ registered: true }>("PUT", "/api/v1/push/tokens", input, reqOptions),
      removeToken: (token: string, reqOptions?: RequestOptions) =>
        request<{ removed: boolean }>("DELETE", "/api/v1/push/tokens", { token }, reqOptions),
      getPreferences: (scope: PollAlertScope = {}) =>
        request<ScopedPollAlertPreferences>("GET", `/api/v1/push/preferences${pollAlertScopeQuery(scope)}`),
      savePreferences: (preferences: PollAlertPreferences, scope: PollAlertScope = {}) =>
        request<ScopedPollAlertPreferences>("PUT", "/api/v1/push/preferences", { ...preferences, ...scope }),
      resetPreferences: (scope: PollAlertScope) =>
        request<ScopedPollAlertPreferences>("DELETE", `/api/v1/push/preferences${pollAlertScopeQuery(scope)}`),
    },

    training: {
      summary: () => request<TrainingSummaryResponse>("GET", "/api/v1/training"),
      addPlanDrill: (input: {
        challengeId: string;
        weekOverride?: { year: number; weekNumber: number };
      }) =>
        request<{ planId: string; alreadyPresent: boolean }>(
          "POST",
          "/api/v1/training/plan/drills",
          input,
        ),
      removePlanDrill: (input: {
        challengeId: string;
        weekOverride?: { year: number; weekNumber: number };
      }) =>
        request<{ planId: string; removed: boolean }>(
          "DELETE",
          "/api/v1/training/plan/drills",
          input,
        ),
      recordResult: (input: {
        challengeId: string;
        groupId?: string | null;
        planItemId?: string | null;
        scorePrimary: number;
        scoreSecondary?: number;
        completed?: boolean;
        notes?: string | null;
        practiceDate?: string;
      }) =>
        request<{
          resultId: string;
          metricValue: number;
          isPersonalBest: boolean;
          pointsEarned: number;
          metTargetBenchmark: boolean;
        }>("POST", "/api/v1/training/results", {
          completed: true,
          participantPlayerIds: [],
          ...input,
        }),
    },

    players: {
      discover: (query = "") =>
        request<{
          players: readonly {
            readonly id: string;
            readonly username: string;
            readonly name: string;
            readonly gender: PlayerGender | null;
            readonly dupr: string | null;
            readonly ratingBand: number;
          }[];
        }>("GET", `/api/v1/players/discover?q=${encodeURIComponent(query)}`),
      getByUsername: (username: string) =>
        request<PublicPlayerProfileResponse>(
          "GET",
          `/api/v1/players/${encodeURIComponent(username.replace(/^@/, ""))}`,
        ),
    },
  };
}

export type RellyApiClient = ReturnType<typeof createRellyApiClient>;
