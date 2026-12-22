import { AppError } from "@/lib/errors/app-error";
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import {
  DEFAULT_POLL_NOTIFICATION_PREFERENCES,
  type CourtPollAudienceMember,
  type CourtPollDetails,
  type CourtPollOptionRecord,
  type CourtPollOptionSummary,
  type CourtPollRecord,
  type CourtPollResponseRecord,
  type CourtPollStatus,
  type CourtPollTimeSuggestionSummary,
  type CourtPollType,
  type CourtPollVoter,
  type PollActivityNotificationType,
  type PollNotificationDeliveryRecord,
  type PollNotificationDeliveryStatus,
  type PollNotificationEventRecord,
  type PollNotificationEventType,
  type PollNotificationPreferences,
  type PushSubscriptionRecord,
  type SavedGroupCourt,
  type ScopedPollNotificationPreferences,
  type SerializedCourtPollDetails,
} from "./types";

/** An expected poll failure; its message is shown to the player as-is (see app/actions/polls.ts). */
export class PollError extends AppError {
  constructor(message: string, status = 400) {
    super(message, status);
    this.name = "PollError";
  }
}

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

export interface CourtPollRepository {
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
  upsertPushSubscription(params: UpsertPushSubscriptionParams, now?: Date): Promise<PushSubscriptionRecord>;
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

export function isPollVotingOpen(poll: Pick<CourtPollRecord, "status" | "votingDeadline">, now: Date): boolean {
  return poll.status === "published" && now.getTime() < poll.votingDeadline.getTime();
}

export function buildPollDetails(
  poll: CourtPollRecord,
  rawOptions: readonly CourtPollOptionRecord[],
  audience: readonly CourtPollAudienceMember[],
  responses: readonly CourtPollResponseRecord[],
  now: Date,
  timeSuggestions: readonly CourtPollTimeSuggestionSummary[] = [],
): CourtPollDetails {
  const audienceMap = new Map<string, CourtPollAudienceMember>();
  for (const member of audience) {
    audienceMap.set(member.accountId, member);
  }

  const votesByOption = new Map<string, CourtPollVoter[]>();
  const cantMakeItVoters: CourtPollVoter[] = [];

  for (const response of responses) {
    const audienceMember = audienceMap.get(response.accountId);
    const voter: CourtPollVoter = {
      accountId: response.accountId,
      name: response.playerName ?? audienceMember?.name ?? response.accountId,
      avatarColor: response.playerAvatarColor ?? audienceMember?.avatarColor ?? null,
      avatarIcon: response.playerAvatarIcon ?? audienceMember?.avatarIcon ?? null,
    };
    if (response.cantMakeIt) {
      cantMakeItVoters.push(voter);
      continue;
    }
    for (const optionId of response.selectedOptionIds) {
      const list = votesByOption.get(optionId) ?? [];
      list.push(voter);
      votesByOption.set(optionId, list);
    }
  }

  const options: CourtPollOptionSummary[] = [...rawOptions]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
    .map((option) => {
      const voters = votesByOption.get(option.id) ?? [];
      return {
        ...option,
        voteCount: voters.length,
        voterNames: voters.map((v) => v.name),
        voters,
      };
    });

  return {
    poll,
    options,
    timeSuggestions,
    audience,
    responses,
    cantMakeItCount: cantMakeItVoters.length,
    cantMakeItNames: cantMakeItVoters.map((v) => v.name),
    cantMakeItVoters,
    totalResponded: responses.length,
    isVotingOpen: isPollVotingOpen(poll, now),
  };
}

export function serializePollDetails(
  details: CourtPollDetails,
  viewerAccountId: string | null,
): SerializedCourtPollDetails {
  const myResponseRecord = viewerAccountId
    ? details.responses.find((r) => r.accountId === viewerAccountId) ?? null
    : null;

  return {
    poll: {
      id: details.poll.id,
      groupId: details.poll.groupId,
      createdByAccountId: details.poll.createdByAccountId,
      pollType: details.poll.pollType,
      title: details.poll.title,
      playAt: details.poll.playAt.toISOString(),
      votingDeadline: details.poll.votingDeadline.toISOString(),
      status: details.poll.status,
      publishedAt: details.poll.publishedAt?.toISOString() ?? null,
      confirmedOptionId: details.poll.confirmedOptionId,
      confirmedAt: details.poll.confirmedAt?.toISOString() ?? null,
      confirmedByAccountId: details.poll.confirmedByAccountId,
      createdAt: details.poll.createdAt.toISOString(),
      updatedAt: details.poll.updatedAt.toISOString(),
    },
    options: details.options.map((opt) => ({
      id: opt.id,
      pollId: opt.pollId,
      courtName: opt.courtName,
      address: opt.address,
      latitude: opt.latitude,
      longitude: opt.longitude,
      mapUrl: opt.mapUrl,
      playAt: opt.playAt?.toISOString() ?? null,
      sortOrder: opt.sortOrder,
      voteCount: opt.voteCount,
      voterNames: [...opt.voterNames],
      voters: opt.voters.map((v) => ({ ...v })),
    })),
    timeSuggestions: details.timeSuggestions.map((ts) => ({
      id: ts.id,
      pollId: ts.pollId,
      proposedPlayAt: ts.proposedPlayAt.toISOString(),
      suggestedByAccountId: ts.suggestedByAccountId,
      suggestedByName: ts.suggestedByName,
      voteCount: ts.voteCount,
      voterNames: [...ts.voterNames],
      votedByMe: Boolean(viewerAccountId && ts.voterAccountIds.includes(viewerAccountId)),
      suggestedByMe: Boolean(viewerAccountId && ts.suggestedByAccountId === viewerAccountId),
    })),
    audienceCount: details.audience.length,
    cantMakeItCount: details.cantMakeItCount,
    cantMakeItNames: [...details.cantMakeItNames],
    cantMakeItVoters: details.cantMakeItVoters.map((v) => ({ ...v })),
    totalResponded: details.totalResponded,
    isVotingOpen: details.isVotingOpen,
    myResponse: myResponseRecord
      ? {
          cantMakeIt: myResponseRecord.cantMakeIt,
          selectedOptionIds: [...myResponseRecord.selectedOptionIds],
          updatedAt: myResponseRecord.updatedAt.toISOString(),
        }
      : null,
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
}

function toDate(value: unknown): Date {
  return value instanceof Date ? value : new Date(String(value));
}

function toNullableDate(value: unknown): Date | null {
  return value ? toDate(value) : null;
}

function mapPollRow(row: Record<string, unknown>): CourtPollRecord {
  return {
    id: String(row.id),
    groupId: String(row.group_id),
    createdByAccountId: String(row.created_by_account_id),
    pollType: row.poll_type === "open_signup" ? "open_signup" : "vote",
    title: row.title ? String(row.title) : null,
    playAt: toDate(row.play_at),
    votingDeadline: toDate(row.voting_deadline),
    status: String(row.status) as CourtPollStatus,
    publishedAt: toNullableDate(row.published_at),
    confirmedOptionId: row.confirmed_option_id ? String(row.confirmed_option_id) : null,
    confirmedAt: toNullableDate(row.confirmed_at),
    confirmedByAccountId: row.confirmed_by_account_id ? String(row.confirmed_by_account_id) : null,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function mapOptionRow(row: Record<string, unknown>): CourtPollOptionRecord {
  return {
    id: String(row.id),
    pollId: String(row.poll_id),
    courtName: String(row.court_name),
    address: row.address ? String(row.address) : null,
    latitude: toNullableNumber(row.latitude),
    longitude: toNullableNumber(row.longitude),
    mapUrl: row.map_url ? String(row.map_url) : null,
    playAt: toNullableDate(row.play_at),
    sortOrder: Number(row.sort_order),
    createdAt: toDate(row.created_at),
  };
}

function mapSubscriptionRow(row: Record<string, unknown>): PushSubscriptionRecord {
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    endpoint: String(row.endpoint),
    p256dh: String(row.p256dh),
    auth: String(row.auth),
    userAgent: row.user_agent ? String(row.user_agent) : null,
    deviceLabel: row.device_label ? String(row.device_label) : null,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
    lastSeenAt: toDate(row.last_seen_at),
  };
}

function mapEventRow(row: Record<string, unknown>): PollNotificationEventRecord {
  return {
    id: String(row.id),
    pollId: String(row.poll_id),
    eventType: String(row.event_type) as PollNotificationEventType,
    title: String(row.title),
    body: String(row.body),
    url: String(row.url),
    createdByAccountId: String(row.created_by_account_id),
    createdAt: toDate(row.created_at),
  };
}

function mapDeliveryRow(row: Record<string, unknown>): PollNotificationDeliveryRecord {
  return {
    id: String(row.id),
    eventId: String(row.event_id),
    subscriptionId: row.subscription_id ? String(row.subscription_id) : null,
    accountId: String(row.account_id),
    endpoint: String(row.endpoint),
    status: String(row.status) as PollNotificationDeliveryStatus,
    httpStatus: row.http_status === null || row.http_status === undefined ? null : Number(row.http_status),
    errorMessage: row.error_message ? String(row.error_message) : null,
    attempts: Number(row.attempts),
    sentAt: toNullableDate(row.sent_at),
    updatedAt: toDate(row.updated_at),
  };
}

export class PostgresCourtPollRepository implements CourtPollRepository {
  constructor(private readonly sql: postgres.Sql) {}

  async createPoll(params: CreatePollParams, now = new Date()): Promise<CourtPollDetails> {
    const pollType: CourtPollType = params.pollType ?? "vote";
    const minOptions = pollType === "open_signup" ? 1 : 2;
    if (params.options.length < minOptions) {
      throw new PollError(
        pollType === "open_signup"
          ? "Add at least one court & time slot."
          : "Add at least two court options.",
        400,
      );
    }
    if (pollType === "vote" && params.votingDeadline.getTime() >= params.playAt.getTime()) {
      throw new PollError("Voting deadline must be before play starts.", 400);
    }
    const uniqueAudience = Array.from(new Set([...params.audienceAccountIds, params.createdByAccountId]));
    if (uniqueAudience.length === 0) {
      throw new PollError("Select at least one eligible player.", 400);
    }

    const pollId = makeId("poll");

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      await q`
        insert into court_polls (
          id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline, status, created_at, updated_at
        )
        values (
          ${pollId}, ${params.groupId}, ${params.createdByAccountId}, ${pollType}, ${params.title},
          ${params.playAt.toISOString()}, ${params.votingDeadline.toISOString()}, 'draft',
          ${now.toISOString()}, ${now.toISOString()}
        )
      `;

      for (let index = 0; index < params.options.length; index++) {
        const opt = params.options[index]!;
        const optPlayAtIso = opt.playAt ? opt.playAt.toISOString() : null;
        await q`
          insert into court_poll_options (id, poll_id, court_name, address, latitude, longitude, map_url, play_at, sort_order, created_at)
          values (
            ${makeId("popt")},
            ${pollId},
            ${opt.courtName},
            ${opt.address ?? null},
            ${opt.latitude ?? null},
            ${opt.longitude ?? null},
            ${opt.mapUrl ?? null},
            ${optPlayAtIso},
            ${index},
            ${now.toISOString()}
          )
        `;
      }

      for (const accountId of uniqueAudience) {
        await q`
          insert into court_poll_audience (poll_id, account_id, added_at)
          values (${pollId}, ${accountId}, ${now.toISOString()})
          on conflict (poll_id, account_id) do nothing
        `;
      }
    });

    const details = await this.getPollDetails(pollId, now);
    if (!details) {
      throw new PollError("Failed to load created poll.", 500);
    }
    return details;
  }

  async deletePoll(pollId: string): Promise<boolean> {
    const rows = await this.sql`
      delete from court_polls
      where id = ${pollId}
      returning id
    `;
    return rows.length > 0;
  }

  async addPollOption(params: {
    pollId: string;
    courtName: string;
    address?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    mapUrl?: string | null;
    playAt?: Date | null;
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();
    const normalizedName = params.courtName.trim().toLowerCase();

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      const poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (poll.status === "confirmed") {
        throw new PollError("This poll has already been confirmed.", 409);
      }
      if (poll.status === "published" && now.getTime() >= poll.votingDeadline.getTime()) {
        throw new PollError(
          poll.pollType === "open_signup" ? "This open signup has ended." : "Voting deadline has passed.",
          409,
        );
      }

      const existingRows = await q`
        select id, court_name, play_at, sort_order
        from court_poll_options
        where poll_id = ${params.pollId}
        order by sort_order asc
      `;
      if (existingRows.length >= 12) {
        throw new PollError("Polls support up to 12 court options.", 400);
      }
      const optionPlayAt = poll.pollType === "open_signup" ? (params.playAt ?? poll.playAt) : null;
      const duplicate = existingRows.some((row) => {
        if (String(row.court_name).trim().toLowerCase() !== normalizedName) return false;
        if (poll.pollType !== "open_signup") return true;
        const rowPlayAt = toNullableDate(row.play_at) ?? poll.playAt;
        return Math.floor(rowPlayAt.getTime() / 60_000) === Math.floor((optionPlayAt ?? poll.playAt).getTime() / 60_000);
      });
      if (duplicate) {
        throw new PollError(
          poll.pollType === "open_signup"
            ? "That court and time slot is already listed."
            : "That court is already on this poll.",
          409,
        );
      }

      const nextSortOrder =
        existingRows.length > 0
          ? Math.max(...existingRows.map((row) => Number(row.sort_order))) + 1
          : 0;

      await q`
        insert into court_poll_options (id, poll_id, court_name, address, latitude, longitude, map_url, play_at, sort_order, created_at)
        values (
          ${makeId("popt")},
          ${params.pollId},
          ${params.courtName.trim()},
          ${params.address ?? null},
          ${params.latitude ?? null},
          ${params.longitude ?? null},
          ${params.mapUrl ?? null},
          ${optionPlayAt ? optionPlayAt.toISOString() : null},
          ${nextSortOrder},
          ${now.toISOString()}
        )
      `;

      const nextDeadline =
        poll.pollType === "open_signup" && optionPlayAt && optionPlayAt.getTime() > poll.votingDeadline.getTime()
          ? optionPlayAt
          : poll.votingDeadline;
      const nextPlayAt =
        poll.pollType === "open_signup" && optionPlayAt && optionPlayAt.getTime() < poll.playAt.getTime()
          ? optionPlayAt
          : poll.playAt;

      await q`
        update court_polls
        set play_at = ${nextPlayAt.toISOString()},
            voting_deadline = ${nextDeadline.toISOString()},
            updated_at = ${now.toISOString()}
        where id = ${params.pollId}
      `;
    });

    const details = await this.getPollDetails(params.pollId, now);
    if (!details) {
      throw new PollError("Poll not found.", 404);
    }
    return details;
  }

