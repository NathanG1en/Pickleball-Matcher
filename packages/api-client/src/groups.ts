import type { ChallengeTemplateRecord, GroupOrganizerPermissions, PlayerGender } from "@relly/core";
import type { LastPollDefaults } from "@relly/core/polls/defaults";
import type { PlaceSuggestion } from "@relly/core/polls/location";

/** Groups, rosters, polls and guest profiles (#354). `index.ts` adds these to the client. */

export type ApiRequest = <T>(method: string, path: string, body?: unknown, options?: { readonly signal?: AbortSignal }) => Promise<T>;

export type GroupRole = "host" | "organizer" | "member";

export interface DiscoverGroupItem {
  readonly id: string;
  readonly name: string;
  readonly playerCount: number;
  /** What the signed-in player is to the group; null when they could join it. */
  readonly role: GroupRole | null;
}

export interface RosterPlayerSummary {
  readonly id: string;
  readonly name: string;
  readonly username?: string | null;
  readonly gender?: PlayerGender | null;
  readonly accountId: string | null;
  /** Null when the player hides their rating from this viewer. */
  readonly rating: number | null;
  readonly dupr: string | null;
  readonly ratedGamesPlayed: number;
  readonly avatarColor?: string | null;
  readonly avatarIcon?: string | null;
  readonly pinned?: boolean;
  readonly isHost?: boolean;
  readonly isOrganizer?: boolean;
  readonly rank?: number | null;
  /** A guest's share link and edit details, for organizers only. */
  readonly guest?: {
    readonly guestAccountId: string | null;
    readonly shareToken: string | null;
    readonly initialRating: number;
    readonly initialRatingEdited: boolean;
  } | null;
}

export interface DashboardGame {
  readonly id: string;
  readonly courtNumber: number;
  readonly status: string;
  readonly team1Names: readonly string[];
  readonly team2Names: readonly string[];
  readonly team1Score: number | null;
  readonly team2Score: number | null;
  readonly firstServingTeam: 1 | 2 | null;
  readonly isViewerMatch: boolean;
}

export interface PastSessionSummary {
  readonly id: string;
  readonly name: string | null;
  readonly type: "structured" | "regular" | "open_play";
  readonly status: string;
  readonly courtCount: number;
  readonly currentRoundNumber: number;
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly totalGames: number;
  readonly playerCount: number;
  readonly topDuo: { readonly label: string; readonly wins: number; readonly losses: number } | null;
  readonly closestMatches: readonly { readonly id: string; readonly label: string; readonly score: string }[];
}

export interface GroupPlanItem {
  readonly id: string;
  readonly challengeId: string;
  readonly customGoalDescription?: string | null;
  readonly targetBenchmark?: number | null;
  readonly sortOrder: number;
  readonly challenge?: ChallengeTemplateRecord;
}

export interface GroupPlan {
  readonly plan: {
    readonly id: string;
    readonly year: number;
    readonly weekNumber: number;
    readonly title: string;
    readonly focusNotes?: string | null;
  };
  readonly items: readonly GroupPlanItem[];
}

export interface GroupWeeklyPlan extends GroupPlan {
  readonly completedChallengeIds: readonly string[];
  readonly lastResults: Readonly<
    Record<string, { readonly scorePrimary: number; readonly scoreSecondary: number | null; readonly metricValue: number; readonly dateLabel: string }>
  >;
}

/** What an organizer may change in the group's settings. */
export interface GroupSettingsAccess {
  readonly canEditName: boolean;
  readonly canEditPrivacy: boolean;
  readonly canManageOrganizers: boolean;
  readonly canManageMemberPermissions: boolean;
  readonly canDelete: boolean;
  readonly permissions: GroupOrganizerPermissions;
}

