import { buildPollDetails } from "@/lib/polls/details";
import { PollError } from "@/lib/polls/errors";
import type {
  ConfirmPollResult,
  CourtPollRepository,
  CreatePollParams,
  PublishPollResult,
  SaveExpoPushTokenParams,
  UpsertPushSubscriptionParams,
} from "@/lib/polls/repository";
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

/** Polls, push devices and alert settings in memory, for tests. */
export class InMemoryCourtPollRepository implements CourtPollRepository {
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
  private deviceIds = new Map<string, string>();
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
      transport: "web",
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

  async saveExpoPushToken(params: SaveExpoPushTokenParams, now = new Date()): Promise<PushSubscriptionRecord> {
    const replaced = this.deviceIds.get(params.deviceId);
    if (replaced && replaced !== params.token) this.subscriptions.delete(replaced);
    this.deviceIds.set(params.deviceId, params.token);
    const existing = this.subscriptions.get(params.token);
    const record: PushSubscriptionRecord = {
      id: existing?.id ?? this.nextId("psub"),
      accountId: params.accountId,
      transport: "expo",
      endpoint: params.token,
      p256dh: "",
      auth: "",
      userAgent: params.userAgent ?? null,
      deviceLabel: params.deviceLabel ?? existing?.deviceLabel ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      lastSeenAt: now,
    };
    this.subscriptions.set(params.token, record);
    return record;
  }

  async deletePushSubscription(accountId: string, endpoint?: string): Promise<number> {
    let deleted = 0;
    for (const [ep, sub] of Array.from(this.subscriptions.entries())) {
      if (sub.accountId === accountId && (endpoint ? ep === endpoint : sub.transport === "web")) {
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