  async addTimeSuggestion(params: {
    pollId: string;
    proposedPlayAt: Date;
    suggestedByAccountId: string;
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();
    const roundedMs = Math.floor(params.proposedPlayAt.getTime() / 60_000) * 60_000;
    const normalizedTime = new Date(roundedMs);

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      const poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (poll.status !== "published") {
        throw new PollError("Time suggestions are only open while a poll is live.", 409);
      }
      if (now.getTime() >= poll.votingDeadline.getTime()) {
        throw new PollError("Voting has closed for this poll.", 409);
      }
      if (Math.floor(poll.playAt.getTime() / 60_000) === Math.floor(normalizedTime.getTime() / 60_000)) {
        throw new PollError("That is already the current proposed play time.", 409);
      }

      const existingRows = await q`
        select id, proposed_play_at
        from court_poll_time_suggestions
        where poll_id = ${params.pollId}
      `;
      if (existingRows.length >= 10) {
        throw new PollError("Polls support up to 10 suggested times.", 400);
      }
      const duplicate = existingRows.find(
        (row) =>
          Math.floor(toDate(row.proposed_play_at).getTime() / 60_000) ===
          Math.floor(normalizedTime.getTime() / 60_000),
      );
      if (duplicate) {
        await q`
          insert into court_poll_time_votes (suggestion_id, poll_id, account_id, created_at)
          values (${String(duplicate.id)}, ${params.pollId}, ${params.suggestedByAccountId}, ${now.toISOString()})
          on conflict (suggestion_id, account_id) do nothing
        `;
        return;
      }

      const suggestionId = makeId("pts");
      await q`
        insert into court_poll_time_suggestions (id, poll_id, proposed_play_at, suggested_by_account_id, created_at)
        values (${suggestionId}, ${params.pollId}, ${normalizedTime.toISOString()}, ${params.suggestedByAccountId}, ${now.toISOString()})
      `;
      await q`
        insert into court_poll_time_votes (suggestion_id, poll_id, account_id, created_at)
        values (${suggestionId}, ${params.pollId}, ${params.suggestedByAccountId}, ${now.toISOString()})
        on conflict (suggestion_id, account_id) do nothing
      `;
    });