export interface GroupDashboardResponse {
  readonly group: { readonly id: string; readonly name: string; readonly isPublic: boolean; readonly createdAt: string };
  readonly viewer: { readonly accountId: string | null; readonly playerId: string | null; readonly isPartOfGroup: boolean };
  readonly permissions: {
    readonly isHost: boolean;
    readonly canOrganize: boolean;
    readonly canManageRoster: boolean;
    readonly canStartSession: boolean;
  };
  /** Null unless the viewer organizes the group. */
  readonly settings: GroupSettingsAccess | null;
  readonly liveSessionWarning: string | null;
  readonly activeSession: {
    readonly id: string;
    readonly name: string | null;
    readonly type: "structured" | "regular" | "open_play";
    readonly courtCount: number;
    readonly currentRoundNumber: number;
    readonly startedAt: string;
    readonly gamesInProgress: number;
    readonly games: readonly DashboardGame[];
  } | null;
  readonly roster: readonly RosterPlayerSummary[];
  /** The session that ended in the last 12 hours, if any. */
  readonly recentSessionId: string | null;
  readonly recentSessions: readonly PastSessionSummary[];
  readonly weeklyPlan: GroupWeeklyPlan | null;
}

export interface GroupInviteResponse {
  readonly group: { readonly id: string; readonly name: string; readonly isPublic: boolean; readonly playerCount: number };
  readonly account: { readonly name: string; readonly username: string } | null;
  readonly role: "organizer" | "member" | null;
}

export interface AccountSearchResult {
  readonly accountId: string;
  readonly username: string;
  readonly name: string;
  readonly rating: number | null;
  readonly isRestricted: boolean;
  readonly alreadyInGroup: boolean;
}

export interface SharedGuest {
  readonly guestAccountId: string;
  readonly name: string;
  readonly gender?: PlayerGender | null;
  readonly initialRating: number;
  readonly rating: number;
  readonly ratedGamesPlayed: number;
  readonly sourceGroupId: string;
  readonly sourceGroupName: string;
}

export interface ResolvedImportAccount {
  readonly username: string;
  readonly accountId: string;
  readonly name: string;
  readonly rating?: number;
  readonly gender?: PlayerGender | null;
  readonly alreadyInGroup: boolean;
  readonly isRestricted: boolean;
}

export interface ImportableGroup {
  readonly id: string;
  readonly name: string;
  readonly playerCount: number;
}

export interface ImportableGroupPlayer {
  readonly sourcePlayerId: string;
  readonly accountId: string | null;
  readonly guestAccountId?: string | null;
  readonly username: string | null;
  readonly name: string;
  readonly gender: PlayerGender | null;
  readonly rating: number | null;
  readonly isRestricted: boolean;
  readonly alreadyInGroup: boolean;
}

export type ImportEntryInput =
  | { readonly kind: "account"; readonly accountId: string }
  | { readonly kind: "guest_account"; readonly guestAccountId: string }
  | { readonly kind: "guest"; readonly name: string; readonly gender?: PlayerGender | null; readonly initialRating: number };

export type AddPlayerInput =
  | { readonly accountId: string }
  | { readonly guestAccountId: string; readonly shareToken?: string }
  | { readonly name: string; readonly gender?: PlayerGender | null; readonly initialRating?: number };

export interface UpdatePlayerInput {
  readonly pinned?: boolean;
  readonly organizerAction?: "promote" | "demote";
  /** Guests only. */
  readonly name?: string;
  readonly gender?: PlayerGender;
  readonly initialRating?: number;
  readonly confirmInitialRating?: number;
}

export interface WeeklyPlanInput {
  readonly year: number;
  readonly weekNumber: number;
  readonly title: string;
  readonly focusNotes: string | null;
  readonly challengeIds: readonly string[];
  readonly customGoals?: Readonly<Record<string, string>>;
  readonly targetBenchmarks?: Readonly<Record<string, string>>;
}

export interface GuestProfileResponse {
  readonly guest: {
    readonly guestAccountId: string;
    readonly shareToken: string;
    readonly name: string;
    readonly gender: PlayerGender | null;
    readonly dupr: string;
    readonly skillTier: string;
    readonly groupCount: number;
  };
  readonly stats: { readonly sessionCount: number; readonly wins: number; readonly losses: number; readonly winRatePercent: number };
  readonly viewerUsername: string | null;
  readonly canShare: boolean;
  readonly sharedGroups: readonly { readonly id: string; readonly name: string }[];
  readonly organizableGroups: readonly { readonly id: string; readonly name: string }[];
}

