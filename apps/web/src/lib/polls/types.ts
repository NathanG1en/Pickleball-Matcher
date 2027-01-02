export type CourtPollStatus = "draft" | "published" | "confirmed";

export type CourtPollType = "vote" | "open_signup";

export type PollNotificationEventType = "poll_published" | "poll_confirmed";

export type PollActivityNotificationType =
  | "new_court_proposal"
  | "poll_vote"
  | "new_time_proposal";

export interface PollNotificationPreferences {
  readonly notifyNewCourtProposals: boolean;
  readonly notifyPollVotes: boolean;
  readonly notifyNewTimeProposals: boolean;
}

export type PollNotificationPreferenceSource = "poll" | "group" | "global" | "default";

export interface ScopedPollNotificationPreferences {
  readonly preferences: PollNotificationPreferences;
  readonly source: PollNotificationPreferenceSource;
  readonly hasOverride: boolean;
}

export const DEFAULT_POLL_NOTIFICATION_PREFERENCES: PollNotificationPreferences = {
  notifyNewCourtProposals: true,
  notifyPollVotes: false,
  notifyNewTimeProposals: true,
};

export type PollNotificationDeliveryStatus = "pending" | "sent" | "failed" | "expired";

export interface CourtPollRecord {
  readonly id: string;
  readonly groupId: string;
  readonly createdByAccountId: string;
  readonly pollType: CourtPollType;
  readonly title: string | null;
  readonly playAt: Date;
  readonly votingDeadline: Date;
  readonly status: CourtPollStatus;
  readonly publishedAt: Date | null;
  readonly confirmedOptionId: string | null;
  readonly confirmedAt: Date | null;
  readonly confirmedByAccountId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CourtPollOptionRecord {
  readonly id: string;
  readonly pollId: string;
  readonly courtName: string;
  readonly address: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly mapUrl: string | null;
  readonly playAt: Date | null;
  readonly sortOrder: number;
  readonly createdAt: Date;
}

export interface SavedGroupCourt {
  readonly courtName: string;
  readonly address: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly mapUrl: string | null;
}

export interface CourtPollAudienceMember {
  readonly pollId: string;
  readonly accountId: string;
  readonly addedAt: Date;
  readonly name?: string;
  readonly username?: string;
  readonly avatarColor?: string | null;
  readonly avatarIcon?: string | null;
}

export interface CourtPollResponseRecord {
  readonly id: string;
  readonly pollId: string;
  readonly accountId: string;
  readonly cantMakeIt: boolean;
  readonly selectedOptionIds: readonly string[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly playerName?: string;
  readonly playerUsername?: string;
  readonly playerAvatarColor?: string | null;
  readonly playerAvatarIcon?: string | null;
}

export interface CourtPollVoter {
  readonly accountId: string;
  readonly name: string;
  readonly avatarColor: string | null;
  readonly avatarIcon: string | null;
}

/** "web" is a browser subscription; "expo" is the mobile app (#354). */
export type PushSubscriptionTransport = "web" | "expo";

export interface PushSubscriptionRecord {
  readonly id: string;
  readonly accountId: string;
  readonly transport: PushSubscriptionTransport;
  /** The push service address, or the Expo push token for the mobile app. */
  readonly endpoint: string;
  /** Browser keys. Empty for the mobile app. */
  readonly p256dh: string;
  readonly auth: string;
  readonly userAgent: string | null;
  readonly deviceLabel: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly lastSeenAt: Date;
}

export interface PollNotificationEventRecord {
  readonly id: string;
  readonly pollId: string;
  readonly eventType: PollNotificationEventType;
  readonly title: string;
  readonly body: string;
  readonly url: string;
  readonly createdByAccountId: string;
  readonly createdAt: Date;
}

export interface PollNotificationDeliveryRecord {
  readonly id: string;
  readonly eventId: string;
  readonly subscriptionId: string | null;
  readonly accountId: string;
  readonly endpoint: string;
  readonly status: PollNotificationDeliveryStatus;
  readonly httpStatus: number | null;
  readonly errorMessage: string | null;
  readonly attempts: number;
  readonly sentAt: Date | null;
  readonly updatedAt: Date;
}

export interface CourtPollOptionSummary extends CourtPollOptionRecord {
  readonly voteCount: number;
  readonly voterNames: readonly string[];
  readonly voters: readonly CourtPollVoter[];
}

export interface CourtPollTimeSuggestionSummary {
  readonly id: string;
  readonly pollId: string;
  readonly proposedPlayAt: Date;
  readonly suggestedByAccountId: string;
  readonly suggestedByName: string;
  readonly voteCount: number;
  readonly voterAccountIds: readonly string[];
  readonly voterNames: readonly string[];
  readonly createdAt: Date;
}

export interface CourtPollDetails {
  readonly poll: CourtPollRecord;
  readonly options: readonly CourtPollOptionSummary[];
  readonly timeSuggestions: readonly CourtPollTimeSuggestionSummary[];
  readonly audience: readonly CourtPollAudienceMember[];
  readonly responses: readonly CourtPollResponseRecord[];
  readonly cantMakeItCount: number;
  readonly cantMakeItNames: readonly string[];
  readonly cantMakeItVoters: readonly CourtPollVoter[];
  readonly totalResponded: number;
  readonly isVotingOpen: boolean;
}

export interface NotificationDispatchSummary {
  readonly eventId: string;
  readonly eventType: PollNotificationEventType;
  readonly reusedExistingEvent: boolean;
  readonly targetedSubscriptions: number;
  readonly sentCount: number;
  readonly alreadySentCount: number;
  readonly failedCount: number;
  readonly expiredPrunedCount: number;
  readonly pushConfigured: boolean;
}

export interface SerializedCourtPollDetails {
  readonly poll: {
    readonly id: string;
    readonly groupId: string;
    readonly createdByAccountId: string;
    readonly pollType: CourtPollType;
    readonly title: string | null;
    readonly playAt: string;
    readonly votingDeadline: string;
    readonly status: CourtPollStatus;
    readonly publishedAt: string | null;
    readonly confirmedOptionId: string | null;
    readonly confirmedAt: string | null;
    readonly confirmedByAccountId: string | null;
    readonly createdAt: string;
    readonly updatedAt: string;
  };
  readonly options: readonly {
    readonly id: string;
    readonly pollId: string;
    readonly courtName: string;
    readonly address: string | null;
    readonly latitude: number | null;
    readonly longitude: number | null;
    readonly mapUrl: string | null;
    readonly playAt: string | null;
    readonly sortOrder: number;
    readonly voteCount: number;
    readonly voterNames: readonly string[];
    readonly voters: readonly CourtPollVoter[];
  }[];
  readonly timeSuggestions: readonly {
    readonly id: string;
    readonly pollId: string;
    readonly proposedPlayAt: string;
    readonly suggestedByAccountId: string;
    readonly suggestedByName: string;
    readonly voteCount: number;
    readonly voterNames: readonly string[];
    readonly votedByMe: boolean;
    readonly suggestedByMe: boolean;
  }[];
  readonly audienceCount: number;
  readonly cantMakeItCount: number;
  readonly cantMakeItNames: readonly string[];
  readonly cantMakeItVoters: readonly CourtPollVoter[];
  readonly totalResponded: number;
  readonly isVotingOpen: boolean;
  readonly myResponse: {
    readonly cantMakeIt: boolean;
    readonly selectedOptionIds: readonly string[];
    readonly updatedAt: string;
  } | null;
}