    const details = await this.getPollDetails(params.pollId, now);
    if (!details) {
      throw new PollError("Poll not found.", 404);
    }
    return details;
  }

  async toggleTimeSuggestionVote(params: {
    pollId: string;
    suggestionId: string;
    accountId: string;
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      const poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (!isPollVotingOpen(poll, now)) {
        throw new PollError("Voting has closed for this poll.", 409);
      }

      const suggestionRows = await q`
        select id from court_poll_time_suggestions
        where id = ${params.suggestionId} and poll_id = ${params.pollId}
        limit 1
      `;
      if (!suggestionRows[0]) {
        throw new PollError("Suggested time not found.", 404);
      }

      const deleted = await q`
        delete from court_poll_time_votes
        where suggestion_id = ${params.suggestionId} and account_id = ${params.accountId}
        returning suggestion_id
      `;
      if (deleted.length === 0) {
        await q`
          insert into court_poll_time_votes (suggestion_id, poll_id, account_id, created_at)
          values (${params.suggestionId}, ${params.pollId}, ${params.accountId}, ${now.toISOString()})
          on conflict (suggestion_id, account_id) do nothing
        `;
      }
    });

    const details = await this.getPollDetails(params.pollId, now);
    if (!details) {
      throw new PollError("Poll not found.", 404);
    }
    return details;
  }

  async deleteTimeSuggestion(params: {
    pollId: string;
    suggestionId: string;
    actorAccountId: string;
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      const poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (!isPollVotingOpen(poll, now)) {
        throw new PollError("Voting has closed for this poll.", 409);
      }

      const suggestionRows = await q`
        select id, suggested_by_account_id
        from court_poll_time_suggestions
        where id = ${params.suggestionId} and poll_id = ${params.pollId}
        limit 1
      `;
      if (!suggestionRows[0]) {
        throw new PollError("Suggested time not found.", 404);
      }
      if (String(suggestionRows[0].suggested_by_account_id) !== params.actorAccountId) {
        throw new PollError("Only the person who suggested this time can remove it.", 403);
      }

      await q`
        delete from court_poll_time_suggestions
        where id = ${params.suggestionId} and poll_id = ${params.pollId}
      `;
    });

    const details = await this.getPollDetails(params.pollId, now);
    if (!details) {
      throw new PollError("Poll not found.", 404);
    }
    return details;
  }

  async listSavedGroupCourts(groupId: string): Promise<readonly SavedGroupCourt[]> {
    const rows = await this.sql`
      select distinct on (lower(trim(o.court_name)))
        o.court_name,
        o.address,
        o.latitude,
        o.longitude,
        o.map_url,
        o.created_at
      from court_poll_options o
      inner join court_polls p on p.id = o.poll_id
      where p.group_id = ${groupId}
      order by
        lower(trim(o.court_name)),
        (o.latitude is not null and o.longitude is not null) desc,
        (o.address is not null) desc,
        (o.map_url is not null) desc,
        o.created_at desc
    `;
    const sorted = [...rows].sort((a, b) => {
      const aTime = toDate(a.created_at).getTime();
      const bTime = toDate(b.created_at).getTime();
      return bTime - aTime;
    });
    return sorted.slice(0, 12).map((row) => ({
      courtName: String(row.court_name),
      address: row.address ? String(row.address) : null,
      latitude: toNullableNumber(row.latitude),
      longitude: toNullableNumber(row.longitude),
      mapUrl: row.map_url ? String(row.map_url) : null,
    }));
  }

  async getPoll(pollId: string): Promise<CourtPollRecord | null> {
    const rows = await this.sql`
      select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
             status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
             created_at, updated_at
      from court_polls
      where id = ${pollId}
      limit 1
    `;
    return rows[0] ? mapPollRow(rows[0] as Record<string, unknown>) : null;
  }

  async getPollDetails(pollId: string, now = new Date()): Promise<CourtPollDetails | null> {
    const poll = await this.getPoll(pollId);
    if (!poll) return null;

    const [optionRows, audienceRows, responseRows, responseOptionRows, timeSuggestionRows, timeVoteRows] = await Promise.all([
      this.sql`
        select id, poll_id, court_name, address, latitude, longitude, map_url, play_at, sort_order, created_at
        from court_poll_options
        where poll_id = ${pollId}
        order by sort_order asc, id asc
      `,
      this.sql`
        select a.poll_id, a.account_id, a.added_at, pa.name, pa.username, pa.avatar_color, pa.avatar_icon
        from court_poll_audience a
        left join player_accounts pa on pa.id = a.account_id
        where a.poll_id = ${pollId}
        order by pa.name asc nulls last, a.account_id asc
      `,
      this.sql`
        select r.*, pa.name as player_name, pa.username as player_username,
               pa.avatar_color as player_avatar_color, pa.avatar_icon as player_avatar_icon
        from court_poll_responses r
        left join player_accounts pa on pa.id = r.account_id
        where r.poll_id = ${pollId}
        order by r.updated_at desc
      `,
      this.sql`
        select response_id, option_id
        from court_poll_response_options
        where poll_id = ${pollId}
      `,
      this.sql`
        select ts.id, ts.poll_id, ts.proposed_play_at, ts.suggested_by_account_id, ts.created_at,
               pa.name as suggester_name
        from court_poll_time_suggestions ts
        left join player_accounts pa on pa.id = ts.suggested_by_account_id
        where ts.poll_id = ${pollId}
        order by ts.proposed_play_at asc, ts.created_at asc
      `.catch(() => []),
      this.sql`
        select tv.suggestion_id, tv.account_id, pa.name as voter_name
        from court_poll_time_votes tv
        left join player_accounts pa on pa.id = tv.account_id
        where tv.poll_id = ${pollId}
        order by tv.created_at asc
      `.catch(() => []),
    ]);

    const optionsByResponse = new Map<string, string[]>();
    for (const row of responseOptionRows) {
      const responseId = String(row.response_id);
      const list = optionsByResponse.get(responseId) ?? [];
      list.push(String(row.option_id));
      optionsByResponse.set(responseId, list);
    }

    const options = optionRows.map((row) => mapOptionRow(row as Record<string, unknown>));
    const audience: CourtPollAudienceMember[] = audienceRows.map((row) => ({
      pollId: String(row.poll_id),
      accountId: String(row.account_id),
      addedAt: toDate(row.added_at),
      name: row.name ? String(row.name) : undefined,
      username: row.username ? String(row.username) : undefined,
      avatarColor: row.avatar_color ? String(row.avatar_color) : null,
      avatarIcon: row.avatar_icon ? String(row.avatar_icon) : null,
    }));
    const responses: CourtPollResponseRecord[] = responseRows.map((row) => {
      const id = String(row.id);
      return {
        id,
        pollId: String(row.poll_id),
        accountId: String(row.account_id),
        cantMakeIt: Boolean(row.cant_make_it),
        selectedOptionIds: optionsByResponse.get(id) ?? [],
        createdAt: toDate(row.created_at),
        updatedAt: toDate(row.updated_at),
        playerName: row.player_name ? String(row.player_name) : undefined,
        playerUsername: row.player_username ? String(row.player_username) : undefined,
        playerAvatarColor: row.player_avatar_color ? String(row.player_avatar_color) : null,
        playerAvatarIcon: row.player_avatar_icon ? String(row.player_avatar_icon) : null,
      };
    });

    const votesBySuggestion = new Map<string, { accountIds: string[]; names: string[] }>();
    for (const row of timeVoteRows) {
      const suggestionId = String(row.suggestion_id);
      const entry = votesBySuggestion.get(suggestionId) ?? { accountIds: [], names: [] };
      const voterId = String(row.account_id);
      entry.accountIds.push(voterId);
      entry.names.push(row.voter_name ? String(row.voter_name) : voterId);
      votesBySuggestion.set(suggestionId, entry);
    }

    const timeSuggestions: CourtPollTimeSuggestionSummary[] = timeSuggestionRows.map((row) => {
      const id = String(row.id);
      const votes = votesBySuggestion.get(id) ?? { accountIds: [], names: [] };
      const suggestedByAccountId = String(row.suggested_by_account_id);
      return {
        id,
        pollId: String(row.poll_id),
        proposedPlayAt: toDate(row.proposed_play_at),
        suggestedByAccountId,
        suggestedByName: row.suggester_name ? String(row.suggester_name) : suggestedByAccountId,
        voteCount: votes.accountIds.length,
        voterAccountIds: votes.accountIds,
        voterNames: votes.names,
        createdAt: toDate(row.created_at),
      };
    });

    return buildPollDetails(poll, options, audience, responses, now, timeSuggestions);
  }

  async listGroupPolls(groupId: string, now = new Date()): Promise<readonly CourtPollDetails[]> {
    const pollRows = await this.sql`
      select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
             status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
             created_at, updated_at
      from court_polls
      where group_id = ${groupId}
      order by created_at desc
      limit 20
    `;
    if (pollRows.length === 0) {
      return [];
    }

    const polls = pollRows.map((row) => mapPollRow(row as Record<string, unknown>));
    const pollIds = polls.map((poll) => poll.id);

    const [optionRows, audienceRows, responseRows, responseOptionRows] = await Promise.all([
      this.sql`
        select id, poll_id, court_name, address, latitude, longitude, map_url, play_at, sort_order, created_at
        from court_poll_options
        where poll_id = any(${pollIds})
        order by sort_order asc, id asc
      `,
      this.sql`
        select a.poll_id, a.account_id, a.added_at, pa.name, pa.username, pa.avatar_color, pa.avatar_icon
        from court_poll_audience a
        left join player_accounts pa on pa.id = a.account_id
        where a.poll_id = any(${pollIds})
        order by pa.name asc nulls last, a.account_id asc
      `,
      this.sql`
        select r.*, pa.name as player_name, pa.username as player_username,
               pa.avatar_color as player_avatar_color, pa.avatar_icon as player_avatar_icon
        from court_poll_responses r
        left join player_accounts pa on pa.id = r.account_id
        where r.poll_id = any(${pollIds})
        order by r.updated_at desc
      `,
      this.sql`
        select response_id, option_id
        from court_poll_response_options
        where poll_id = any(${pollIds})
      `,
    ]);

    const optionsByResponse = new Map<string, string[]>();
    for (const row of responseOptionRows) {
      const responseId = String(row.response_id);
      const list = optionsByResponse.get(responseId) ?? [];
      list.push(String(row.option_id));
      optionsByResponse.set(responseId, list);
    }

    const optionsByPoll = new Map<string, CourtPollOptionRecord[]>();
    for (const row of optionRows) {
      const option = mapOptionRow(row as Record<string, unknown>);
      const list = optionsByPoll.get(option.pollId) ?? [];
      list.push(option);
      optionsByPoll.set(option.pollId, list);
    }

    const audienceByPoll = new Map<string, CourtPollAudienceMember[]>();
    for (const row of audienceRows) {
      const member: CourtPollAudienceMember = {
        pollId: String(row.poll_id),
        accountId: String(row.account_id),
        addedAt: toDate(row.added_at),
        name: row.name ? String(row.name) : undefined,
        username: row.username ? String(row.username) : undefined,
        avatarColor: row.avatar_color ? String(row.avatar_color) : null,
        avatarIcon: row.avatar_icon ? String(row.avatar_icon) : null,
      };
      const list = audienceByPoll.get(member.pollId) ?? [];
      list.push(member);
      audienceByPoll.set(member.pollId, list);
    }

    const responsesByPoll = new Map<string, CourtPollResponseRecord[]>();
    for (const row of responseRows) {
      const id = String(row.id);
      const response: CourtPollResponseRecord = {
        id,
        pollId: String(row.poll_id),
        accountId: String(row.account_id),
        cantMakeIt: Boolean(row.cant_make_it),
        selectedOptionIds: optionsByResponse.get(id) ?? [],
        createdAt: toDate(row.created_at),
        updatedAt: toDate(row.updated_at),
        playerName: row.player_name ? String(row.player_name) : undefined,
        playerUsername: row.player_username ? String(row.player_username) : undefined,
        playerAvatarColor: row.player_avatar_color ? String(row.player_avatar_color) : null,
        playerAvatarIcon: row.player_avatar_icon ? String(row.player_avatar_icon) : null,
      };
      const list = responsesByPoll.get(response.pollId) ?? [];
      list.push(response);
      responsesByPoll.set(response.pollId, list);
    }

    return polls.map((poll) =>
      buildPollDetails(
        poll,
        optionsByPoll.get(poll.id) ?? [],
        audienceByPoll.get(poll.id) ?? [],
        responsesByPoll.get(poll.id) ?? [],
        now,
      ),
    );
  }

  async isAccountInAudience(pollId: string, accountId: string): Promise<boolean> {
    const rows = await this.sql`
      select 1 from court_poll_audience
      where poll_id = ${pollId} and account_id = ${accountId}
      limit 1
    `;
    return rows.length > 0;
  }

  async publishPollAndEnsureEvent(params: {
    pollId: string;
    actorAccountId: string;
    title: string;
    body: string;
    url: string;
    now?: Date;
  }): Promise<PublishPollResult> {
    const now = params.now ?? new Date();
    return this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      let poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (poll.status === "confirmed") {
        throw new PollError("Poll is already confirmed.", 409);
      }

      if (poll.status === "draft") {
        const updatedRows = await q`
          update court_polls
          set status = 'published',
              published_at = ${now.toISOString()},
              updated_at = ${now.toISOString()}
          where id = ${params.pollId}
          returning id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
                    status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
                    created_at, updated_at
        `;
        poll = mapPollRow(updatedRows[0] as Record<string, unknown>);
      }

      const existingEvents = await q`
        select * from poll_notification_events
        where poll_id = ${params.pollId} and event_type = 'poll_published'
        limit 1
      `;
      if (existingEvents[0]) {
        return {
          poll,
          event: mapEventRow(existingEvents[0] as Record<string, unknown>),
          reusedExistingEvent: true,
        };
      }

      const eventId = makeId("pevt");
      const inserted = await q`
        insert into poll_notification_events (
          id, poll_id, event_type, title, body, url, created_by_account_id, created_at
        )
        values (
          ${eventId}, ${params.pollId}, 'poll_published', ${params.title}, ${params.body},
          ${params.url}, ${params.actorAccountId}, ${now.toISOString()}
        )
        on conflict (poll_id, event_type) do nothing
        returning *
      `;
      if (inserted[0]) {
        return {
          poll,
          event: mapEventRow(inserted[0] as Record<string, unknown>),
          reusedExistingEvent: false,
        };
      }

      const fallback = await q`
        select * from poll_notification_events
        where poll_id = ${params.pollId} and event_type = 'poll_published'
        limit 1
      `;
      return {
        poll,
        event: mapEventRow(fallback[0] as Record<string, unknown>),
        reusedExistingEvent: true,
      };
    });
  }

  async confirmPollAndEnsureEvent(params: {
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
  }): Promise<ConfirmPollResult> {
    const now = params.now ?? new Date();
    return this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      let poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (poll.status === "draft") {
        throw new PollError("Publish the poll before confirming a court.", 409);
      }

      const optionRows = await q`
        select id, poll_id, court_name, address, latitude, longitude, map_url, play_at, sort_order, created_at
        from court_poll_options
        where id = ${params.confirmedOptionId} and poll_id = ${params.pollId}
        limit 1
      `;
      if (!optionRows[0]) {
        throw new PollError("Selected court does not belong to this poll.", 400);
      }
      const confirmedOption = mapOptionRow(optionRows[0] as Record<string, unknown>);

      if (poll.status === "confirmed" && poll.confirmedOptionId !== params.confirmedOptionId) {
        throw new PollError("This poll has already confirmed a different court.", 409);
      }

      if (poll.status !== "confirmed") {
        const nextPlayAt = params.playAt ?? poll.playAt;
        const nextDeadline =
          nextPlayAt.getTime() <= poll.votingDeadline.getTime()
            ? new Date(nextPlayAt.getTime() - 60_000)
            : poll.votingDeadline;
        const updatedRows = await q`
          update court_polls
          set status = 'confirmed',
              play_at = ${nextPlayAt.toISOString()},
              voting_deadline = ${nextDeadline.toISOString()},
              confirmed_option_id = ${params.confirmedOptionId},
              confirmed_at = ${now.toISOString()},
              confirmed_by_account_id = ${params.actorAccountId},
              updated_at = ${now.toISOString()}
          where id = ${params.pollId}
          returning id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
                    status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
                    created_at, updated_at
        `;
        poll = mapPollRow(updatedRows[0] as Record<string, unknown>);
      }

      if (!params.notify) {
        return {
          poll,
          confirmedOption,
          event: null,
          reusedExistingEvent: false,
        };
      }

      const existingEvents = await q`
        select * from poll_notification_events
        where poll_id = ${params.pollId} and event_type = 'poll_confirmed'
        limit 1
      `;
      if (existingEvents[0]) {
        return {
          poll,
          confirmedOption,
          event: mapEventRow(existingEvents[0] as Record<string, unknown>),
          reusedExistingEvent: true,
        };
      }

      const copy = params.buildNotification(confirmedOption, poll);
      const eventId = makeId("pevt");
      const inserted = await q`
        insert into poll_notification_events (
          id, poll_id, event_type, title, body, url, created_by_account_id, created_at
        )
        values (
          ${eventId}, ${params.pollId}, 'poll_confirmed', ${copy.title}, ${copy.body},
          ${copy.url}, ${params.actorAccountId}, ${now.toISOString()}
        )
        on conflict (poll_id, event_type) do nothing
        returning *
      `;
      if (inserted[0]) {
        return {
          poll,
          confirmedOption,
          event: mapEventRow(inserted[0] as Record<string, unknown>),
          reusedExistingEvent: false,
        };
      }

      const fallback = await q`
        select * from poll_notification_events
        where poll_id = ${params.pollId} and event_type = 'poll_confirmed'
        limit 1
      `;
      return {
        poll,
        confirmedOption,
        event: mapEventRow(fallback[0] as Record<string, unknown>),
        reusedExistingEvent: true,
      };
    });
  }

  async upsertResponse(params: {
    pollId: string;
    accountId: string;
    cantMakeIt: boolean;
    selectedOptionIds: readonly string[];
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();
    if (params.cantMakeIt && params.selectedOptionIds.length > 0) {
      throw new PollError("Can't make it cannot be combined with court selections.", 400);
    }
    if (!params.cantMakeIt && params.selectedOptionIds.length === 0) {
      throw new PollError("Select at least one court or choose Can't make it.", 400);
    }

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for share
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      const poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (poll.status === "draft") {
        throw new PollError("This poll is not open for voting yet.", 409);
      }
      if (poll.status === "confirmed") {
        throw new PollError("Voting closed when the host confirmed the court.", 409);
      }
      if (now.getTime() >= poll.votingDeadline.getTime()) {
        throw new PollError("Voting deadline has passed.", 409);
      }

      const audienceRows = await q`
        select 1 from court_poll_audience
        where poll_id = ${params.pollId} and account_id = ${params.accountId}
        limit 1
      `;
      if (audienceRows.length === 0) {
        throw new PollError("You are not in the eligible audience for this poll.", 403);
      }

      const uniqueOptionIds = Array.from(new Set(params.selectedOptionIds));
      if (uniqueOptionIds.length > 0) {
        const validOptions = await q`
          select id from court_poll_options
          where poll_id = ${params.pollId} and id = any(${uniqueOptionIds})
        `;
        if (validOptions.length !== uniqueOptionIds.length) {
          throw new PollError("One or more selected courts do not belong to this poll.", 400);
        }
      }

      const responseRows = await q`
        insert into court_poll_responses (id, poll_id, account_id, cant_make_it, created_at, updated_at)
        values (${makeId("presp")}, ${params.pollId}, ${params.accountId}, ${params.cantMakeIt}, ${now.toISOString()}, ${now.toISOString()})
        on conflict (poll_id, account_id) do update set
          cant_make_it = excluded.cant_make_it,
          updated_at = excluded.updated_at
        returning id
      `;
      const responseId = String(responseRows[0]!.id);

      await q`delete from court_poll_response_options where response_id = ${responseId}`;
      for (const optionId of uniqueOptionIds) {
        await q`
          insert into court_poll_response_options (response_id, poll_id, option_id)
          values (${responseId}, ${params.pollId}, ${optionId})
        `;
      }
    });

    const details = await this.getPollDetails(params.pollId, now);
    if (!details) {
      throw new PollError("Poll not found.", 404);
    }
    return details;
  }

  async upsertPushSubscription(
    params: UpsertPushSubscriptionParams,
    now = new Date(),
  ): Promise<PushSubscriptionRecord> {
    const rows = await this.sql`
      insert into push_subscriptions (
        id, account_id, endpoint, p256dh, auth, user_agent, device_label, created_at, updated_at, last_seen_at
      )
      values (
        ${makeId("psub")}, ${params.accountId}, ${params.endpoint}, ${params.p256dh}, ${params.auth},
        ${params.userAgent ?? null}, ${params.deviceLabel ?? null},
        ${now.toISOString()}, ${now.toISOString()}, ${now.toISOString()}
      )
      on conflict (endpoint) do update set
        account_id = excluded.account_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent,
        device_label = coalesce(excluded.device_label, push_subscriptions.device_label),
        updated_at = excluded.updated_at,
        last_seen_at = excluded.last_seen_at
      returning *
    `;
    return mapSubscriptionRow(rows[0] as Record<string, unknown>);
  }

  async deletePushSubscription(accountId: string, endpoint?: string): Promise<number> {
    const rows = endpoint
      ? await this.sql`
          delete from push_subscriptions
          where account_id = ${accountId} and endpoint = ${endpoint}
          returning id
        `
      : await this.sql`
          delete from push_subscriptions
          where account_id = ${accountId}
          returning id
        `;
    return rows.length;
  }

  async deletePushSubscriptionByEndpoint(endpoint: string): Promise<void> {
    await this.sql`delete from push_subscriptions where endpoint = ${endpoint}`;
  }

  async listPushSubscriptionsForAccount(accountId: string): Promise<readonly PushSubscriptionRecord[]> {
    const rows = await this.sql`
      select * from push_subscriptions
      where account_id = ${accountId}
      order by updated_at desc
    `;
    return rows.map((row) => mapSubscriptionRow(row as Record<string, unknown>));
  }

  async listPushSubscriptionsForPollAudience(pollId: string): Promise<readonly PushSubscriptionRecord[]> {
    const rows = await this.sql`
      select ps.*
      from push_subscriptions ps
      inner join court_poll_audience a on a.account_id = ps.account_id
      where a.poll_id = ${pollId}
      order by ps.created_at asc
    `;
    return rows.map((row) => mapSubscriptionRow(row as Record<string, unknown>));
  }

  async getNotificationPreferences(accountId: string): Promise<PollNotificationPreferences> {
    const rows = await this.sql`
      select notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals
      from poll_notification_preferences
      where account_id = ${accountId}
      limit 1
    `.catch(() => []);
    const row = rows[0] as Record<string, unknown> | undefined;
    if (!row) {
      return { ...DEFAULT_POLL_NOTIFICATION_PREFERENCES };
    }
    return {
      notifyNewCourtProposals: Boolean(row.notify_new_court_proposals),
      notifyPollVotes: Boolean(row.notify_poll_votes),
      notifyNewTimeProposals: Boolean(row.notify_new_time_proposals),
    };
  }

  async upsertNotificationPreferences(
    accountId: string,
    preferences: PollNotificationPreferences,
    now = new Date(),
  ): Promise<PollNotificationPreferences> {
    const rows = await this.sql`
      insert into poll_notification_preferences (
        account_id, notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals, updated_at
      )
      values (
        ${accountId},
        ${preferences.notifyNewCourtProposals},
        ${preferences.notifyPollVotes},
        ${preferences.notifyNewTimeProposals},
        ${now.toISOString()}
      )
      on conflict (account_id)
      do update set
        notify_new_court_proposals = excluded.notify_new_court_proposals,
        notify_poll_votes = excluded.notify_poll_votes,
        notify_new_time_proposals = excluded.notify_new_time_proposals,
        updated_at = excluded.updated_at
      returning notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals
    `;
    const row = rows[0] as Record<string, unknown> | undefined;
    if (!row) return { ...preferences };
    return {
      notifyNewCourtProposals: Boolean(row.notify_new_court_proposals),
      notifyPollVotes: Boolean(row.notify_poll_votes),
      notifyNewTimeProposals: Boolean(row.notify_new_time_proposals),
    };
  }

  async getScopedNotificationPreferences(
    accountId: string,
    scope?: { groupId?: string; pollId?: string },
  ): Promise<ScopedPollNotificationPreferences> {
    const pollId = scope?.pollId;
    let groupId = scope?.groupId;

    if (pollId && !groupId) {
      const poll = await this.getPoll(pollId);
      groupId = poll?.groupId;
    }

    if (pollId) {
      const pollRows = await this.sql`
        select notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals
        from poll_instance_notification_preferences
        where account_id = ${accountId} and poll_id = ${pollId}
        limit 1
      `.catch(() => []);
      const pollRow = pollRows[0] as Record<string, unknown> | undefined;
      if (pollRow) {
        return {
          preferences: {
            notifyNewCourtProposals: Boolean(pollRow.notify_new_court_proposals),
            notifyPollVotes: Boolean(pollRow.notify_poll_votes),
            notifyNewTimeProposals: Boolean(pollRow.notify_new_time_proposals),
          },
          source: "poll",
          hasOverride: true,
        };
      }
    }

    if (groupId) {
      const groupRows = await this.sql`
        select notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals
        from group_poll_notification_preferences
        where account_id = ${accountId} and group_id = ${groupId}
        limit 1
      `.catch(() => []);
      const groupRow = groupRows[0] as Record<string, unknown> | undefined;
      if (groupRow) {
        return {
          preferences: {
            notifyNewCourtProposals: Boolean(groupRow.notify_new_court_proposals),
            notifyPollVotes: Boolean(groupRow.notify_poll_votes),
            notifyNewTimeProposals: Boolean(groupRow.notify_new_time_proposals),
          },
          source: "group",
          hasOverride: !pollId,
        };
      }
    }

    const globalRows = await this.sql`
      select notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals
      from poll_notification_preferences
      where account_id = ${accountId}
      limit 1
    `.catch(() => []);
    const globalRow = globalRows[0] as Record<string, unknown> | undefined;
    if (globalRow) {
      return {
        preferences: {
          notifyNewCourtProposals: Boolean(globalRow.notify_new_court_proposals),
          notifyPollVotes: Boolean(globalRow.notify_poll_votes),
          notifyNewTimeProposals: Boolean(globalRow.notify_new_time_proposals),
        },
        source: "global",
        hasOverride: !pollId && !groupId,
      };
    }

    return {
      preferences: { ...DEFAULT_POLL_NOTIFICATION_PREFERENCES },
      source: "default",
      hasOverride: false,
    };
  }

  async upsertScopedNotificationPreferences(
    accountId: string,
    preferences: PollNotificationPreferences,
    scope?: { groupId?: string; pollId?: string },
    now = new Date(),
  ): Promise<ScopedPollNotificationPreferences> {
    if (scope?.pollId) {
      await this.sql`
        insert into poll_instance_notification_preferences (
          account_id, poll_id, notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals, updated_at
        )
        values (
          ${accountId},
          ${scope.pollId},
          ${preferences.notifyNewCourtProposals},
          ${preferences.notifyPollVotes},
          ${preferences.notifyNewTimeProposals},
          ${now.toISOString()}
        )
        on conflict (account_id, poll_id)
        do update set
          notify_new_court_proposals = excluded.notify_new_court_proposals,
          notify_poll_votes = excluded.notify_poll_votes,
          notify_new_time_proposals = excluded.notify_new_time_proposals,
          updated_at = excluded.updated_at
      `;
      return { preferences: { ...preferences }, source: "poll", hasOverride: true };
    }

    if (scope?.groupId) {
      await this.sql`
        insert into group_poll_notification_preferences (
          account_id, group_id, notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals, updated_at
        )
        values (
          ${accountId},
          ${scope.groupId},
          ${preferences.notifyNewCourtProposals},
          ${preferences.notifyPollVotes},
          ${preferences.notifyNewTimeProposals},
          ${now.toISOString()}
        )
        on conflict (account_id, group_id)
        do update set
          notify_new_court_proposals = excluded.notify_new_court_proposals,
          notify_poll_votes = excluded.notify_poll_votes,
          notify_new_time_proposals = excluded.notify_new_time_proposals,
          updated_at = excluded.updated_at
      `;
      return { preferences: { ...preferences }, source: "group", hasOverride: true };
    }

    const saved = await this.upsertNotificationPreferences(accountId, preferences, now);
    return { preferences: saved, source: "global", hasOverride: true };
  }

  async deleteScopedNotificationPreferences(
    accountId: string,
    scope: { groupId?: string; pollId?: string },
  ): Promise<ScopedPollNotificationPreferences> {
    if (scope.pollId) {
      await this.sql`
        delete from poll_instance_notification_preferences
        where account_id = ${accountId} and poll_id = ${scope.pollId}
      `.catch(() => []);
    } else if (scope.groupId) {
      await this.sql`
        delete from group_poll_notification_preferences
        where account_id = ${accountId} and group_id = ${scope.groupId}
      `.catch(() => []);
    }
    return this.getScopedNotificationPreferences(accountId, scope);
  }

  async listPushSubscriptionsForPollActivity(
    pollId: string,
    activityType: PollActivityNotificationType,
    excludeAccountId: string,
  ): Promise<readonly PushSubscriptionRecord[]> {
    const rows =
      activityType === "new_court_proposal"
        ? await this.sql`
            select ps.*
            from push_subscriptions ps
            inner join court_poll_audience a on a.account_id = ps.account_id
            inner join court_polls p on p.id = a.poll_id
            left join poll_instance_notification_preferences poll_pref
              on poll_pref.account_id = ps.account_id and poll_pref.poll_id = a.poll_id
            left join group_poll_notification_preferences group_pref
              on group_pref.account_id = ps.account_id and group_pref.group_id = p.group_id
            left join poll_notification_preferences global_pref
              on global_pref.account_id = ps.account_id
            where a.poll_id = ${pollId}
              and ps.account_id <> ${excludeAccountId}
              and coalesce(
                poll_pref.notify_new_court_proposals,
                group_pref.notify_new_court_proposals,
                global_pref.notify_new_court_proposals,
                ${DEFAULT_POLL_NOTIFICATION_PREFERENCES.notifyNewCourtProposals}
              ) = true
            order by ps.created_at asc
          `.catch(() => [])
        : activityType === "poll_vote"
          ? await this.sql`
              select ps.*
              from push_subscriptions ps
              inner join court_poll_audience a on a.account_id = ps.account_id
              inner join court_polls p on p.id = a.poll_id
              left join poll_instance_notification_preferences poll_pref
                on poll_pref.account_id = ps.account_id and poll_pref.poll_id = a.poll_id
              left join group_poll_notification_preferences group_pref
                on group_pref.account_id = ps.account_id and group_pref.group_id = p.group_id
              left join poll_notification_preferences global_pref
                on global_pref.account_id = ps.account_id
              where a.poll_id = ${pollId}
                and ps.account_id <> ${excludeAccountId}
                and coalesce(
                  poll_pref.notify_poll_votes,
                  group_pref.notify_poll_votes,
                  global_pref.notify_poll_votes,
                  ${DEFAULT_POLL_NOTIFICATION_PREFERENCES.notifyPollVotes}
                ) = true
              order by ps.created_at asc
            `.catch(() => [])
          : await this.sql`
              select ps.*
              from push_subscriptions ps
              inner join court_poll_audience a on a.account_id = ps.account_id
              inner join court_polls p on p.id = a.poll_id
              left join poll_instance_notification_preferences poll_pref
                on poll_pref.account_id = ps.account_id and poll_pref.poll_id = a.poll_id
              left join group_poll_notification_preferences group_pref
                on group_pref.account_id = ps.account_id and group_pref.group_id = p.group_id
              left join poll_notification_preferences global_pref
                on global_pref.account_id = ps.account_id
              where a.poll_id = ${pollId}
                and ps.account_id <> ${excludeAccountId}
                and coalesce(
                  poll_pref.notify_new_time_proposals,
                  group_pref.notify_new_time_proposals,
                  global_pref.notify_new_time_proposals,
                  ${DEFAULT_POLL_NOTIFICATION_PREFERENCES.notifyNewTimeProposals}
                ) = true
              order by ps.created_at asc
            `.catch(() => []);

    return rows.map((row) => mapSubscriptionRow(row as Record<string, unknown>));
  }

  async getNotificationEvent(
    pollId: string,
    eventType: PollNotificationEventType,
  ): Promise<PollNotificationEventRecord | null> {
    const rows = await this.sql`
      select * from poll_notification_events
      where poll_id = ${pollId} and event_type = ${eventType}
      limit 1
    `;
    return rows[0] ? mapEventRow(rows[0] as Record<string, unknown>) : null;
  }

  async ensureDeliveryRecord(params: {
    eventId: string;
    subscription: PushSubscriptionRecord;
    now?: Date;
  }): Promise<PollNotificationDeliveryRecord> {
    const now = params.now ?? new Date();
    const inserted = await this.sql`
      insert into poll_notification_deliveries (
        id, event_id, subscription_id, account_id, endpoint, status, attempts, updated_at
      )
      values (
        ${makeId("pdel")}, ${params.eventId}, ${params.subscription.id},
        ${params.subscription.accountId}, ${params.subscription.endpoint},
        'pending', 0, ${now.toISOString()}
      )
      on conflict (event_id, endpoint) do nothing
      returning *
    `;
    if (inserted[0]) {
      return mapDeliveryRow(inserted[0] as Record<string, unknown>);
    }
    const existing = await this.sql`
      select * from poll_notification_deliveries
      where event_id = ${params.eventId} and endpoint = ${params.subscription.endpoint}
      limit 1
    `;
    return mapDeliveryRow(existing[0] as Record<string, unknown>);
  }

  async updateDeliveryRecord(params: {
    deliveryId: string;
    status: PollNotificationDeliveryStatus;
    httpStatus?: number | null;
    errorMessage?: string | null;
    sentAt?: Date | null;
    now?: Date;
  }): Promise<PollNotificationDeliveryRecord> {
    const now = params.now ?? new Date();
    const rows = await this.sql`
      update poll_notification_deliveries
      set status = ${params.status},
          http_status = ${params.httpStatus ?? null},
          error_message = ${params.errorMessage ?? null},
          attempts = attempts + 1,
          sent_at = ${params.sentAt ? params.sentAt.toISOString() : null},
          updated_at = ${now.toISOString()}
      where id = ${params.deliveryId}
      returning *
    `;
    return mapDeliveryRow(rows[0] as Record<string, unknown>);
  }

  async listDeliveriesForEvent(eventId: string): Promise<readonly PollNotificationDeliveryRecord[]> {
    const rows = await this.sql`
      select * from poll_notification_deliveries
      where event_id = ${eventId}
      order by updated_at asc
    `;
    return rows.map((row) => mapDeliveryRow(row as Record<string, unknown>));
  }
}