export interface PollVoter {
  readonly accountId: string;
  readonly name: string;
  readonly avatarColor: string | null;
  readonly avatarIcon?: string | null;
}

export interface SerializedPollOptionItem {
  readonly id: string;
  readonly courtName: string;
  readonly address: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly mapUrl: string | null;
  readonly playAt: string | null;
  readonly voteCount: number;
  readonly voters: readonly PollVoter[];
}

export interface PollTimeSuggestion {
  readonly id: string;
  readonly proposedPlayAt: string;
  readonly suggestedByName: string;
  readonly voteCount: number;
  readonly votedByMe: boolean;
  readonly suggestedByMe: boolean;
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
  readonly createdAt: string;
  readonly votingOpen: boolean;
  readonly totalResponded: number;
  readonly audienceCount: number;
  readonly viewerOptionIds: readonly string[];
  readonly viewerHasResponded: boolean;
  readonly viewerCantMakeIt: boolean;
  readonly cantMakeItCount: number;
  readonly cantMakeItVoters: readonly PollVoter[];
  readonly options: readonly SerializedPollOptionItem[];
  readonly timeSuggestions: readonly PollTimeSuggestion[];
  /** Only `polls.get` answers these. */
  readonly canConfirm?: boolean;
  readonly canDelete?: boolean;
}

export type PollSummaryItem = SerializedPollDetail;

export interface SavedCourt {
  readonly courtName: string;
  readonly address: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
}

export interface PollDetailResponse {
  readonly poll: SerializedPollDetail;
  readonly groupName: string;
  /** Whether the poll asks this player; an organizer may open it without being asked. */
  readonly inAudience: boolean;
  readonly savedCourts: readonly SavedCourt[];
  readonly viewer: PollVoter;
}

export interface PollDefaultsResponse {
  readonly groupName: string;
  readonly viewerAccountId: string;
  /** Members who don't organize the group can only post an open signup. */
  readonly canCreateVote: boolean;
  readonly members: readonly { readonly accountId: string; readonly name: string; readonly username: string | null }[];
  readonly savedCourts: readonly SavedCourt[];
  readonly lastPoll: LastPollDefaults | null;
}

export interface PollNotificationSummary {
  readonly pushConfigured: boolean;
  readonly targetedSubscriptions: number;
  readonly sentCount: number;
  readonly alreadySentCount: number;
  readonly failedCount: number;
  readonly expiredPrunedCount: number;
}

interface PollUpdate {
  readonly poll: SerializedPollDetail;
}
interface PollUpdateWithNotification extends PollUpdate {
  readonly notification: PollNotificationSummary | null;
}

export interface PollOptionInput {
  readonly courtName: string;
  readonly address?: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
  readonly playAt?: string;
}

export interface CreatePollInput {
  readonly pollType: "vote" | "open_signup";
  readonly title?: string | null;
  readonly playAt?: string;
  readonly votingDeadline?: string;
  readonly options: readonly PollOptionInput[];
  readonly audienceAccountIds?: readonly string[];
  readonly publishImmediately: boolean;
  readonly timeZone?: string;
}

export interface CourtWeatherForecast {
  readonly tempF: number;
  readonly precipProbability: number;
  readonly windMph: number;
  readonly condition: "clear" | "partly_cloudy" | "cloudy" | "fog" | "rain" | "storm" | "snow";
}

export interface WeatherLookup {
  readonly key: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly playAt: string;
}

const id = encodeURIComponent;

