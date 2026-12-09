import * as webpushNamespace from "web-push";
import type { CourtPollRepository } from "./repository";

const webpush =
  (webpushNamespace as unknown as { default?: typeof webpushNamespace }).default ??
  webpushNamespace;
import type {
  CourtPollOptionRecord,
  CourtPollRecord,
  NotificationDispatchSummary,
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

    try {
      webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
      const response = await webpush.sendNotification(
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
        },
      );
      return {
        ok: true,
        statusCode: response.statusCode,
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

export function formatShortDateTime(date: Date, timeZone = "UTC"): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function buildPublishNotificationCopy(params: {
  groupName: string;
  poll: Pick<CourtPollRecord, "id" | "groupId" | "title" | "playAt" | "votingDeadline">;
}): { title: string; body: string; url: string } {
  const playLabel = formatShortDateTime(params.poll.playAt);
  const deadlineLabel = formatShortDateTime(params.poll.votingDeadline);
  const heading = params.poll.title || `${params.groupName} court poll`;
  return {
    title: heading,
    body: `Pickleball ${playLabel} UTC. Vote for a court by ${deadlineLabel} UTC.`,
    url: `/g/${params.poll.groupId}/polls/${params.poll.id}`,
  };
}

export function buildConfirmNotificationCopy(params: {
  groupName: string;
  poll: Pick<CourtPollRecord, "id" | "groupId" | "title" | "playAt">;
  option: Pick<CourtPollOptionRecord, "courtName">;
}): { title: string; body: string; url: string } {
  const playLabel = formatShortDateTime(params.poll.playAt);
  return {
    title: `Court confirmed: ${params.option.courtName}`,
    body: `${params.groupName} is playing at ${params.option.courtName} (${playLabel} UTC). Tap for details.`,
    url: `/g/${params.poll.groupId}/polls/${params.poll.id}`,
  };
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

  for (const subscription of subscriptions) {
    const delivery = await repository.ensureDeliveryRecord({
      eventId: event.id,
      subscription,
      now,
    });

    if (delivery.status === "sent") {
      alreadySentCount += 1;
      continue;
    }
    if (delivery.status === "expired") {
      continue;
    }

    let result: PushSendResult;
    try {
      result = await transport.send(subscription, payload);
    } catch (error: unknown) {
      result = {
        ok: false,
        errorMessage:
          error instanceof Error ? error.message.slice(0, 500) : "Unexpected push delivery error.",
      };
    }
    if (result.ok) {
      await repository.updateDeliveryRecord({
        deliveryId: delivery.id,
        status: "sent",
        httpStatus: result.statusCode ?? 201,
        sentAt: now,
        now,
      });
      sentCount += 1;
      continue;
    }

    if (result.expired) {
      await repository.updateDeliveryRecord({
        deliveryId: delivery.id,
        status: "expired",
        httpStatus: result.statusCode ?? 410,
        errorMessage: result.errorMessage ?? "Push subscription expired.",
        now,
      });
      await repository.deletePushSubscriptionByEndpoint(subscription.endpoint);
      expiredPrunedCount += 1;
      continue;
    }

    await repository.updateDeliveryRecord({
      deliveryId: delivery.id,
      status: "failed",
      httpStatus: result.statusCode ?? null,
      errorMessage: result.errorMessage ?? "Push delivery failed.",
      now,
    });
    failedCount += 1;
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
