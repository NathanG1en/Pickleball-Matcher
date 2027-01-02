import * as webpushNamespace from "web-push";
import { isPushServiceEndpoint } from "./push-endpoint";
import type { CourtPollRepository } from "./repository";

const webpush =
  (webpushNamespace as unknown as { default?: typeof webpushNamespace }).default ??
  webpushNamespace;
import type {
  CourtPollOptionRecord,
  CourtPollRecord,
  NotificationDispatchSummary,
  PollActivityNotificationType,
  PollNotificationEventRecord,
  PushSubscriptionRecord,
} from "./types";

export interface PushPayload {
  readonly title: string;
  readonly body: string;
  readonly url: string;
  readonly tag: string;
  readonly pollId: string;
  readonly eventId: string;
}

export interface PushSendResult {
  readonly ok: boolean;
  readonly statusCode?: number;
  readonly expired?: boolean;
  readonly errorMessage?: string;
}

export interface PushTransport {
  isConfigured(): boolean;
  send(subscription: PushSubscriptionRecord, payload: PushPayload): Promise<PushSendResult>;
  /** One payload to many devices, answered in the same order. Without it, each device gets a `send`. */
  sendMany?(
    subscriptions: readonly PushSubscriptionRecord[],
    payload: PushPayload,
  ): Promise<readonly PushSendResult[]>;
}

export function getPublicVapidKey(): string | null {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

function getServerVapidConfig(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:alerts@pickleball-matchmaker.local";
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject };
}

export class WebPushTransport implements PushTransport {
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  isConfigured(): boolean {
    return getServerVapidConfig() !== null;
  }

  async send(subscription: PushSubscriptionRecord, payload: PushPayload): Promise<PushSendResult> {
    const config = getServerVapidConfig();
    if (!config) {
      return {
        ok: false,
        errorMessage: "Web Push VAPID keys are not configured on the server.",
      };
    }

    // Checked again here for devices saved before new ones were (#313).
    if (!isPushServiceEndpoint(subscription.endpoint)) {
      return { ok: false, errorMessage: "The device's address isn't a known push service." };
    }

    try {
      const requestDetails = webpush.generateRequestDetails(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
        },
        JSON.stringify(payload),
        {
          TTL: 60 * 60 * 12,
          urgency: "high",
          topic: payload.tag.slice(0, 32),
          vapidDetails: {
            subject: config.subject,
            publicKey: config.publicKey,
            privateKey: config.privateKey,
          },
        },
      );

      const headers: Record<string, string> = {};
      for (const [key, value] of Object.entries(requestDetails.headers)) {
        if (key.toLowerCase() === "content-length" || value === undefined) continue;
        headers[key] = String(value);
      }

      const response = await this.fetchImpl(requestDetails.endpoint, {
        method: requestDetails.method,
        headers,
        body: requestDetails.body ? new Uint8Array(requestDetails.body) : undefined,
      });

      if (response.status >= 200 && response.status < 300) {
        return {
          ok: true,
          statusCode: response.status,
        };
      }

      const responseText = await response.text().catch(() => "");
      const expired = response.status === 404 || response.status === 410;
      const errorMessage =
        responseText.trim() || `Push service responded with HTTP ${response.status}.`;
      return {
        ok: false,
        statusCode: response.status,
        expired,
        errorMessage: errorMessage.slice(0, 500),
      };
    } catch (error: unknown) {
      const statusCode =
        typeof error === "object" && error !== null && "statusCode" in error
          ? Number((error as { statusCode?: unknown }).statusCode)
          : undefined;
      const expired = statusCode === 404 || statusCode === 410;
      const errorMessage =
        error instanceof Error ? error.message : "Push service rejected notification.";
      return {
        ok: false,
        statusCode: Number.isFinite(statusCode) ? statusCode : undefined,
        expired,
        errorMessage: errorMessage.slice(0, 500),
      };
    }
  }
}

/** Requests and database writes that run at the same time. */
const PUSH_DELIVERY_BATCH_SIZE = 8;
/** Devices sent to before their results are saved. Expo takes at most 100 messages in a request. */
export const PUSH_SEND_CHUNK_SIZE = 100;

async function mapInBatches<T, R>(items: readonly T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += PUSH_DELIVERY_BATCH_SIZE) {
    results.push(...(await Promise.all(items.slice(i, i + PUSH_DELIVERY_BATCH_SIZE).map(run))));
  }
  return results;
}