export function groupsApi(request: ApiRequest) {
  const group = (groupId: string) => `/api/v1/groups/${id(groupId)}`;
  const player = (groupId: string, playerId: string) => `${group(groupId)}/players/${id(playerId)}`;
  const session = (groupId: string, sessionId: string) => `${group(groupId)}/sessions/${id(sessionId)}`;
  return {
    discover: (query = "") => request<{ groups: readonly DiscoverGroupItem[] }>("GET", `/api/v1/groups/discover?q=${id(query)}`),
    get: (groupId: string) => request<GroupDashboardResponse>("GET", group(groupId)),
    update: (groupId: string, input: { name?: string; isPublic?: boolean; permissions?: GroupOrganizerPermissions }) =>
      request<{ updated: true }>("PATCH", group(groupId), input),
    delete: (groupId: string, confirmationName: string) =>
      request<{ deleted: true }>("DELETE", group(groupId), { confirmationName }),
    leave: (groupId: string) => request<{ left: true }>("POST", `${group(groupId)}/leave`),
    invite: (groupId: string) => request<GroupInviteResponse>("GET", `${group(groupId)}/invite`),
    acceptInvite: (groupId: string) => request<{ joined: true; groupId: string }>("POST", `${group(groupId)}/invite`),
    updateOrganizers: (groupId: string, input: { addAccountIds: readonly string[]; removeAccountIds: readonly string[] }) =>
      request<{ updated: true }>("PATCH", `${group(groupId)}/organizers`, input),
    transferHost: (groupId: string, input: { playerId: string; confirmationName: string }) =>
      request<{ transferred: true }>("POST", `${group(groupId)}/host`, input),

    addPlayer: (groupId: string, input: AddPlayerInput) =>
      request<{ player: RosterPlayerSummary }>("POST", `${group(groupId)}/players`, input),
    updatePlayer: (groupId: string, playerId: string, input: UpdatePlayerInput) =>
      request<{ updated: true }>("PATCH", player(groupId, playerId), input),
    /** Without a query, suggests players who aren't in the group. */
    searchAccounts: (groupId: string, query = "", signal?: AbortSignal) =>
      request<{ players: readonly AccountSearchResult[] }>("GET", `${group(groupId)}/players/search?q=${id(query)}`, undefined, { signal }),
    sharedGuests: (groupId: string) => request<{ guests: readonly SharedGuest[] }>("GET", `${group(groupId)}/players/shared-guests`),
    linkGuest: (
      groupId: string,
      playerId: string,
      input: { targetAccountId: string } | { targetGuestAccountId: string; startingRatingSource?: "source" | "target" },
    ) => request<{ playerId: string }>("POST", `${player(groupId, playerId)}/link`, input),
    mergeGuests: (groupId: string, playerId: string, input: { sourcePlayerIds: readonly string[]; mergedName: string }) =>
      request<{ playerId: string }>("POST", `${player(groupId, playerId)}/merge`, input),
    resolveImportUsernames: (groupId: string, usernames: readonly string[]) =>
      request<{ accounts: Readonly<Record<string, ResolvedImportAccount | null>> }>("POST", `${group(groupId)}/players/import/usernames`, { usernames }),
    importableGroups: (groupId: string) =>
      request<{ groups: readonly ImportableGroup[] }>("GET", `${group(groupId)}/players/import`),
    importableGroupPlayers: (groupId: string, sourceGroupId: string) =>
      request<{ players: readonly ImportableGroupPlayer[] }>("GET", `${group(groupId)}/players/import?sourceGroupId=${id(sourceGroupId)}`),
    importPlayers: (groupId: string, entries: readonly ImportEntryInput[], sessionId?: string) =>
      request<{ addedCount: number; skippedCount: number; errors: readonly string[] }>("POST", `${group(groupId)}/players/import`, { entries, sessionId }),

    updateSession: (groupId: string, sessionId: string, input: { name?: string; startedAt?: string }) =>
      request<{ updated: true }>("PATCH", `${session(groupId, sessionId)}/settings`, input),
    deleteSession: (groupId: string, sessionId: string) =>
      request<{ deleted: true }>("DELETE", `${session(groupId, sessionId)}/settings`),
    duplicateSession: (groupId: string, sessionId: string) =>
      request<{ session: { id: string; type: string } }>("POST", `${session(groupId, sessionId)}/duplicate`),

    planEditor: (groupId: string) =>
      request<{
        groupName: string;
        year: number;
        weekNumber: number;
        drills: readonly ChallengeTemplateRecord[];
        existingPlan: GroupPlan | null;
      }>("GET", `${group(groupId)}/training-plan`),
    publishPlan: (groupId: string, input: WeeklyPlanInput) =>
      request<{ planId: string }>("POST", `${group(groupId)}/training-plan`, input),
  };
}

