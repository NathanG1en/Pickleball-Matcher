import {
  type CourtPollDetails,
  type CourtPollOptionRecord,
  type CourtPollRecord,
  type CourtPollType,
  type PollActivityNotificationType,
  type PollNotificationDeliveryRecord,
  type PollNotificationDeliveryStatus,
  type PollNotificationEventRecord,
  type PollNotificationEventType,
  type PollNotificationPreferences,
  type PushSubscriptionRecord,
  type SavedGroupCourt,
  type ScopedPollNotificationPreferences,
} from "./types";

export interface CreatePollParams {
  readonly groupId: string;
  readonly createdByAccountId: string;
  readonly pollType?: CourtPollType;
  readonly title: string | null;
  readonly playAt: Date;
  readonly votingDeadline: Date;
  readonly options: readonly {
    courtName: string;
    address?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    mapUrl?: string | null;
    playAt?: Date | null;
  }[];
  readonly audienceAccountIds: readonly string[];
}

export interface PublishPollResult {
  readonly poll: CourtPollRecord;
  readonly event: PollNotificationEventRecord;
  readonly reusedExistingEvent: boolean;
}

export interface ConfirmPollResult {
  readonly poll: CourtPollRecord;
  readonly confirmedOption: CourtPollOptionRecord;
  readonly event: PollNotificationEventRecord | null;
  readonly reusedExistingEvent: boolean;
}

export interface UpsertPushSubscriptionParams {
  readonly accountId: string;
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
  readonly userAgent?: string | null;
  readonly deviceLabel?: string | null;
}

export interface SaveExpoPushTokenParams {
  readonly accountId: string;
  readonly token: string;
  /** One app install. A new token for it replaces the old one. */
  readonly deviceId: string;
  readonly deviceLabel?: string | null;
  readonly userAgent?: string | null;
}

/** Polls, their options, time suggestions and responses, and the publish and confirm events. */
export interface PollRepository {
  createPoll(params: CreatePollParams, now?: Date): Promise<CourtPollDetails>;
  deletePoll(pollId: string): Promise<boolean>;
  addPollOption(params: {
    pollId: string;
    courtName: string;
    address?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    mapUrl?: string | null;
    playAt?: Date | null;
    now?: Date;
  }): Promise<CourtPollDetails>;
  addTimeSuggestion(params: {
    pollId: string;
    proposedPlayAt: Date;
    suggestedByAccountId: string;
    now?: Date;
  }): Promise<CourtPollDetails>;
  toggleTimeSuggestionVote(params: {
    pollId: string;
    suggestionId: string;
    accountId: string;
    now?: Date;
  }): Promise<CourtPollDetails>;
  deleteTimeSuggestion(params: {
    pollId: string;
    suggestionId: string;
    actorAccountId: string;
    now?: Date;
  }): Promise<CourtPollDetails>;
  listSavedGroupCourts(groupId: string): Promise<readonly SavedGroupCourt[]>;
  getPoll(pollId: string): Promise<CourtPollRecord | null>;
  getPollDetails(pollId: string, now?: Date): Promise<CourtPollDetails | null>;
  listGroupPolls(groupId: string, now?: Date): Promise<readonly CourtPollDetails[]>;
  isAccountInAudience(pollId: string, accountId: string): Promise<boolean>;
  publishPollAndEnsureEvent(params: {
    pollId: string;
    actorAccountId: string;
    title: string;
    body: string;
    url: string;
    now?: Date;
  }): Promise<PublishPollResult>;
  confirmPollAndEnsureEvent(params: {
    pollId: string;
    confirmedOptionId: string;
    actorAccountId: string;
    notify: boolean;
    playAt?: Date;
    buildNotification: (option: CourtPollOptionRecord, poll: CourtPollRecord) => {
      title: string;
      body: string;
      url: string;
    };
    now?: Date;
  }): Promise<ConfirmPollResult>;
  upsertResponse(params: {
    pollId: string;
    accountId: string;
    cantMakeIt: boolean;
    selectedOptionIds: readonly string[];
    now?: Date;
  }): Promise<CourtPollDetails>;
}

/** Push subscriptions, notification preferences and per-subscription deliveries. */
export interface PollNotificationRepository {
  upsertPushSubscription(params: UpsertPushSubscriptionParams, now?: Date): Promise<PushSubscriptionRecord>;
  /** Gives the device to this account: an account that had it before gets no more alerts on it. */
  saveExpoPushToken(params: SaveExpoPushTokenParams, now?: Date): Promise<PushSubscriptionRecord>;
  /** Removes one device by its endpoint or Expo token, or every browser when none is given. */
  deletePushSubscription(accountId: string, endpoint?: string): Promise<number>;
  deletePushSubscriptionByEndpoint(endpoint: string): Promise<void>;
  listPushSubscriptionsForAccount(accountId: string): Promise<readonly PushSubscriptionRecord[]>;
  listPushSubscriptionsForPollAudience(pollId: string): Promise<readonly PushSubscriptionRecord[]>;
  listPushSubscriptionsForPollActivity(
    pollId: string,
    activityType: PollActivityNotificationType,
    excludeAccountId: string,
  ): Promise<readonly PushSubscriptionRecord[]>;
  getNotificationPreferences(accountId: string): Promise<PollNotificationPreferences>;
  upsertNotificationPreferences(
    accountId: string,
    preferences: PollNotificationPreferences,
    now?: Date,
  ): Promise<PollNotificationPreferences>;
  getScopedNotificationPreferences(
    accountId: string,
    scope?: { groupId?: string; pollId?: string },
  ): Promise<ScopedPollNotificationPreferences>;
  upsertScopedNotificationPreferences(
    accountId: string,
    preferences: PollNotificationPreferences,
    scope?: { groupId?: string; pollId?: string },
    now?: Date,
  ): Promise<ScopedPollNotificationPreferences>;
  deleteScopedNotificationPreferences(
    accountId: string,
    scope: { groupId?: string; pollId?: string },
  ): Promise<ScopedPollNotificationPreferences>;
  getNotificationEvent(pollId: string, eventType: PollNotificationEventType): Promise<PollNotificationEventRecord | null>;
  ensureDeliveryRecord(params: {
    eventId: string;
    subscription: PushSubscriptionRecord;
    now?: Date;
  }): Promise<PollNotificationDeliveryRecord>;
  updateDeliveryRecord(params: {
    deliveryId: string;
    status: PollNotificationDeliveryStatus;
    httpStatus?: number | null;
    errorMessage?: string | null;
    sentAt?: Date | null;
    now?: Date;
  }): Promise<PollNotificationDeliveryRecord>;
  listDeliveriesForEvent(eventId: string): Promise<readonly PollNotificationDeliveryRecord[]>;
}

/** Everything the poll module stores (#290: split by area; the Postgres classes live beside it). */
export interface CourtPollRepository extends PollRepository, PollNotificationRepository {}
