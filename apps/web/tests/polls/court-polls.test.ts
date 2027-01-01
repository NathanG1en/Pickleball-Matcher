import { createECDH, randomBytes } from "node:crypto";
import * as webpushNamespace from "web-push";
import { describe, expect, it, vi } from "vitest";
import type { DomainRepository } from "@/lib/domain/repositories";
import type { GroupRecord, PlayerAccountRecord, PlayerRecord } from "@/lib/domain/types";
import {
  buildPublishNotificationCopy,
  formatRelativeNotificationDay,
  PUBLISH_NOTIFICATION_TEMPLATES,
  WebPushTransport,
  type PushPayload,
  type PushSendResult,
  type PushTransport,
} from "@/lib/polls/push";
import { buildPollDetails } from "@/lib/polls/details";
import { PollError } from "@/lib/polls/errors";
import { PostgresCourtPollRepository } from "@/lib/polls/postgres-court-poll-repository";
import {
  type ConfirmPollResult,
  type CourtPollRepository,
  type CreatePollParams,
  type PublishPollResult,
  type UpsertPushSubscriptionParams,
} from "@/lib/polls/repository";
import {
  addCourtPollOption,
  confirmCourtPoll,
  createCourtPoll,
  deleteCourtPoll,
  deleteCourtPollTimeSuggestion,
  getCourtPollForViewer,
  listGroupSavedCourts,
  publishCourtPoll,
  submitCourtPollResponse,
  suggestCourtPollTime,
  toggleCourtPollTimeVote,
} from "@/lib/polls/service";
import {
  selectActiveOrUpcomingPolls,
  selectActiveVotablePollsForAccount,
} from "@/lib/polls/active";
import { buildInitialPollFormDefaults } from "@/lib/polls/defaults";
import { formatRelativePollDate } from "@/components/polls/poll-time-date";
import {
  DEFAULT_POLL_NOTIFICATION_PREFERENCES,
  type CourtPollAudienceMember,
  type CourtPollDetails,
  type CourtPollOptionRecord,
  type CourtPollRecord,
  type CourtPollResponseRecord,
  type CourtPollTimeSuggestionSummary,
  type PollActivityNotificationType,
  type PollNotificationDeliveryRecord,
  type PollNotificationDeliveryStatus,
  type PollNotificationEventRecord,
  type PollNotificationEventType,
  type PollNotificationPreferences,
  type PushSubscriptionRecord,
  type SavedGroupCourt,
  type ScopedPollNotificationPreferences,
} from "@/lib/polls/types";

class InMemoryCourtPollRepository implements CourtPollRepository {
  private seq = 1;
  private polls = new Map<string, CourtPollRecord>();
  private options = new Map<string, CourtPollOptionRecord[]>();
  private timeSuggestions = new Map<
    string,
    {
      id: string;
      pollId: string;
      proposedPlayAt: Date;
      suggestedByAccountId: string;
      voterAccountIds: string[];
      createdAt: Date;
    }[]
  >();
  private audience = new Map<string, CourtPollAudienceMember[]>();
  private responses = new Map<string, CourtPollResponseRecord>();
  private subscriptions = new Map<string, PushSubscriptionRecord>();
  private preferences = new Map<string, PollNotificationPreferences>();
  private groupPreferences = new Map<string, PollNotificationPreferences>();
  private pollPreferences = new Map<string, PollNotificationPreferences>();
  private events = new Map<string, PollNotificationEventRecord>();
  private deliveries = new Map<string, PollNotificationDeliveryRecord>();
  private accountNames = new Map<string, string>();