function failedSend(error: unknown): PushSendResult {
  return {
    ok: false,
    errorMessage: error instanceof Error ? error.message.slice(0, 500) : "Unexpected push delivery error.",
  };
}

/** Sends to every device and never throws: a device that could not be reached is a failed result. */
export async function sendToDevices(
  transport: PushTransport,
  subscriptions: readonly PushSubscriptionRecord[],
  payload: PushPayload,
): Promise<readonly PushSendResult[]> {
  if (subscriptions.length === 0) return [];
  if (!transport.sendMany) {
    return mapInBatches(subscriptions, async (subscription) => {
      try {
        return await transport.send(subscription, payload);
      } catch (error: unknown) {
        return failedSend(error);
      }
    });
  }
  try {
    return await transport.sendMany(subscriptions, payload);
  } catch (error: unknown) {
    return subscriptions.map(() => failedSend(error));
  }
}

function resolveTimeZone(timeZone?: string): string {
  const trimmed = timeZone?.trim();
  if (!trimmed) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return trimmed;
  } catch {
    return "UTC";
  }
}

export function formatShortDateTime(date: Date, timeZone?: string): string {
  const safeTimeZone = resolveTimeZone(timeZone);
  try {
    const timePart = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: safeTimeZone,
      timeZoneName: "short",
    }).format(date);
    const datePart = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: safeTimeZone,
    }).format(date);
    return `${timePart} (${datePart})`;
  } catch {
    return date.toISOString();
  }
}

export function formatTimeOnly(date: Date, timeZone?: string): string {
  const safeTimeZone = resolveTimeZone(timeZone);
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: safeTimeZone,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function getCalendarDayIndex(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(date);
  const year = Number(parts.find((p) => p.type === "year")?.value ?? 0);
  const month = Number(parts.find((p) => p.type === "month")?.value ?? 1);
  const day = Number(parts.find((p) => p.type === "day")?.value ?? 1);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

const MAX_RELATIVE_NOTIFICATION_DAYS = 7;

export function formatRelativeNotificationDay(
  date: Date,
  now: Date = new Date(),
  timeZone?: string,
): string {
  const safeTimeZone = resolveTimeZone(timeZone);
  try {
    const diffDays = getCalendarDayIndex(date, safeTimeZone) - getCalendarDayIndex(now, safeTimeZone);
    if (diffDays === 0) return "today";
    if (diffDays === 1) return "tomorrow";
    if (diffDays > 1 && diffDays <= MAX_RELATIVE_NOTIFICATION_DAYS) return `in ${diffDays} days`;
    const shortDate = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      timeZone: safeTimeZone,
    }).format(date);
    return `on ${shortDate}`;
  } catch {
    return "soon";
  }
}

interface PublishNotificationTemplateVars {
  sender: string;
  day: string;
  daySentence: string;
  relativeDay: string;
  time: string;
  cta: string;
}

export const PUBLISH_NOTIFICATION_TEMPLATES: readonly ((
  vars: PublishNotificationTemplateVars,
) => string)[] = [
  ({ sender, time, relativeDay, cta }) =>
    `${sender} is proposing pickleball at ${time} ${relativeDay}. ${cta}`,
  ({ sender, day, time }) => `${sender}'s cooking up a game! Can you make ${day} at ${time}?`,
  ({ sender, day, time }) => `Dink appointment? ${sender} proposed ${day} at ${time}.`,
  ({ day, time }) => `The court awaits! Are you in for ${day} at ${time}?`,
  ({ day, time }) => `It's kind of a big dill. Pickleball ${day} at ${time}?`,
  ({ day, time }) => `Your social calendar called. Pickleball ${day} at ${time}?`,
  ({ sender, day, time }) => `Paddles up! ${sender} wants to play ${day} at ${time}.`,
  ({ daySentence, time }) => `There's a court with your name on it. ${daySentence} at ${time}!`,
  ({ sender, day, time }) => `Let's relish the opportunity! ${sender} proposed ${day} at ${time}.`,
  ({ sender, day, time }) => `Don't leave ${sender} hanging! Can you make ${day} at ${time}?`,
  ({ day, time }) => `The paddles are calling. Pickleball ${day} at ${time}?`,
  ({ sender, day, time }) => `Ready to get in a pickle? ${sender} proposed ${day} at ${time}.`,
  ({ day, time }) => `So... pickleball ${day} at ${time}. You coming?`,
];