export function guestsApi(request: ApiRequest) {
  return {
    get: (shareToken: string) => request<GuestProfileResponse>("GET", `/api/v1/guests/${id(shareToken)}`),
    claim: (shareToken: string) =>
      request<{ username: string; mergedGroupCount: number }>("POST", `/api/v1/guests/${id(shareToken)}/claim`),
  };
}

export function pollsApi(request: ApiRequest) {
  const polls = (groupId: string) => `/api/v1/groups/${id(groupId)}/polls`;
  const poll = (groupId: string, pollId: string) => `${polls(groupId)}/${id(pollId)}`;
  return {
    list: (groupId: string) =>
      request<{ polls: readonly PollSummaryItem[]; activePollIds: readonly string[] }>("GET", polls(groupId)),
    defaults: (groupId: string) => request<PollDefaultsResponse>("GET", `${polls(groupId)}/defaults`),
    create: (groupId: string, input: CreatePollInput) => request<PollUpdateWithNotification>("POST", polls(groupId), input),
    get: (groupId: string, pollId: string) => request<PollDetailResponse>("GET", poll(groupId, pollId)),
    vote: (groupId: string, pollId: string, input: { selectedOptionIds: readonly string[]; cantMakeIt: boolean }) =>
      request<PollUpdate>("POST", `${poll(groupId, pollId)}/vote`, input),
    confirm: (
      groupId: string,
      pollId: string,
      input: { confirmedOptionId: string; notify: boolean; playAt?: string; timeZone?: string },
    ) => request<PollUpdateWithNotification>("POST", `${poll(groupId, pollId)}/confirm`, input),
    publish: (groupId: string, pollId: string, timeZone?: string) =>
      request<PollUpdateWithNotification>("POST", `${poll(groupId, pollId)}/publish`, { timeZone }),
    addOption: (groupId: string, pollId: string, input: PollOptionInput) =>
      request<PollUpdate>("POST", `${poll(groupId, pollId)}/options`, input),
    suggestTime: (groupId: string, pollId: string, input: { playAt: string; timeZone?: string }) =>
      request<PollUpdate>("POST", `${poll(groupId, pollId)}/times`, input),
    toggleTimeVote: (groupId: string, pollId: string, suggestionId: string) =>
      request<PollUpdate>("POST", `${poll(groupId, pollId)}/times/${id(suggestionId)}/vote`),
    removeTime: (groupId: string, pollId: string, suggestionId: string) =>
      request<PollUpdate>("DELETE", `${poll(groupId, pollId)}/times/${id(suggestionId)}`),
    delete: (groupId: string, pollId: string) => request<{ deleted: true }>("DELETE", poll(groupId, pollId)),
  };
}

export function placesApi(request: ApiRequest) {
  return {
    search: (query: string, near?: { latitude: number; longitude: number } | null, signal?: AbortSignal) =>
      request<{ suggestions: readonly PlaceSuggestion[] }>(
        "GET",
        `/api/v1/places?q=${id(query)}${near ? `&lat=${near.latitude.toFixed(4)}&lon=${near.longitude.toFixed(4)}` : ""}`,
        undefined,
        { signal },
      ),
    weather: (requests: readonly WeatherLookup[]) =>
      request<{ forecasts: Readonly<Record<string, CourtWeatherForecast | null>> }>("POST", "/api/v1/weather", { requests }),
  };
}