  constructor(accountNames: Record<string, string> = {}) {
    for (const [id, name] of Object.entries(accountNames)) {
      this.accountNames.set(id, name);
    }
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}_${this.seq}`;
  }

  async createPoll(params: CreatePollParams, now = new Date()): Promise<CourtPollDetails> {
    const pollType = params.pollType ?? "vote";
    const minOptions = pollType === "open_signup" ? 1 : 2;
    if (params.options.length < minOptions) {
      throw new PollError(
        pollType === "open_signup" ? "Add at least one court & time slot." : "Add at least two court options.",
        400,
      );
    }
    if (pollType === "vote" && params.votingDeadline.getTime() >= params.playAt.getTime()) {
      throw new PollError("Voting deadline must be before play starts.", 400);
    }
    const id = this.nextId("poll");
    const poll: CourtPollRecord = {
      id,
      groupId: params.groupId,
      createdByAccountId: params.createdByAccountId,
      pollType,
      title: params.title,
      playAt: params.playAt,
      votingDeadline: params.votingDeadline,
      status: "draft",
      publishedAt: null,
      confirmedOptionId: null,
      confirmedAt: null,
      confirmedByAccountId: null,
      createdAt: now,
      updatedAt: now,
    };
    this.polls.set(id, poll);

    const pollOptions: CourtPollOptionRecord[] = params.options.map((opt, idx) => ({
      id: this.nextId("popt"),
      pollId: id,
      courtName: opt.courtName,
      address: opt.address ?? null,
      latitude: opt.latitude ?? null,
      longitude: opt.longitude ?? null,
      mapUrl: opt.mapUrl ?? null,
      playAt: opt.playAt ?? null,
      sortOrder: idx,
      createdAt: now,
    }));
    this.options.set(id, pollOptions);

    const uniqueAudience = Array.from(new Set([...params.audienceAccountIds, params.createdByAccountId]));
    this.audience.set(
      id,
      uniqueAudience.map((accountId) => ({
        pollId: id,
        accountId,
        addedAt: now,
        name: this.accountNames.get(accountId),
      })),
    );

    return (await this.getPollDetails(id, now))!;
  }

  async deletePoll(pollId: string): Promise<boolean> {
    const existed = this.polls.delete(pollId);
    if (!existed) return false;
    this.options.delete(pollId);
    this.audience.delete(pollId);
    for (const [key, value] of this.responses.entries()) {
      if (value.pollId === pollId) {
        this.responses.delete(key);
      }
    }
    return true;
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
    const poll = this.polls.get(params.pollId);
    if (!poll) throw new PollError("Poll not found.", 404);
    if (poll.status === "confirmed") {
      throw new PollError("This poll has already been confirmed.", 409);
    }
    if (poll.status === "published" && now.getTime() >= poll.votingDeadline.getTime()) {
      throw new PollError("Voting deadline has passed.", 409);
    }
    const existing = this.options.get(params.pollId) ?? [];
    if (existing.length >= 12) {
      throw new PollError("Polls support up to 12 court options.", 400);
    }
    const normalized = params.courtName.trim().toLowerCase();
    const optionPlayAt = poll.pollType === "open_signup" ? (params.playAt ?? poll.playAt) : null;
    const duplicate = existing.some((opt) => {
      if (opt.courtName.trim().toLowerCase() !== normalized) return false;
      if (poll.pollType !== "open_signup") return true;
      const optTime = opt.playAt ?? poll.playAt;
      return Math.floor(optTime.getTime() / 60_000) === Math.floor((optionPlayAt ?? poll.playAt).getTime() / 60_000);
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
      existing.length > 0 ? Math.max(...existing.map((opt) => opt.sortOrder)) + 1 : 0;
    const added: CourtPollOptionRecord = {
      id: this.nextId("popt"),
      pollId: params.pollId,
      courtName: params.courtName.trim(),
      address: params.address ?? null,
      latitude: params.latitude ?? null,
      longitude: params.longitude ?? null,
      mapUrl: params.mapUrl ?? null,
      playAt: optionPlayAt,
      sortOrder: nextSortOrder,
      createdAt: now,
    };
    this.options.set(params.pollId, [...existing, added]);
    if (poll.pollType === "open_signup" && optionPlayAt) {
      this.polls.set(params.pollId, {
        ...poll,
        playAt: optionPlayAt.getTime() < poll.playAt.getTime() ? optionPlayAt : poll.playAt,
        votingDeadline:
          optionPlayAt.getTime() > poll.votingDeadline.getTime() ? optionPlayAt : poll.votingDeadline,
        updatedAt: now,
      });
    }
    return (await this.getPollDetails(params.pollId, now))!;
  }

  async listSavedGroupCourts(groupId: string): Promise<readonly SavedGroupCourt[]> {
    const byName = new Map<
      string,
      {
        courtName: string;
        address: string | null;
        latitude: number | null;
        longitude: number | null;
        mapUrl: string | null;
        createdAt: number;
      }
    >();
    for (const poll of this.polls.values()) {
      if (poll.groupId !== groupId) continue;
      for (const opt of this.options.get(poll.id) ?? []) {
        const key = opt.courtName.trim().toLowerCase();
        const prev = byName.get(key);
        const createdAt = opt.createdAt.getTime();
        const prevHasCoords = Boolean(prev?.latitude !== null && prev?.longitude !== null);
        const optHasCoords = opt.latitude !== null && opt.longitude !== null;
        if (
          !prev ||
          (!prevHasCoords && optHasCoords) ||
          (prevHasCoords === optHasCoords &&
            ((!prev.mapUrl && opt.mapUrl) ||
              (Boolean(prev.mapUrl) === Boolean(opt.mapUrl) && createdAt > prev.createdAt)))
        ) {
          byName.set(key, {
            courtName: opt.courtName,
            address: opt.address,
            latitude: opt.latitude,
            longitude: opt.longitude,
            mapUrl: opt.mapUrl,
            createdAt,
          });
        }
      }
    }
    return Array.from(byName.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 12)
      .map(({ courtName, address, latitude, longitude, mapUrl }) => ({
        courtName,
        address,
        latitude,
        longitude,
        mapUrl,
      }));
  }

  async addTimeSuggestion(params: {
    pollId: string;
    proposedPlayAt: Date;
    suggestedByAccountId: string;
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();
    const poll = this.polls.get(params.pollId);
    if (!poll) throw new PollError("Poll not found.", 404);
    if (poll.status !== "published") {
      throw new PollError("Time suggestions are only open while a poll is live.", 409);
    }
    if (now.getTime() >= poll.votingDeadline.getTime()) {
      throw new PollError("Voting has closed for this poll.", 409);
    }
    const normalizedMs = Math.floor(params.proposedPlayAt.getTime() / 60_000) * 60_000;
    if (Math.floor(poll.playAt.getTime() / 60_000) === Math.floor(normalizedMs / 60_000)) {
      throw new PollError("That is already the current proposed play time.", 409);
    }
    const existing = this.timeSuggestions.get(params.pollId) ?? [];
    const duplicate = existing.find(
      (item) => Math.floor(item.proposedPlayAt.getTime() / 60_000) === Math.floor(normalizedMs / 60_000),
    );
    if (duplicate) {
      if (!duplicate.voterAccountIds.includes(params.suggestedByAccountId)) {
        duplicate.voterAccountIds.push(params.suggestedByAccountId);
      }
    } else {
      if (existing.length >= 10) {
        throw new PollError("Polls support up to 10 suggested times.", 400);
      }
      existing.push({
        id: this.nextId("pts"),
        pollId: params.pollId,
        proposedPlayAt: new Date(normalizedMs),
        suggestedByAccountId: params.suggestedByAccountId,
        voterAccountIds: [params.suggestedByAccountId],
        createdAt: now,
      });
      this.timeSuggestions.set(params.pollId, existing);
    }
    return (await this.getPollDetails(params.pollId, now))!;
  }

  async toggleTimeSuggestionVote(params: {
    pollId: string;
    suggestionId: string;
    accountId: string;
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();
    const poll = this.polls.get(params.pollId);
    if (!poll) throw new PollError("Poll not found.", 404);
    if (poll.status !== "published" || now.getTime() >= poll.votingDeadline.getTime()) {
      throw new PollError("Voting has closed for this poll.", 409);
    }
    const existing = this.timeSuggestions.get(params.pollId) ?? [];
    const target = existing.find((item) => item.id === params.suggestionId);
    if (!target) throw new PollError("Suggested time not found.", 404);
    if (target.voterAccountIds.includes(params.accountId)) {
      target.voterAccountIds = target.voterAccountIds.filter((id) => id !== params.accountId);
    } else {
      target.voterAccountIds.push(params.accountId);
    }
    return (await this.getPollDetails(params.pollId, now))!;
  }

  async deleteTimeSuggestion(params: {
    pollId: string;
    suggestionId: string;
    actorAccountId: string;
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();
    const poll = this.polls.get(params.pollId);
    if (!poll) throw new PollError("Poll not found.", 404);
    if (poll.status !== "published" || now.getTime() >= poll.votingDeadline.getTime()) {
      throw new PollError("Voting has closed for this poll.", 409);
    }
    const existing = this.timeSuggestions.get(params.pollId) ?? [];
    const target = existing.find((item) => item.id === params.suggestionId);
    if (!target) throw new PollError("Suggested time not found.", 404);
    if (target.suggestedByAccountId !== params.actorAccountId) {
      throw new PollError("Only the person who suggested this time can remove it.", 403);
    }
    this.timeSuggestions.set(
      params.pollId,
      existing.filter((item) => item.id !== params.suggestionId),
    );
    return (await this.getPollDetails(params.pollId, now))!;
  }

  async getPoll(pollId: string): Promise<CourtPollRecord | null> {
    return this.polls.get(pollId) ?? null;
  }

  async getPollDetails(pollId: string, now = new Date()): Promise<CourtPollDetails | null> {
    const poll = this.polls.get(pollId);
    if (!poll) return null;
    const opts = this.options.get(pollId) ?? [];
    const aud = this.audience.get(pollId) ?? [];
    const resps = Array.from(this.responses.values()).filter((r) => r.pollId === pollId);
    const timeSuggs: CourtPollTimeSuggestionSummary[] = (this.timeSuggestions.get(pollId) ?? [])
      .slice()
      .sort((a, b) => a.proposedPlayAt.getTime() - b.proposedPlayAt.getTime())
      .map((ts) => ({
        id: ts.id,
        pollId: ts.pollId,
        proposedPlayAt: ts.proposedPlayAt,
        suggestedByAccountId: ts.suggestedByAccountId,
        suggestedByName: this.accountNames.get(ts.suggestedByAccountId) ?? ts.suggestedByAccountId,
        voteCount: ts.voterAccountIds.length,
        voterAccountIds: [...ts.voterAccountIds],
        voterNames: ts.voterAccountIds.map((id) => this.accountNames.get(id) ?? id),
        createdAt: ts.createdAt,
      }));
    return buildPollDetails(poll, opts, aud, resps, now, timeSuggs);
  }

  async listGroupPolls(groupId: string, now = new Date()): Promise<readonly CourtPollDetails[]> {
    const matching = Array.from(this.polls.values()).filter((p) => p.groupId === groupId);
    const list = await Promise.all(matching.map((p) => this.getPollDetails(p.id, now)));
    return list.filter((d): d is CourtPollDetails => d !== null);
  }

  async isAccountInAudience(pollId: string, accountId: string): Promise<boolean> {
    return (this.audience.get(pollId) ?? []).some((m) => m.accountId === accountId);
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
    const existing = this.polls.get(params.pollId);
    if (!existing) throw new PollError("Poll not found.", 404);
    if (existing.status === "confirmed") throw new PollError("Poll is already confirmed.", 409);

    const updated: CourtPollRecord =
      existing.status === "draft"
        ? { ...existing, status: "published", publishedAt: now, updatedAt: now }
        : existing;
    this.polls.set(params.pollId, updated);

    const eventKey = `${params.pollId}:poll_published`;
    const existingEvent = this.events.get(eventKey);
    if (existingEvent) {
      return { poll: updated, event: existingEvent, reusedExistingEvent: true };
    }

    const event: PollNotificationEventRecord = {
      id: this.nextId("pevt"),
      pollId: params.pollId,
      eventType: "poll_published",
      title: params.title,
      body: params.body,
      url: params.url,
      createdByAccountId: params.actorAccountId,
      createdAt: now,
    };
    this.events.set(eventKey, event);
    return { poll: updated, event, reusedExistingEvent: false };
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
    const existing = this.polls.get(params.pollId);
    if (!existing) throw new PollError("Poll not found.", 404);
    if (existing.status === "draft") throw new PollError("Publish the poll before confirming a court.", 409);

    const option = (this.options.get(params.pollId) ?? []).find((o) => o.id === params.confirmedOptionId);
    if (!option) throw new PollError("Selected court does not belong to this poll.", 400);

    if (existing.status === "confirmed" && existing.confirmedOptionId !== params.confirmedOptionId) {
      throw new PollError("This poll has already confirmed a different court.", 409);
    }

    const nextPlayAt = params.playAt ?? existing.playAt;
    const nextDeadline =
      nextPlayAt.getTime() <= existing.votingDeadline.getTime()
        ? new Date(nextPlayAt.getTime() - 60_000)
        : existing.votingDeadline;
    const updated: CourtPollRecord =
      existing.status === "confirmed"
        ? existing
        : {
            ...existing,
            status: "confirmed",
            playAt: nextPlayAt,
            votingDeadline: nextDeadline,
            confirmedOptionId: option.id,
            confirmedAt: now,
            confirmedByAccountId: params.actorAccountId,
            updatedAt: now,
          };
    this.polls.set(params.pollId, updated);

    if (!params.notify) {
      return { poll: updated, confirmedOption: option, event: null, reusedExistingEvent: false };
    }

    const eventKey = `${params.pollId}:poll_confirmed`;
    const existingEvent = this.events.get(eventKey);
    if (existingEvent) {
      return { poll: updated, confirmedOption: option, event: existingEvent, reusedExistingEvent: true };
    }

    const copy = params.buildNotification(option, updated);
    const event: PollNotificationEventRecord = {
      id: this.nextId("pevt"),
      pollId: params.pollId,
      eventType: "poll_confirmed",
      title: copy.title,
      body: copy.body,
      url: copy.url,
      createdByAccountId: params.actorAccountId,
      createdAt: now,
    };
    this.events.set(eventKey, event);
    return { poll: updated, confirmedOption: option, event, reusedExistingEvent: false };
  }

  async upsertResponse(params: {
    pollId: string;
    accountId: string;
    cantMakeIt: boolean;
    selectedOptionIds: readonly string[];
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();
    const poll = this.polls.get(params.pollId);
    if (!poll) throw new PollError("Poll not found.", 404);
    if (poll.status === "draft") throw new PollError("This poll is not open for voting yet.", 409);
    if (poll.status === "confirmed") throw new PollError("Voting closed when the host confirmed the court.", 409);
    if (now.getTime() >= poll.votingDeadline.getTime()) {
      throw new PollError("Voting deadline has passed.", 409);
    }
    const eligible = await this.isAccountInAudience(params.pollId, params.accountId);
    if (!eligible) throw new PollError("You are not in the eligible audience for this poll.", 403);

    const pollOptionIds = new Set((this.options.get(params.pollId) ?? []).map((o) => o.id));
    for (const optionId of params.selectedOptionIds) {
      if (!pollOptionIds.has(optionId)) {
        throw new PollError("One or more selected courts do not belong to this poll.", 400);
      }
    }

    const key = `${params.pollId}:${params.accountId}`;
    const existing = this.responses.get(key);
    const record: CourtPollResponseRecord = {
      id: existing?.id ?? this.nextId("presp"),
      pollId: params.pollId,
      accountId: params.accountId,
      cantMakeIt: params.cantMakeIt,
      selectedOptionIds: params.cantMakeIt ? [] : Array.from(new Set(params.selectedOptionIds)),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      playerName: this.accountNames.get(params.accountId),
    };
    this.responses.set(key, record);
    return (await this.getPollDetails(params.pollId, now))!;
  }

  async upsertPushSubscription(
    params: UpsertPushSubscriptionParams,
    now = new Date(),
  ): Promise<PushSubscriptionRecord> {
    const existing = this.subscriptions.get(params.endpoint);
    const record: PushSubscriptionRecord = {
      id: existing?.id ?? this.nextId("psub"),
      accountId: params.accountId,
      endpoint: params.endpoint,
      p256dh: params.p256dh,
      auth: params.auth,
      userAgent: params.userAgent ?? null,
      deviceLabel: params.deviceLabel ?? existing?.deviceLabel ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      lastSeenAt: now,
    };
    this.subscriptions.set(params.endpoint, record);
    return record;
  }

  async deletePushSubscription(accountId: string, endpoint?: string): Promise<number> {
    let deleted = 0;
    for (const [ep, sub] of Array.from(this.subscriptions.entries())) {
      if (sub.accountId === accountId && (!endpoint || ep === endpoint)) {
        this.subscriptions.delete(ep);
        deleted += 1;
      }
    }
    return deleted;
  }

  async deletePushSubscriptionByEndpoint(endpoint: string): Promise<void> {
    this.subscriptions.delete(endpoint);
  }

  async listPushSubscriptionsForAccount(accountId: string): Promise<readonly PushSubscriptionRecord[]> {
    return Array.from(this.subscriptions.values()).filter((s) => s.accountId === accountId);
  }

  async listPushSubscriptionsForPollAudience(pollId: string): Promise<readonly PushSubscriptionRecord[]> {
    const audienceIds = new Set((this.audience.get(pollId) ?? []).map((m) => m.accountId));
    return Array.from(this.subscriptions.values()).filter((s) => audienceIds.has(s.accountId));
  }

  async getNotificationPreferences(accountId: string): Promise<PollNotificationPreferences> {
    return this.preferences.get(accountId) ?? { ...DEFAULT_POLL_NOTIFICATION_PREFERENCES };
  }

  async upsertNotificationPreferences(
    accountId: string,
    preferences: PollNotificationPreferences,
  ): Promise<PollNotificationPreferences> {
    const next = { ...preferences };
    this.preferences.set(accountId, next);
    return next;
  }

  async getScopedNotificationPreferences(
    accountId: string,
    scope?: { groupId?: string; pollId?: string },
  ): Promise<ScopedPollNotificationPreferences> {
    const pollId = scope?.pollId;
    const groupId = scope?.groupId ?? (pollId ? this.polls.get(pollId)?.groupId : undefined);
    if (pollId) {
      const p = this.pollPreferences.get(`${accountId}:${pollId}`);
      if (p) return { preferences: { ...p }, source: "poll", hasOverride: true };
    }
    if (groupId) {
      const g = this.groupPreferences.get(`${accountId}:${groupId}`);
      if (g) return { preferences: { ...g }, source: "group", hasOverride: !pollId };
    }
    const gl = this.preferences.get(accountId);
    if (gl) return { preferences: { ...gl }, source: "global", hasOverride: !pollId && !groupId };
    return { preferences: { ...DEFAULT_POLL_NOTIFICATION_PREFERENCES }, source: "default", hasOverride: false };
  }

  async upsertScopedNotificationPreferences(
    accountId: string,
    preferences: PollNotificationPreferences,
    scope?: { groupId?: string; pollId?: string },
  ): Promise<ScopedPollNotificationPreferences> {
    if (scope?.pollId) {
      this.pollPreferences.set(`${accountId}:${scope.pollId}`, { ...preferences });
      return { preferences: { ...preferences }, source: "poll", hasOverride: true };
    }
    if (scope?.groupId) {
      this.groupPreferences.set(`${accountId}:${scope.groupId}`, { ...preferences });
      return { preferences: { ...preferences }, source: "group", hasOverride: true };
    }
    this.preferences.set(accountId, { ...preferences });
    return { preferences: { ...preferences }, source: "global", hasOverride: true };
  }

  async deleteScopedNotificationPreferences(
    accountId: string,
    scope: { groupId?: string; pollId?: string },
  ): Promise<ScopedPollNotificationPreferences> {
    if (scope.pollId) {
      this.pollPreferences.delete(`${accountId}:${scope.pollId}`);
    } else if (scope.groupId) {
      this.groupPreferences.delete(`${accountId}:${scope.groupId}`);
    }
    return this.getScopedNotificationPreferences(accountId, scope);
  }

  async listPushSubscriptionsForPollActivity(
    pollId: string,
    activityType: PollActivityNotificationType,
    excludeAccountId: string,
  ): Promise<readonly PushSubscriptionRecord[]> {
    const audienceSubs = await this.listPushSubscriptionsForPollAudience(pollId);
    const poll = this.polls.get(pollId);
    const results: PushSubscriptionRecord[] = [];
    for (const sub of audienceSubs) {
      if (sub.accountId === excludeAccountId) continue;
      const resolved = await this.getScopedNotificationPreferences(sub.accountId, {
        groupId: poll?.groupId,
        pollId,
      });
      const prefs = resolved.preferences;
      const enabled =
        activityType === "new_court_proposal"
          ? prefs.notifyNewCourtProposals
          : activityType === "poll_vote"
            ? prefs.notifyPollVotes
            : prefs.notifyNewTimeProposals;
      if (enabled) results.push(sub);
    }
    return results;
  }

  async getNotificationEvent(
    pollId: string,
    eventType: PollNotificationEventType,
  ): Promise<PollNotificationEventRecord | null> {
    return this.events.get(`${pollId}:${eventType}`) ?? null;
  }

  async ensureDeliveryRecord(params: {
    eventId: string;
    subscription: PushSubscriptionRecord;
    now?: Date;
  }): Promise<PollNotificationDeliveryRecord> {
    const now = params.now ?? new Date();
    const key = `${params.eventId}:${params.subscription.endpoint}`;
    const existing = this.deliveries.get(key);
    if (existing) return existing;
    const record: PollNotificationDeliveryRecord = {
      id: this.nextId("pdel"),
      eventId: params.eventId,
      subscriptionId: params.subscription.id,
      accountId: params.subscription.accountId,
      endpoint: params.subscription.endpoint,
      status: "pending",
      httpStatus: null,
      errorMessage: null,
      attempts: 0,
      sentAt: null,
      updatedAt: now,
    };
    this.deliveries.set(key, record);
    return record;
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
    for (const [key, rec] of this.deliveries.entries()) {
      if (rec.id === params.deliveryId) {
        const updated: PollNotificationDeliveryRecord = {
          ...rec,
          status: params.status,
          httpStatus: params.httpStatus ?? null,
          errorMessage: params.errorMessage ?? null,
          attempts: rec.attempts + 1,
          sentAt: params.sentAt ?? null,
          updatedAt: now,
        };
        this.deliveries.set(key, updated);
        return updated;
      }
    }
    throw new Error("Delivery record not found");
  }

  async listDeliveriesForEvent(eventId: string): Promise<readonly PollNotificationDeliveryRecord[]> {
    return Array.from(this.deliveries.values()).filter((d) => d.eventId === eventId);
  }
}

function createFakeDomainRepo(): DomainRepository {
  const group: GroupRecord = {
    id: "grp_1",
    name: "Riverfront Crew",
    createdAt: new Date("2026-12-01T00:00:00Z"),
    ownerAccountId: "acc_host",
  };

  const accounts: Record<string, PlayerAccountRecord> = {
    acc_host: {
      id: "acc_host",
      username: "host",
      name: "Host Alex",
      skillLevel: "intermediate",
      initialRating: 1000,
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
    acc_p1: {
      id: "acc_p1",
      username: "maya",
      name: "Maya",
      skillLevel: "intermediate",
      initialRating: 1000,
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
    acc_p2: {
      id: "acc_p2",
      username: "sam",
      name: "Sam",
      skillLevel: "intermediate",
      initialRating: 1000,
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
    acc_outsider: {
      id: "acc_outsider",
      username: "outsider",
      name: "Outsider",
      skillLevel: "intermediate",
      initialRating: 1000,
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
  };

  const players: PlayerRecord[] = [
    { id: "pl_host", groupId: "grp_1", name: "Host Alex", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: "acc_host", username: "host" },
    { id: "pl_p1", groupId: "grp_1", name: "Maya", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: "acc_p1", username: "maya" },
    { id: "pl_p2", groupId: "grp_1", name: "Sam", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: "acc_p2", username: "sam" },
  ];

  return {
    getGroup: async (groupId: string) => (groupId === group.id ? group : null),
    listPlayers: async (groupId: string) => (groupId === group.id ? players : []),
    isGroupOrganizer: async (groupId: string, accountId: string) =>
      groupId === group.id && accountId === "acc_host",
    getPlayerAccount: async (accountId: string) => accounts[accountId] ?? null,
  } as unknown as DomainRepository;
}

describe("court polls and push alerts", () => {
  it("supports multi-court voting, switching to Can't make it, and host confirmation closing voting", async () => {
    const now = new Date("2026-12-05T10:00:00Z");
    const pollRepo = new InMemoryCourtPollRepository({
      acc_host: "Host Alex",
      acc_p1: "Maya",
      acc_p2: "Sam",
    });
    const sentPayloads: { endpoint: string; payload: PushPayload }[] = [];
    const transport: PushTransport = {
      isConfigured: () => true,
      send: async (sub, payload): Promise<PushSendResult> => {
        sentPayloads.push({ endpoint: sub.endpoint, payload });
        return { ok: true, statusCode: 201 };
      },
    };

    await pollRepo.upsertPushSubscription({
      accountId: "acc_p1",
      endpoint: "https://fcm.googleapis.com/p1",
      p256dh: "k1",
      auth: "a1",
    });
    await pollRepo.upsertPushSubscription({
      accountId: "acc_outsider",
      endpoint: "https://fcm.googleapis.com/outsider",
      p256dh: "k2",
      auth: "a2",
    });

    const deps = {
      domainRepo: createFakeDomainRepo(),
      pollRepo,
      pushTransport: transport,
      now: () => now,
    };

    // Host creates and publishes poll
    const created = await createCourtPoll(deps, "acc_host", {
      groupId: "grp_1",
      title: "Sunday Morning",
      playAt: "2026-12-06T18:30:00Z",
      votingDeadline: "2026-12-06T12:00:00Z",
      options: [
        { courtName: "Riverfront Park", mapUrl: "https://maps.google.com/?q=Riverfront" },
        { courtName: "Oakwood Courts", mapUrl: "https://maps.google.com/?q=Oakwood" },
      ],
      publishImmediately: true,
    });

    expect(created.details.poll.status).toBe("published");
    expect(created.notification?.sentCount).toBe(1);
    expect(sentPayloads).toHaveLength(1);
    expect(sentPayloads[0]?.endpoint).toBe("https://fcm.googleapis.com/p1");
    expect(sentPayloads[0]?.payload.url).toBe(`/g/grp_1/polls/${created.details.poll.id}`);

    const [opt1, opt2] = created.details.options;

    // Eligible player without push permission (acc_p2) can still view and vote for two courts
    const p2View = await getCourtPollForViewer(deps, "acc_p2", created.details.poll.id);
    expect(p2View.details.isVotingOpen).toBe(true);

    const afterTwoCourts = await submitCourtPollResponse(deps, "acc_p2", created.details.poll.id, {
      cantMakeIt: false,
      selectedOptionIds: [opt1!.id, opt2!.id],
    });
    expect(afterTwoCourts.options[0]?.voteCount).toBe(1);
    expect(afterTwoCourts.options[1]?.voteCount).toBe(1);
    expect(afterTwoCourts.cantMakeItCount).toBe(0);

    // Player changes mind and switches to Can't make it
    const afterCantMakeIt = await submitCourtPollResponse(deps, "acc_p2", created.details.poll.id, {
      cantMakeIt: true,
      selectedOptionIds: [],
    });
    expect(afterCantMakeIt.options[0]?.voteCount).toBe(0);
    expect(afterCantMakeIt.options[1]?.voteCount).toBe(0);
    expect(afterCantMakeIt.cantMakeItCount).toBe(1);

    // Outsider cannot view or vote
    await expect(getCourtPollForViewer(deps, "acc_outsider", created.details.poll.id)).rejects.toThrow(PollError);
    await expect(
      submitCourtPollResponse(deps, "acc_outsider", created.details.poll.id, {
        cantMakeIt: false,
        selectedOptionIds: [opt1!.id],
      }),
    ).rejects.toThrow(PollError);

    // Host confirms any proposed court (even with 0 votes) and notifies
    const confirmed = await confirmCourtPoll(deps, "acc_host", created.details.poll.id, {
      confirmedOptionId: opt2!.id,
      notify: true,
    });
    expect(confirmed.details.poll.status).toBe("confirmed");
    expect(confirmed.details.poll.confirmedOptionId).toBe(opt2!.id);
    expect(confirmed.details.isVotingOpen).toBe(false);
    expect(confirmed.notification?.sentCount).toBe(1);
    expect(sentPayloads[1]?.payload.url).toBe(`/g/grp_1/polls/${created.details.poll.id}`);

    // Voting is rejected once confirmed
    await expect(
      submitCourtPollResponse(deps, "acc_p1", created.details.poll.id, {
        cantMakeIt: false,
        selectedOptionIds: [opt1!.id],
      }),
    ).rejects.toThrow("Voting closed");
  });

  it("enforces deadline on server, reuses durable events on retry, and prunes expired subscriptions without blocking others", async () => {
    let currentTime = new Date("2026-12-05T10:00:00Z");
    const pollRepo = new InMemoryCourtPollRepository({
      acc_host: "Host Alex",
      acc_p1: "Maya",
      acc_p2: "Sam",
    });

    await pollRepo.upsertPushSubscription({
      accountId: "acc_p1",
      endpoint: "https://fcm.googleapis.com/expired",
      p256dh: "k1",
      auth: "a1",
    });
    await pollRepo.upsertPushSubscription({
      accountId: "acc_p2",
      endpoint: "https://fcm.googleapis.com/healthy",
      p256dh: "k2",
      auth: "a2",
    });

    const attempts: string[] = [];
    const transport: PushTransport = {
      isConfigured: () => true,
      send: async (sub): Promise<PushSendResult> => {
        attempts.push(sub.endpoint);
        if (sub.endpoint.endsWith("/expired")) {
          return { ok: false, statusCode: 410, expired: true, errorMessage: "Gone" };
        }
        return { ok: true, statusCode: 201 };
      },
    };

    const deps = {
      domainRepo: createFakeDomainRepo(),
      pollRepo,
      pushTransport: transport,
      now: () => currentTime,
    };

    const draft = await createCourtPoll(deps, "acc_host", {
      groupId: "grp_1",
      playAt: "2026-12-06T18:30:00Z",
      votingDeadline: "2026-12-06T12:00:00Z",
      options: [{ courtName: "North Park" }, { courtName: "South Park" }],
      publishImmediately: false,
    });

    const firstPublish = await publishCourtPoll(deps, "acc_host", draft.details.poll.id);
    expect(firstPublish.notification.reusedExistingEvent).toBe(false);
    expect(firstPublish.notification.expiredPrunedCount).toBe(1);
    expect(firstPublish.notification.sentCount).toBe(1);

    // Expired subscription was pruned
    expect(await pollRepo.listPushSubscriptionsForAccount("acc_p1")).toHaveLength(0);
    expect(await pollRepo.listPushSubscriptionsForAccount("acc_p2")).toHaveLength(1);

    // Retrying publish reuses the same event ID and does not duplicate delivery to healthy endpoint
    const retryPublish = await publishCourtPoll(deps, "acc_host", draft.details.poll.id);
    expect(retryPublish.notification.eventId).toBe(firstPublish.notification.eventId);
    expect(retryPublish.notification.reusedExistingEvent).toBe(true);
    expect(retryPublish.notification.alreadySentCount).toBe(1);
    expect(retryPublish.notification.sentCount).toBe(0);
    expect(attempts).toEqual([
      "https://fcm.googleapis.com/expired",
      "https://fcm.googleapis.com/healthy",
    ]);

    // Advance past voting deadline -> server rejects votes
    currentTime = new Date("2026-12-06T12:00:01Z");
    await expect(
      submitCourtPollResponse(deps, "acc_p2", draft.details.poll.id, {
        cantMakeIt: false,
        selectedOptionIds: [draft.details.options[0]!.id],
      }),
    ).rejects.toThrow("Voting deadline has passed.");
  });

  it("allows only the poll creator or group owner to delete a poll", async () => {
    const pollRepo = new InMemoryCourtPollRepository({
      acc_host: "Host",
      acc_org: "Organizer",
      acc_p1: "Player 1",
    });
    const baseDomainRepo = createFakeDomainRepo();
    const domainRepo: DomainRepository = {
      ...baseDomainRepo,
      async isGroupOrganizer(_groupId: string, accountId: string) {
        return accountId === "acc_host" || accountId === "acc_org";
      },
    };
    const deps = {
      domainRepo,
      pollRepo,
      pushTransport: {
        isConfigured: () => false,
        async send() {
          return { ok: false };
        },
      },
      now: () => new Date("2026-12-05T18:00:00Z"),
    };

    const orgPoll = await createCourtPoll(deps, "acc_org", {
      groupId: "grp_1",
      title: "Organizer Poll",
      playAt: "2026-12-06T18:30:00Z",
      votingDeadline: "2026-12-06T12:00:00Z",
      options: [{ courtName: "Court A" }, { courtName: "Court B" }],
      publishImmediately: true,
    });

    // Regular member cannot delete
    await expect(deleteCourtPoll(deps, "acc_p1", orgPoll.details.poll.id)).rejects.toThrow(
      "Only the poll creator or group owner can delete this poll.",
    );

    // Group owner can delete organizer's poll
    await deleteCourtPoll(deps, "acc_host", orgPoll.details.poll.id);
    expect(await pollRepo.getPoll(orgPoll.details.poll.id)).toBeNull();

    // Organizer who created a poll can delete their own poll
    const orgPoll2 = await createCourtPoll(deps, "acc_org", {
      groupId: "grp_1",
      title: "Organizer Poll 2",
      playAt: "2026-12-06T18:30:00Z",
      votingDeadline: "2026-12-06T12:00:00Z",
      options: [{ courtName: "Court A" }, { courtName: "Court B" }],
      publishImmediately: false,
    });
    await deleteCourtPoll(deps, "acc_org", orgPoll2.details.poll.id);
    expect(await pollRepo.getPoll(orgPoll2.details.poll.id)).toBeNull();

    // Another organizer cannot delete a poll created by the owner
    const ownerPoll = await createCourtPoll(deps, "acc_host", {
      groupId: "grp_1",
      title: "Owner Poll",
      playAt: "2026-12-06T18:30:00Z",
      votingDeadline: "2026-12-06T12:00:00Z",
      options: [{ courtName: "Court A" }, { courtName: "Court B" }],
      publishImmediately: true,
    });
    await expect(deleteCourtPoll(deps, "acc_org", ownerPoll.details.poll.id)).rejects.toThrow(
      "Only the poll creator or group owner can delete this poll.",
    );
  });

  it("does not fail poll publish if push transport throws unexpectedly", async () => {
    const pollRepo = new InMemoryCourtPollRepository({
      acc_host: "Host",
      acc_p1: "Player 1",
    });
    await pollRepo.upsertPushSubscription({
      accountId: "acc_p1",
      endpoint: "https://fcm.googleapis.com/broken",
      p256dh: "p256",
      auth: "auth",
    });

    const throwingTransport: PushTransport = {
      isConfigured: () => true,
      async send() {
        throw new Error("Simulated transport crash");
      },
    };

    const deps = {
      domainRepo: createFakeDomainRepo(),
      pollRepo,
      pushTransport: throwingTransport,
      now: () => new Date("2026-12-05T18:00:00Z"),
    };

    const result = await createCourtPoll(deps, "acc_host", {
      groupId: "grp_1",
      playAt: "2026-12-06T18:30:00Z",
      votingDeadline: "2026-12-06T12:00:00Z",
      options: [{ courtName: "Court A" }, { courtName: "Court B" }],
      publishImmediately: true,
    });

    expect(result.details.poll.status).toBe("published");
    expect(result.notification?.failedCount).toBe(1);
  });

  it("lets eligible players suggest courts, reuses saved group courts, and lets host adjust play time on confirm", async () => {
    const pollRepo = new InMemoryCourtPollRepository({
      acc_host: "Host",
      acc_p1: "Player 1",
    });
    const sentPayloads: PushPayload[] = [];
    await pollRepo.upsertPushSubscription({
      accountId: "acc_p1",
      endpoint: "https://fcm.googleapis.com/p1",
      p256dh: "p256",
      auth: "auth",
    });

    const deps = {
      domainRepo: createFakeDomainRepo(),
      pollRepo,
      pushTransport: {
        isConfigured: () => true,
        async send(_sub: PushSubscriptionRecord, payload: PushPayload): Promise<PushSendResult> {
          sentPayloads.push(payload);
          return { ok: true, statusCode: 201 };
        },
      },
      now: () => new Date("2026-12-06T15:00:00Z"),
    };

    const created = await createCourtPoll(deps, "acc_host", {
      groupId: "grp_1",
      title: "Saturday Pickleball",
      playAt: "2026-12-06T17:30:00Z",
      votingDeadline: "2026-12-06T16:30:00Z",
      options: [
        { courtName: "NC State", mapUrl: "https://maps.google.com/?q=ncsu" },
        { courtName: "Courtyards @ Oak" },
      ],
      audienceAccountIds: ["acc_p1"],
      publishImmediately: true,
    });

    // Outside user cannot suggest a court
    await expect(
      addCourtPollOption(deps, "acc_outsider", created.details.poll.id, {
        courtName: "Secret Court",
      }),
    ).rejects.toThrow("Only eligible players or group hosts can suggest courts.");

    // Eligible player suggests a new court with map URL
    const afterSuggest = await addCourtPollOption(deps, "acc_p1", created.details.poll.id, {
      courtName: "McCrimmon Pkwy",
      mapUrl: "https://maps.apple.com/?q=mccrimmon",
    });
    expect(afterSuggest.options).toHaveLength(3);
    expect(afterSuggest.options[2]?.courtName).toBe("McCrimmon Pkwy");
    expect(afterSuggest.options[2]?.mapUrl).toBe("https://maps.apple.com/?q=mccrimmon");

    // Duplicate court suggestion is rejected
    await expect(
      addCourtPollOption(deps, "acc_p1", created.details.poll.id, {
        courtName: "  mcCrimmon pkwy ",
      }),
    ).rejects.toThrow("That court is already on this poll.");

    // Saved group courts returns all deduplicated courts with their map links
    const saved = await listGroupSavedCourts(deps, "grp_1");
    expect(saved.map((c) => c.courtName)).toContain("NC State");
    expect(saved.map((c) => c.courtName)).toContain("McCrimmon Pkwy");
    expect(saved.find((c) => c.courtName === "NC State")?.mapUrl).toBe(
      "https://maps.google.com/?q=ncsu",
    );

    // Host confirms NC State and shifts play time from 17:30Z to 18:15Z
    const confirmed = await confirmCourtPoll(deps, "acc_host", created.details.poll.id, {
      confirmedOptionId: created.details.options[0]!.id,
      notify: true,
      playAt: "2026-12-06T18:15:00Z",
    });
    expect(confirmed.details.poll.status).toBe("confirmed");
    expect(confirmed.details.poll.playAt.toISOString()).toBe("2026-12-06T18:15:00.000Z");
    expect(sentPayloads.at(-1)?.body).toContain("6:15 PM UTC");

    // Cannot suggest courts after confirmation
    await expect(
      addCourtPollOption(deps, "acc_p1", created.details.poll.id, {
        courtName: "Late Court",
      }),
    ).rejects.toThrow("This poll has already been confirmed.");
  });

  it("formats publish and confirm push notifications in the host's local timezone and rejects invalid timezones", async () => {
    const pollRepo = new InMemoryCourtPollRepository({
      acc_host: "Host",
      acc_p1: "Player 1",
    });
    const sentPayloads: PushPayload[] = [];
    await pollRepo.upsertPushSubscription({
      accountId: "acc_p1",
      endpoint: "https://fcm.googleapis.com/p1-tz",
      p256dh: "p256",
      auth: "auth",
    });

    const deps = {
      domainRepo: createFakeDomainRepo(),
      pollRepo,
      pushTransport: {
        isConfigured: () => true,
        async send(_sub: PushSubscriptionRecord, payload: PushPayload): Promise<PushSendResult> {
          sentPayloads.push(payload);
          return { ok: true, statusCode: 201 };
        },
      },
      now: () => new Date("2026-12-06T15:00:00Z"),
    };

    await expect(
      createCourtPoll(deps, "acc_host", {
        groupId: "grp_1",
        playAt: "2026-12-06T23:30:00Z",
        votingDeadline: "2026-12-06T17:00:00Z",
        options: [{ courtName: "Court A" }, { courtName: "Court B" }],
        audienceAccountIds: ["acc_p1"],
        publishImmediately: true,
        timeZone: "Not/A_Real_Zone",
      }),
    ).rejects.toThrow();

    const created = await createCourtPoll(deps, "acc_host", {
      groupId: "grp_1",
      title: "Evening Rally",
      playAt: "2026-12-06T23:30:00Z",
      votingDeadline: "2026-12-06T17:00:00Z",
      options: [{ courtName: "Court A" }, { courtName: "Court B" }],
      audienceAccountIds: ["acc_p1"],
      publishImmediately: true,
      timeZone: "America/New_York",
    });

    expect(sentPayloads[0]?.title).toBe("Evening Rally");
    expect(sentPayloads[0]?.body).toContain("6:30 PM");
    expect(sentPayloads[0]?.body.toLowerCase()).toContain("today");
    expect(sentPayloads[0]?.body).not.toContain("UTC");

    await confirmCourtPoll(deps, "acc_host", created.details.poll.id, {
      confirmedOptionId: created.details.options[0]!.id,
      notify: true,
      timeZone: "America/New_York",
    });

    expect(sentPayloads[1]?.body).toContain("6:30 PM EST (Sun, Dec 6)");
    expect(sentPayloads[1]?.body).not.toContain("UTC");

    // Untitled poll defaults notification title to group name and formats relative days (tomorrow / in X days)
    const tomorrowPoll = await createCourtPoll(deps, "acc_host", {
      groupId: "grp_1",
      playAt: "2026-12-07T23:30:00Z",
      votingDeadline: "2026-12-07T17:00:00Z",
      options: [{ courtName: "Court A" }, { courtName: "Court B" }],
      audienceAccountIds: ["acc_p1"],
      publishImmediately: true,
      timeZone: "America/New_York",
    });
    expect(tomorrowPoll.details.poll.title).toBeNull();
    expect(sentPayloads[2]?.title).toBe("Riverfront Crew");
    expect(sentPayloads[2]?.body).toContain("6:30 PM");
    expect(sentPayloads[2]?.body.toLowerCase()).toContain("tomorrow");

    await createCourtPoll(deps, "acc_host", {
      groupId: "grp_1",
      playAt: "2026-12-09T23:30:00Z",
      votingDeadline: "2026-12-09T17:00:00Z",
      options: [{ courtName: "Court A" }, { courtName: "Court B" }],
      audienceAccountIds: ["acc_p1"],
      publishImmediately: true,
      timeZone: "America/New_York",
    });
    expect(sentPayloads[3]?.title).toBe("Riverfront Crew");
    expect(sentPayloads[3]?.body).toContain("6:30 PM");
    expect(sentPayloads[3]?.body.toLowerCase()).toContain("in 3 days");
  });

  it("rotates publish notification copy across all templates and falls back to short dates for distant days", () => {
    const now = new Date("2026-12-06T12:00:00Z");
    const timeZone = "America/New_York";

    expect(formatRelativeNotificationDay(new Date("2026-12-06T23:30:00Z"), now, timeZone)).toBe("today");
    expect(formatRelativeNotificationDay(new Date("2026-12-07T23:30:00Z"), now, timeZone)).toBe("tomorrow");
    expect(formatRelativeNotificationDay(new Date("2026-12-09T23:30:00Z"), now, timeZone)).toBe("in 3 days");
    expect(formatRelativeNotificationDay(new Date("2026-12-13T23:30:00Z"), now, timeZone)).toBe("in 7 days");
    expect(formatRelativeNotificationDay(new Date("2026-12-20T23:30:00Z"), now, timeZone)).toBe("on Dec 20");

    const basePoll = {
      id: "poll_rotation",
      groupId: "grp_1",
      pollType: "vote" as const,
      title: "Evening Rally",
      playAt: new Date("2026-12-07T23:30:00Z"),
      votingDeadline: new Date("2026-12-07T17:00:00Z"),
    };

    const renderedTomorrow = PUBLISH_NOTIFICATION_TEMPLATES.map((_, variantIndex) =>
      buildPublishNotificationCopy({
        groupName: "Riverfront Crew",
        senderName: "Alex",
        poll: basePoll,
        timeZone,
        now,
        variantIndex,
      }).body,
    );

    expect(renderedTomorrow).toEqual([
      "Alex is proposing pickleball at 6:30 PM tomorrow. Vote now?",
      "Alex's cooking up a game! Can you make tomorrow at 6:30 PM?",
      "Dink appointment? Alex proposed tomorrow at 6:30 PM.",
      "The court awaits! Are you in for tomorrow at 6:30 PM?",
      "It's kind of a big dill. Pickleball tomorrow at 6:30 PM?",
      "Your social calendar called. Pickleball tomorrow at 6:30 PM?",
      "Paddles up! Alex wants to play tomorrow at 6:30 PM.",
      "There's a court with your name on it. Tomorrow at 6:30 PM!",
      "Let's relish the opportunity! Alex proposed tomorrow at 6:30 PM.",
      "Don't leave Alex hanging! Can you make tomorrow at 6:30 PM?",
      "The paddles are calling. Pickleball tomorrow at 6:30 PM?",
      "Ready to get in a pickle? Alex proposed tomorrow at 6:30 PM.",
      "So... pickleball tomorrow at 6:30 PM. You coming?",
    ]);

    const farOutPoll = {
      ...basePoll,
      playAt: new Date("2026-12-20T23:30:00Z"),
      votingDeadline: new Date("2026-12-20T17:00:00Z"),
    };

    expect(
      buildPublishNotificationCopy({
        groupName: "Riverfront Crew",
        senderName: "Alex",
        poll: farOutPoll,
        timeZone,
        now,
        variantIndex: 1,
      }).body,
    ).toBe("Alex's cooking up a game! Can you make Dec 20 at 6:30 PM?");

    expect(
      buildPublishNotificationCopy({
        groupName: "Riverfront Crew",
        senderName: "Alex",
        poll: farOutPoll,
        timeZone,
        now,
        variantIndex: 7,
      }).body,
    ).toBe("There's a court with your name on it. Dec 20 at 6:30 PM!");
  });

  it("delivers push notifications in bounded parallel batches with accurate mixed-outcome counts", async () => {
    const pollRepo = new InMemoryCourtPollRepository({
      acc_host: "Host",
      acc_p1: "Player 1",
    });
    for (let i = 0; i < 10; i += 1) {
      await pollRepo.upsertPushSubscription({
        accountId: "acc_p1",
        endpoint: `https://fcm.googleapis.com/device-${i}`,
        p256dh: "p256",
        auth: "auth",
      });
    }

    let inFlight = 0;
    let maxInFlight = 0;
    const deps = {
      domainRepo: createFakeDomainRepo(),
      pollRepo,
      pushTransport: {
        isConfigured: () => true,
        async send(sub: PushSubscriptionRecord): Promise<PushSendResult> {
          inFlight += 1;
          maxInFlight = Math.max(maxInFlight, inFlight);
          await new Promise((resolve) => setTimeout(resolve, 5));
          inFlight -= 1;
          if (sub.endpoint.endsWith("device-3")) {
            return { ok: false, statusCode: 410, expired: true, errorMessage: "Gone" };
          }
          if (sub.endpoint.endsWith("device-7")) {
            return { ok: false, statusCode: 500, errorMessage: "Server error" };
          }
          return { ok: true, statusCode: 201 };
        },
      },
      now: () => new Date("2026-12-06T15:00:00Z"),
    };

    const result = await createCourtPoll(deps, "acc_host", {
      groupId: "grp_1",
      playAt: "2026-12-06T23:30:00Z",
      votingDeadline: "2026-12-06T17:00:00Z",
      options: [{ courtName: "Court A" }, { courtName: "Court B" }],
      audienceAccountIds: ["acc_p1"],
      publishImmediately: true,
    });

    expect(maxInFlight).toBeGreaterThan(1);
    expect(maxInFlight).toBeLessThanOrEqual(8);
    expect(result.notification).toMatchObject({
      targetedSubscriptions: 10,
      sentCount: 8,
      failedCount: 1,
      expiredPrunedCount: 1,
    });
  });

  it("batches PostgresCourtPollRepository.listGroupPolls into 5 queries regardless of poll count", async () => {
    const executedQueries: string[] = [];
    const fakeSql = (async (strings: TemplateStringsArray) => {
      const query = strings.join("?").replace(/\s+/g, " ").trim();
      executedQueries.push(query);

      if (query.includes("from court_polls where group_id =")) {
        return [
          {
            id: "poll_1",
            group_id: "grp_1",
            created_by_account_id: "acc_host",
            title: "Poll 1",
            play_at: "2026-12-07T18:00:00.000Z",
            voting_deadline: "2026-12-07T12:00:00.000Z",
            status: "published",
            published_at: "2026-12-06T15:00:00.000Z",
            confirmed_option_id: null,
            confirmed_at: null,
            confirmed_by_account_id: null,
            created_at: "2026-12-06T15:00:00.000Z",
            updated_at: "2026-12-06T15:00:00.000Z",
          },
          {
            id: "poll_2",
            group_id: "grp_1",
            created_by_account_id: "acc_host",
            title: "Poll 2",
            play_at: "2026-12-08T18:00:00.000Z",
            voting_deadline: "2026-12-08T12:00:00.000Z",
            status: "draft",
            published_at: null,
            confirmed_option_id: null,
            confirmed_at: null,
            confirmed_by_account_id: null,
            created_at: "2026-12-06T14:00:00.000Z",
            updated_at: "2026-12-06T14:00:00.000Z",
          },
        ];
      }
      if (query.includes("from court_poll_options")) {
        return [
          {
            id: "popt_1",
            poll_id: "poll_1",
            court_name: "Court A",
            map_url: null,
            sort_order: 0,
            created_at: "2026-12-06T15:00:00.000Z",
          },
          {
            id: "popt_2",
            poll_id: "poll_2",
            court_name: "Court B",
            map_url: null,
            sort_order: 0,
            created_at: "2026-12-06T14:00:00.000Z",
          },
        ];
      }
      if (query.includes("from court_poll_audience")) {
        return [
          {
            poll_id: "poll_1",
            account_id: "acc_host",
            added_at: "2026-12-06T15:00:00.000Z",
            name: "Host",
            username: "host",
          },
          {
            poll_id: "poll_2",
            account_id: "acc_host",
            added_at: "2026-12-06T14:00:00.000Z",
            name: "Host",
            username: "host",
          },
        ];
      }
      return [];
    }) as unknown as import("postgres").Sql;

    const repo = new PostgresCourtPollRepository(fakeSql);
    const polls = await repo.listGroupPolls("grp_1", new Date("2026-12-06T16:00:00Z"));

    expect(polls).toHaveLength(2);
    expect(polls[0]?.poll.id).toBe("poll_1");
    expect(polls[0]?.options[0]?.courtName).toBe("Court A");
    expect(polls[1]?.poll.id).toBe("poll_2");
    expect(polls[1]?.options[0]?.courtName).toBe("Court B");
    expect(executedQueries).toHaveLength(5);
  });

  it("WebPushTransport sends encrypted VAPID requests via fetch without Node https.request", async () => {
    const webpush =
      (webpushNamespace as unknown as { default?: typeof webpushNamespace }).default ??
      webpushNamespace;
    const vapidKeys = webpush.generateVAPIDKeys();
    const clientEcdh = createECDH("prime256v1");
    clientEcdh.generateKeys();

    const prevPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const prevPrivate = process.env.VAPID_PRIVATE_KEY;
    const prevSubject = process.env.VAPID_SUBJECT;
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = vapidKeys.publicKey;
    process.env.VAPID_PRIVATE_KEY = vapidKeys.privateKey;
    process.env.VAPID_SUBJECT = "https://db-pickleball.nathanglen.workers.dev";

    try {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response("", { status: 201 }))
        .mockResolvedValueOnce(new Response("Gone", { status: 410 }));

      const transport = new WebPushTransport(fetchMock);
      const sub: PushSubscriptionRecord = {
        id: "psub_1",
        accountId: "acc_p1",
        endpoint: "https://web.push.apple.com/test-endpoint",
        p256dh: clientEcdh.getPublicKey().toString("base64url"),
        auth: randomBytes(16).toString("base64url"),
        userAgent: null,
        deviceLabel: "iPhone",
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSeenAt: new Date(),
      };
      const payload: PushPayload = {
        title: "Court confirmed: Riva",
        body: "DB Pickleball is playing at Riva.",
        url: "/g/grp_1/polls/poll_1",
        tag: "pevt_1",
        pollId: "poll_1",
        eventId: "pevt_1",
      };

      const okResult = await transport.send(sub, payload);
      expect(okResult).toEqual({ ok: true, statusCode: 201 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = fetchMock.mock.calls[0]!;
      expect(calledUrl).toBe(sub.endpoint);
      expect(calledInit?.method).toBe("POST");
      expect(calledInit?.body).toBeInstanceOf(Uint8Array);
      const sentHeaders = calledInit?.headers as Record<string, string>;
      expect(sentHeaders.Authorization).toMatch(/^vapid /i);
      expect(sentHeaders["Content-Length"]).toBeUndefined();

      const expiredResult = await transport.send(sub, payload);
      expect(expiredResult).toEqual({
        ok: false,
        statusCode: 410,
        expired: true,
        errorMessage: "Gone",
      });
    } finally {
      if (prevPublic === undefined) delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      else process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = prevPublic;
      if (prevPrivate === undefined) delete process.env.VAPID_PRIVATE_KEY;
      else process.env.VAPID_PRIVATE_KEY = prevPrivate;
      if (prevSubject === undefined) delete process.env.VAPID_SUBJECT;
      else process.env.VAPID_SUBJECT = prevSubject;
    }
  });

  it("selects only active/upcoming polls for overview and home banners, ordering open voting soonest-deadline first", async () => {
    const now = new Date("2026-12-10T12:00:00Z");
    const pollRepo = new InMemoryCourtPollRepository({ acc_host: "Host" });
    const make = async (
      title: string,
      playAt: string,
      votingDeadline: string,
      mode: "draft" | "published" | "confirmed",
    ) => {
      const created = await pollRepo.createPoll(
        {
          groupId: "grp_1",
          createdByAccountId: "acc_host",
          title,
          playAt: new Date(playAt),
          votingDeadline: new Date(votingDeadline),
          options: [
            { courtName: "Court A", mapUrl: null },
            { courtName: "Court B", mapUrl: null },
          ],
          audienceAccountIds: ["acc_host"],
        },
        now,
      );
      if (mode !== "draft") {
        await pollRepo.publishPollAndEnsureEvent({
          pollId: created.poll.id,
          actorAccountId: "acc_host",
          title,
          body: "body",
          url: "/g/grp_1",
          now,
        });
      }
      if (mode === "confirmed") {
        await pollRepo.confirmPollAndEnsureEvent({
          pollId: created.poll.id,
          confirmedOptionId: created.options[0]!.id,
          actorAccountId: "acc_host",
          notify: false,
          buildNotification: () => ({ title, body: "body", url: "/g/grp_1" }),
          now,
        });
      }
      return (await pollRepo.getPollDetails(created.poll.id, now))!;
    };

    const draft = await make("Draft Poll", "2026-12-12T18:00:00Z", "2026-12-12T12:00:00Z", "draft");
    const openLater = await make("Open Later", "2026-12-12T18:00:00Z", "2026-12-11T18:00:00Z", "published");
    const openSoon = await make("Open Soon", "2026-12-12T20:00:00Z", "2026-12-10T15:00:00Z", "published");
    const confirmedUpcoming = await make("Confirmed Upcoming", "2026-12-11T16:00:00Z", "2026-12-10T10:00:00Z", "confirmed");
    const confirmedPast = await make("Confirmed Past", "2026-12-10T09:00:00Z", "2026-12-09T18:00:00Z", "confirmed");

    const selected = selectActiveOrUpcomingPolls(
      [draft, openLater, openSoon, confirmedUpcoming, confirmedPast],
      now,
    );
    expect(selected.map((p) => p.poll.title)).toEqual([
      "Open Soon",
      "Open Later",
      "Confirmed Upcoming",
    ]);
  });

  it("selects only active non-expired votable polls for the account on the home page", async () => {
    const now = new Date("2026-12-10T12:00:00Z");
    const pollRepo = new InMemoryCourtPollRepository({
      acc_host: "Host",
      acc_player: "Player",
    });

    const make = async (
      title: string,
      playAt: string,
      votingDeadline: string,
      mode: "draft" | "published" | "confirmed",
      audienceIds: string[] = ["acc_host", "acc_player"],
    ) => {
      const created = await pollRepo.createPoll(
        {
          groupId: "grp_1",
          createdByAccountId: "acc_host",
          title,
          playAt: new Date(playAt),
          votingDeadline: new Date(votingDeadline),
          audienceAccountIds: audienceIds,
          options: [
            { courtName: "Court A", mapUrl: null },
            { courtName: "Court B", mapUrl: null },
          ],
        },
        now,
      );
      if (mode !== "draft") {
        await pollRepo.publishPollAndEnsureEvent({
          pollId: created.poll.id,
          actorAccountId: "acc_host",
          title,
          body: "body",
          url: "/g/grp_1",
          now,
        });
      }
      if (mode === "confirmed") {
        await pollRepo.confirmPollAndEnsureEvent({
          pollId: created.poll.id,
          confirmedOptionId: created.options[0]!.id,
          actorAccountId: "acc_host",
          notify: false,
          buildNotification: () => ({ title, body: "body", url: "/g/grp_1" }),
          now,
        });
      }
      return (await pollRepo.getPollDetails(created.poll.id, now))!;
    };

    const draft = await make("Draft Poll", "2026-12-12T18:00:00Z", "2026-12-12T12:00:00Z", "draft");
    const openLater = await make("Open Later", "2026-12-12T18:00:00Z", "2026-12-11T18:00:00Z", "published");
    const openSoon = await make("Open Soon", "2026-12-12T20:00:00Z", "2026-12-10T15:00:00Z", "published");
    const expiredDeadlineUpcomingPlay = await make(
      "Expired Voting",
      "2026-12-12T18:00:00Z",
      "2026-12-10T11:00:00Z",
      "published",
    );
    const notInAudience = await make(
      "Other Players Only",
      "2026-12-12T18:00:00Z",
      "2026-12-10T16:00:00Z",
      "published",
      ["acc_host"],
    );
    const confirmedUpcoming = await make("Confirmed Upcoming", "2026-12-11T16:00:00Z", "2026-12-10T18:00:00Z", "confirmed");
    const confirmedPast = await make("Confirmed Past", "2026-12-10T09:00:00Z", "2026-12-09T18:00:00Z", "confirmed");

    const selected = selectActiveVotablePollsForAccount(
      [
        draft,
        openLater,
        openSoon,
        expiredDeadlineUpcomingPlay,
        notInAudience,
        confirmedUpcoming,
        confirmedPast,
      ],
      "acc_player",
      now,
    );
    expect(selected.map((p) => p.poll.title)).toEqual(["Open Soon", "Open Later"]);
  });

  it("autofills new poll defaults from the group's last poll while keeping dates in the future", () => {
    const now = new Date(2026, 11, 18, 10, 0, 0); // Dec 18, 2026 10:00 local
    const prevPlay = new Date(2026, 11, 11, 19, 15, 0); // 7:15 PM
    const prevDeadline = new Date(2026, 11, 11, 15, 15, 0); // 4h before play

    const prefilled = buildInitialPollFormDefaults(
      {
        title: "Friday Rotation",
        playAtIso: prevPlay.toISOString(),
        votingDeadlineIso: prevDeadline.toISOString(),
        options: [
          {
            courtName: "NC State",
            address: "2101 Hillsborough St, Raleigh",
            latitude: 35.7877,
            longitude: -78.6705,
            mapUrl: "https://maps.google.com/?q=ncstate",
          },
          { courtName: "Courtyards @ Oak", address: null, latitude: null, longitude: null, mapUrl: null },
          { courtName: "McCrimmon Pkwy", address: null, latitude: null, longitude: null, mapUrl: null },
        ],
      },
      now,
    );

    expect(prefilled.prefilledFromLastPoll).toBe(true);
    expect(prefilled.title).toBe("Friday Rotation");
    expect(prefilled.playAt).toBe("2026-12-19T19:15");
    expect(prefilled.votingDeadline).toBe("2026-12-19T15:15");
    expect(prefilled.options).toEqual([
      {
        courtName: "NC State",
        address: "2101 Hillsborough St, Raleigh",
        latitude: 35.7877,
        longitude: -78.6705,
        playAt: "2026-12-19T19:15",
      },
      {
        courtName: "Courtyards @ Oak",
        address: null,
        latitude: null,
        longitude: null,
        playAt: "2026-12-19T19:15",
      },
      {
        courtName: "McCrimmon Pkwy",
        address: null,
        latitude: null,
        longitude: null,
        playAt: "2026-12-19T19:15",
      },
    ]);

    const fresh = buildInitialPollFormDefaults(null, now);
    expect(fresh.prefilledFromLastPoll).toBe(false);
    expect(fresh.title).toBe("");
    expect(fresh.playAt).toBe("2026-12-19T18:30");
    expect(fresh.votingDeadline).toBe("2026-12-19T12:00");
    expect(fresh.options).toEqual([
      { courtName: "", address: null, latitude: null, longitude: null, playAt: "2026-12-19T18:30" },
      { courtName: "", address: null, latitude: null, longitude: null, playAt: "2026-12-19T18:30" },
    ]);
  });

  it("lets any group member create an Open Signup poll, auto-joins creator, supports multi-slot signups & adding slots, and blocks single-venue confirm", async () => {
    const now = new Date("2026-12-10T10:00:00Z");
    const pollRepo = new InMemoryCourtPollRepository({
      acc_host: "Host",
      acc_p1: "Alex",
      acc_p2: "Sam",
    });
    const deps = {
      domainRepo: createFakeDomainRepo(),
      pollRepo,
      pushTransport: {
        isConfigured: () => false,
        send: async () => ({ ok: false }),
      },
      now: () => now,
    };

    // Regular member cannot create a Vote poll
    await expect(
      createCourtPoll(deps, "acc_p1", {
        groupId: "grp_1",
        pollType: "vote",
        playAt: "2026-12-11T18:00:00Z",
        votingDeadline: "2026-12-11T12:00:00Z",
        options: [{ courtName: "NC State" }, { courtName: "Oak" }],
        publishImmediately: true,
      }),
    ).rejects.toThrow(/host or organizer/i);

    // Regular member CAN create and publish an Open Signup poll with 1 slot
    const created = await createCourtPoll(deps, "acc_p1", {
      groupId: "grp_1",
      pollType: "open_signup",
      title: "Friday Open Courts",
      options: [{ courtName: "NC State", playAt: "2026-12-11T18:00:00Z" }],
      publishImmediately: true,
    });
    expect(created.details.poll.pollType).toBe("open_signup");
    expect(created.details.poll.status).toBe("published");
    // Creator is automatically signed up for their initial slot
    expect(created.details.options[0]?.voteCount).toBe(1);
    expect(created.details.options[0]?.voterNames).toEqual(["Alex"]);

    // Another member adds the SAME court at a DIFFERENT time
    const withSecondSlot = await addCourtPollOption(deps, "acc_p2", created.details.poll.id, {
      courtName: "NC State",
      playAt: "2026-12-11T19:30:00Z",
    });
    expect(withSecondSlot.options).toHaveLength(2);
    expect(withSecondSlot.poll.votingDeadline.toISOString()).toBe("2026-12-11T19:30:00.000Z");

    // Exact duplicate court + time is rejected
    await expect(
      addCourtPollOption(deps, "acc_p2", created.details.poll.id, {
        courtName: "nc state",
        playAt: "2026-12-11T18:00:00Z",
      }),
    ).rejects.toThrow(/already listed/i);

    // Member signs up for MULTIPLE slots
    const multiSignup = await submitCourtPollResponse(deps, "acc_p2", created.details.poll.id, {
      cantMakeIt: false,
      selectedOptionIds: withSecondSlot.options.map((o) => o.id),
    });
    expect(multiSignup.options[0]?.voterNames).toEqual(["Alex", "Sam"]);
    expect(multiSignup.options[1]?.voterNames).toEqual(["Sam"]);

    // Confirming a single venue is blocked on Open Signup polls
    await expect(
      confirmCourtPoll(deps, "acc_host", created.details.poll.id, {
        confirmedOptionId: multiSignup.options[0]!.id,
      }),
    ).rejects.toThrow(/open signup/i);
  });

  it("lets eligible players suggest and vote on alternate play times while blocking outsiders", async () => {
    const now = new Date("2026-12-10T10:00:00Z");
    const pollRepo = new InMemoryCourtPollRepository({
      acc_host: "Host",
      acc_p1: "Alex",
      acc_p2: "Sam",
    });
    const deps = {
      domainRepo: createFakeDomainRepo(),
      pollRepo,
      pushTransport: {
        isConfigured: () => false,
        send: async () => ({ ok: false }),
      },
      now: () => now,
    };

    const { details: created } = await createCourtPoll(deps, "acc_host", {
      groupId: "grp_1",
      pollType: "vote",
      title: "Evening Games",
      playAt: "2026-12-11T18:00:00Z",
      votingDeadline: "2026-12-11T12:00:00Z",
      options: [{ courtName: "Riverfront Park" }, { courtName: "Southern Boundaries Park" }],
      publishImmediately: true,
    });

    // Rejects proposing the exact same play time
    await expect(
      suggestCourtPollTime(deps, "acc_p1", created.poll.id, {
        playAt: "2026-12-11T18:00:00Z",
      }),
    ).rejects.toThrow(/already the current proposed play time/i);

    // Outsider cannot suggest a time
    await expect(
      suggestCourtPollTime(deps, "acc_outsider", created.poll.id, {
        playAt: "2026-12-11T19:00:00Z",
      }),
    ).rejects.toThrow(/eligible players/i);

    // Eligible player suggests 7:00 PM (auto-votes for themselves)
    const afterSuggest = await suggestCourtPollTime(deps, "acc_p1", created.poll.id, {
      playAt: "2026-12-11T19:00:00Z",
    });
    expect(afterSuggest.timeSuggestions).toHaveLength(1);
    expect(afterSuggest.timeSuggestions[0]?.voteCount).toBe(1);
    expect(afterSuggest.timeSuggestions[0]?.voterNames).toEqual(["Alex"]);

    const suggestionId = afterSuggest.timeSuggestions[0]!.id;

    // Another player upvotes it
    const afterUpvote = await toggleCourtPollTimeVote(deps, "acc_p2", created.poll.id, suggestionId);
    expect(afterUpvote.timeSuggestions[0]?.voteCount).toBe(2);
    expect(afterUpvote.timeSuggestions[0]?.voterNames).toEqual(["Alex", "Sam"]);

    // Toggling again removes Sam's vote
    const afterUnvote = await toggleCourtPollTimeVote(deps, "acc_p2", created.poll.id, suggestionId);
    expect(afterUnvote.timeSuggestions[0]?.voteCount).toBe(1);
    expect(afterUnvote.timeSuggestions[0]?.voterNames).toEqual(["Alex"]);

    // Another player cannot remove Alex's suggested time
    await expect(
      deleteCourtPollTimeSuggestion(deps, "acc_p2", created.poll.id, suggestionId),
    ).rejects.toThrow(/only the person who suggested/i);

    // Alex can remove their own suggested time
    const afterDelete = await deleteCourtPollTimeSuggestion(
      deps,
      "acc_p1",
      created.poll.id,
      suggestionId,
    );
    expect(afterDelete.timeSuggestions).toHaveLength(0);
  });

  it("respects per-user notification preferences for court proposals, votes, and new times while always sending final confirmations", async () => {
    const now = new Date("2026-12-10T10:00:00Z");
    const pollRepo = new InMemoryCourtPollRepository({
      acc_host: "Host Alex",
      acc_p1: "Maya",
      acc_p2: "Sam",
    });
    const sent: { accountId: string; payload: PushPayload }[] = [];
    await pollRepo.upsertPushSubscription({
      accountId: "acc_p1",
      endpoint: "https://fcm.googleapis.com/maya",
      p256dh: "p256",
      auth: "auth",
    });
    await pollRepo.upsertPushSubscription({
      accountId: "acc_p2",
      endpoint: "https://fcm.googleapis.com/sam",
      p256dh: "p256",
      auth: "auth",
    });

    // Maya opts into votes ONLY; turns off court & time proposals
    await pollRepo.upsertNotificationPreferences("acc_p1", {
      notifyNewCourtProposals: false,
      notifyPollVotes: true,
      notifyNewTimeProposals: false,
    });
    // Sam turns off ALL optional activity notifications
    await pollRepo.upsertNotificationPreferences("acc_p2", {
      notifyNewCourtProposals: false,
      notifyPollVotes: false,
      notifyNewTimeProposals: false,
    });

    const deps = {
      domainRepo: createFakeDomainRepo(),
      pollRepo,
      pushTransport: {
        isConfigured: () => true,
        async send(sub: PushSubscriptionRecord, payload: PushPayload): Promise<PushSendResult> {
          sent.push({ accountId: sub.accountId, payload });
          return { ok: true, statusCode: 201 };
        },
      },
      now: () => now,
    };

    const { details: created } = await createCourtPoll(deps, "acc_host", {
      groupId: "grp_1",
      playAt: "2026-12-11T18:00:00Z",
      votingDeadline: "2026-12-11T12:00:00Z",
      options: [{ courtName: "Riverfront Park" }, { courtName: "Southern Boundaries Park" }],
      publishImmediately: true,
    });
    sent.length = 0;

    // Host proposes a new court -> neither Maya nor Sam opted in
    await addCourtPollOption(deps, "acc_host", created.poll.id, {
      courtName: "Whippoorwill Park",
    });
    expect(sent).toHaveLength(0);

    // Sam enables court & time proposals -> receives them when Maya acts
    await pollRepo.upsertNotificationPreferences("acc_p2", {
      notifyNewCourtProposals: true,
      notifyPollVotes: false,
      notifyNewTimeProposals: true,
    });

    await addCourtPollOption(deps, "acc_p1", created.poll.id, {
      courtName: "Garrett Road Park",
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.accountId).toBe("acc_p2");
    expect(sent[0]?.payload.body).toContain("Maya proposed Garrett Road Park");
    sent.length = 0;

    // Sam votes -> Maya opted in for votes, Sam excluded as actor
    await submitCourtPollResponse(deps, "acc_p2", created.poll.id, {
      cantMakeIt: false,
      selectedOptionIds: [created.options[0]!.id],
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.accountId).toBe("acc_p1");
    expect(sent[0]?.payload.body).toContain("Sam voted on the poll");
    sent.length = 0;

    // Maya suggests a new time -> Sam opted in, Maya excluded as actor
    await suggestCourtPollTime(deps, "acc_p1", created.poll.id, {
      playAt: "2026-12-11T19:00:00Z",
      timeZone: "UTC",
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.accountId).toBe("acc_p2");
    expect(sent[0]?.payload.body).toContain("Maya proposed a new time: 7:00 PM tomorrow");
    sent.length = 0;

    // Both disable all optional alerts -> final confirmation is STILL sent to both!
    await pollRepo.upsertNotificationPreferences("acc_p1", {
      notifyNewCourtProposals: false,
      notifyPollVotes: false,
      notifyNewTimeProposals: false,
    });
    await pollRepo.upsertNotificationPreferences("acc_p2", {
      notifyNewCourtProposals: false,
      notifyPollVotes: false,
      notifyNewTimeProposals: false,
    });

    // Per-group and per-poll overrides cascade over global defaults and reset cleanly
    const globalOff = {
      notifyNewCourtProposals: false,
      notifyPollVotes: false,
      notifyNewTimeProposals: false,
    };
    await pollRepo.upsertScopedNotificationPreferences("acc_p1", globalOff);

    // Group override turns on poll votes for grp_1
    const groupSaved = await pollRepo.upsertScopedNotificationPreferences(
      "acc_p1",
      { notifyNewCourtProposals: false, notifyPollVotes: true, notifyNewTimeProposals: false },
      { groupId: "grp_1" },
    );
    expect(groupSaved.source).toBe("group");
    expect(groupSaved.hasOverride).toBe(true);

    const pollInherited = await pollRepo.getScopedNotificationPreferences("acc_p1", {
      groupId: "grp_1",
      pollId: created.poll.id,
    });
    expect(pollInherited.source).toBe("group");
    expect(pollInherited.hasOverride).toBe(false);
    expect(pollInherited.preferences.notifyPollVotes).toBe(true);

    // Per-poll override turns poll votes back off for just this poll
    const pollSaved = await pollRepo.upsertScopedNotificationPreferences(
      "acc_p1",
      globalOff,
      { groupId: "grp_1", pollId: created.poll.id },
    );
    expect(pollSaved.source).toBe("poll");
    expect(pollSaved.hasOverride).toBe(true);

    // Resetting poll override falls back to the group override
    const afterPollReset = await pollRepo.deleteScopedNotificationPreferences("acc_p1", {
      groupId: "grp_1",
      pollId: created.poll.id,
    });
    expect(afterPollReset.source).toBe("group");
    expect(afterPollReset.preferences.notifyPollVotes).toBe(true);

    // Resetting group override falls back to global default
    const afterGroupReset = await pollRepo.deleteScopedNotificationPreferences("acc_p1", {
      groupId: "grp_1",
    });
    expect(afterGroupReset.source).toBe("global");
    expect(afterGroupReset.preferences.notifyPollVotes).toBe(false);

    await confirmCourtPoll(deps, "acc_host", created.poll.id, {
      confirmedOptionId: created.options[0]!.id,
      notify: true,
    });
    expect(sent.map((s) => s.accountId).sort()).toEqual(["acc_p1", "acc_p2"]);
  });

  it("formats poll dates relatively for today, tomorrow, in 2 days, yesterday, and falls back to short date", () => {
    const now = new Date(2026, 11, 19, 10, 0, 0); // Dec 19, 2026
    expect(formatRelativePollDate(new Date(2026, 11, 19, 18, 30), now)).toBe("Today");
    expect(formatRelativePollDate(new Date(2026, 11, 20, 12, 0), now)).toBe("Tomorrow");
    expect(formatRelativePollDate(new Date(2026, 11, 21, 9, 0), now)).toBe("In 2 days");
    expect(formatRelativePollDate(new Date(2026, 11, 18, 20, 0), now)).toBe("Yesterday");
    expect(formatRelativePollDate(new Date(2026, 11, 25, 18, 0), now)).toMatch(/Dec\s+25|25/);
  });
});