function selectPublishTemplateIndex(pollId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < pollId.length; i += 1) {
    hash ^= pollId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % PUBLISH_NOTIFICATION_TEMPLATES.length;
}

export function buildPublishNotificationCopy(params: {
  groupName: string;
  senderName?: string | null;
  poll: Pick<CourtPollRecord, "id" | "groupId" | "pollType" | "title" | "playAt" | "votingDeadline">;
  timeZone?: string;
  now?: Date;
  variantIndex?: number;
}): { title: string; body: string; url: string } {
  const heading = params.poll.title?.trim() || params.groupName;
  const sender = params.senderName?.trim() || params.groupName;
  const time = formatTimeOnly(params.poll.playAt, params.timeZone);
  const relativeDay = formatRelativeNotificationDay(
    params.poll.playAt,
    params.now ?? new Date(),
    params.timeZone,
  );
  const day = relativeDay.startsWith("on ") ? relativeDay.slice(3) : relativeDay;
  const daySentence = day.length > 0 ? `${day[0]!.toUpperCase()}${day.slice(1)}` : day;
  const cta = params.poll.pollType === "open_signup" ? "Join now?" : "Vote now?";

  const index =
    typeof params.variantIndex === "number"
      ? ((params.variantIndex % PUBLISH_NOTIFICATION_TEMPLATES.length) +
          PUBLISH_NOTIFICATION_TEMPLATES.length) %
        PUBLISH_NOTIFICATION_TEMPLATES.length
      : selectPublishTemplateIndex(params.poll.id);
  const renderTemplate = PUBLISH_NOTIFICATION_TEMPLATES[index]!;

  return {
    title: heading,
    body: renderTemplate({ sender, day, daySentence, relativeDay, time, cta }),
    url: `/g/${params.poll.groupId}/polls/${params.poll.id}`,
  };
}

export function buildConfirmNotificationCopy(params: {
  groupName: string;
  poll: Pick<CourtPollRecord, "id" | "groupId" | "title" | "playAt">;
  option: Pick<CourtPollOptionRecord, "courtName">;
  timeZone?: string;
}): { title: string; body: string; url: string } {
  const playLabel = formatShortDateTime(params.poll.playAt, params.timeZone);
  return {
    title: `Court confirmed: ${params.option.courtName}`,
    body: `${params.groupName} is playing at ${params.option.courtName} — ${playLabel}. Tap for details.`,
    url: `/g/${params.poll.groupId}/polls/${params.poll.id}`,
  };
}

type SingleDeliveryOutcome =
  | "sent"
  | "already_sent"
  | "skipped_expired"
  | "expired_pruned"
  | "failed";

/** Saves what happened to one device's alert, and forgets a device that no longer exists. */
async function recordDelivery(params: {
  repository: CourtPollRepository;
  subscription: PushSubscriptionRecord;
  deliveryId: string;
  result: PushSendResult;
  now: Date;
}): Promise<SingleDeliveryOutcome> {
  const { repository, subscription, deliveryId, result, now } = params;
  if (result.ok) {
    await repository.updateDeliveryRecord({
      deliveryId,
      status: "sent",
      httpStatus: result.statusCode ?? 201,
      sentAt: now,
      now,
    });
    return "sent";
  }

  if (result.expired) {
    await repository.updateDeliveryRecord({
      deliveryId,
      status: "expired",
      httpStatus: result.statusCode ?? 410,
      errorMessage: result.errorMessage ?? "Push subscription expired.",
      now,
    });
    await repository.deletePushSubscriptionByEndpoint(subscription.endpoint);
    return "expired_pruned";
  }

  await repository.updateDeliveryRecord({
    deliveryId,
    status: "failed",
    httpStatus: result.statusCode ?? null,
    errorMessage: result.errorMessage ?? "Push delivery failed.",
    now,
  });
  return "failed";
}

async function deliverToDevices(params: {
  repository: CourtPollRepository;
  event: PollNotificationEventRecord;
  subscriptions: readonly PushSubscriptionRecord[];
  payload: PushPayload;
  transport: PushTransport;
  now: Date;
}): Promise<SingleDeliveryOutcome[]> {
  const { repository, event, subscriptions, payload, transport, now } = params;
  const outcomes: SingleDeliveryOutcome[] = [];
  const due: { subscription: PushSubscriptionRecord; deliveryId: string }[] = [];

  await mapInBatches(subscriptions, async (subscription) => {
    try {
      const delivery = await repository.ensureDeliveryRecord({ eventId: event.id, subscription, now });
      if (delivery.status === "sent") outcomes.push("already_sent");
      else if (delivery.status === "expired") outcomes.push("skipped_expired");
      else due.push({ subscription, deliveryId: delivery.id });
    } catch {
      outcomes.push("failed");
    }
  });

  const results = await sendToDevices(transport, due.map((item) => item.subscription), payload);
  const recorded = await mapInBatches(
    due.map((item, index) => ({ ...item, result: results[index] ?? failedSend(null) })),
    async (item) => {
      try {
        return await recordDelivery({ repository, ...item, now });
      } catch {
        return "failed" as const;
      }
    },
  );
  return [...outcomes, ...recorded];
}

export async function deliverPollNotificationEvent(params: {
  repository: CourtPollRepository;
  event: PollNotificationEventRecord;
  reusedExistingEvent: boolean;
  transport: PushTransport;
  now?: Date;
}): Promise<NotificationDispatchSummary> {
  const { repository, event, reusedExistingEvent, transport } = params;
  const now = params.now ?? new Date();
  const subscriptions = await repository.listPushSubscriptionsForPollAudience(event.pollId);
  const pushConfigured = transport.isConfigured();

  let sentCount = 0;
  let alreadySentCount = 0;
  let failedCount = 0;
  let expiredPrunedCount = 0;

  if (!pushConfigured) {
    return {
      eventId: event.id,
      eventType: event.eventType,
      reusedExistingEvent,
      targetedSubscriptions: subscriptions.length,
      sentCount: 0,
      alreadySentCount: 0,
      failedCount: 0,
      expiredPrunedCount: 0,
      pushConfigured: false,
    };
  }

  const payload: PushPayload = {
    title: event.title,
    body: event.body,
    url: event.url,
    tag: event.id,
    pollId: event.pollId,
    eventId: event.id,
  };

  for (let i = 0; i < subscriptions.length; i += PUSH_SEND_CHUNK_SIZE) {
    const outcomes = await deliverToDevices({
      repository,
      event,
      subscriptions: subscriptions.slice(i, i + PUSH_SEND_CHUNK_SIZE),
      payload,
      transport,
      now,
    });

    for (const outcome of outcomes) {
      if (outcome === "sent") sentCount += 1;
      else if (outcome === "already_sent") alreadySentCount += 1;
      else if (outcome === "expired_pruned") expiredPrunedCount += 1;
      else if (outcome === "failed") failedCount += 1;
    }
  }

  return {
    eventId: event.id,
    eventType: event.eventType,
    reusedExistingEvent,
    targetedSubscriptions: subscriptions.length,
    sentCount,
    alreadySentCount,
    failedCount,
    expiredPrunedCount,
    pushConfigured: true,
  };
}

/**
 * Best-effort delivery for optional poll activity notifications
 * (new court proposals, votes, and new time proposals), filtered by each
 * recipient's saved notification preferences and excluding the acting player.
 */
export async function deliverPollActivityNotification(params: {
  repository: CourtPollRepository;
  transport: PushTransport;
  pollId: string;
  groupId: string;
  activityType: PollActivityNotificationType;
  actorAccountId: string;
  title: string;
  body: string;
}): Promise<void> {
  if (!params.transport.isConfigured()) return;

  const subscriptions = await params.repository.listPushSubscriptionsForPollActivity(
    params.pollId,
    params.activityType,
    params.actorAccountId,
  );
  if (subscriptions.length === 0) return;

  const eventId = `act_${params.activityType}_${Date.now()}`;
  const payload: PushPayload = {
    title: params.title,
    body: params.body,
    url: `/g/${params.groupId}/polls/${params.pollId}`,
    tag: `poll-${params.pollId}-${params.activityType}`,
    pollId: params.pollId,
    eventId,
  };

  const results = await sendToDevices(params.transport, subscriptions, payload);
  const expired = subscriptions.filter((_, index) => results[index]?.expired);
  await mapInBatches(expired, async (subscription) => {
    try {
      await params.repository.deletePushSubscriptionByEndpoint(subscription.endpoint);
    } catch {
      // Best-effort activity alerts never fail the primary poll mutation
    }
  });
}
