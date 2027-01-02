import { PUSH_SEND_CHUNK_SIZE, sendToDevices, type PushPayload, type PushSendResult, type PushTransport } from "./push";
import type { PushSubscriptionRecord } from "./types";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
/** The player who posted the poll waits for this, so a slow push service must not hold them up. */
const EXPO_PUSH_TIMEOUT_MS = 5_000;
const TTL_SECONDS = 60 * 60 * 12;

interface ExpoTicket {
  readonly status?: string;
  readonly message?: string;
  readonly details?: { readonly error?: string };
}

interface ExpoPushResponse {
  readonly data?: readonly ExpoTicket[];
  readonly errors?: readonly { readonly code?: string; readonly message?: string; readonly details?: unknown }[];
}

function toResult(ticket: ExpoTicket | undefined, statusCode: number): PushSendResult {
  if (ticket?.status === "ok") return { ok: true, statusCode };
  return {
    ok: false,
    // Saved as 410 by the delivery record, the same as an expired browser subscription.
    expired: ticket?.details?.error === "DeviceNotRegistered",
    errorMessage: (ticket?.message ?? "Expo did not accept the alert.").slice(0, 500),
  };
}

/**
 * Expo refuses a whole request when its tokens belong to different Expo projects, and says which
 * token belongs to which. Returns those groups, so one stray token can't silence everyone else.
 */
function groupsByProject(
  body: ExpoPushResponse | null,
  subscriptions: readonly PushSubscriptionRecord[],
): PushSubscriptionRecord[][] | null {
  const details = body?.errors?.find((error) => error.code === "PUSH_TOO_MANY_EXPERIENCE_IDS")?.details;
  if (!details || typeof details !== "object") return null;
  const projectOf = new Map<string, string>();
  for (const [project, tokens] of Object.entries(details)) {
    if (!Array.isArray(tokens)) continue;
    for (const token of tokens) projectOf.set(String(token), project);
  }
  const groups = new Map<string, PushSubscriptionRecord[]>();
  for (const subscription of subscriptions) {
    const project = projectOf.get(subscription.endpoint) ?? "";
    groups.set(project, [...(groups.get(project) ?? []), subscription]);
  }
  return groups.size > 1 ? [...groups.values()] : null;
}

/**
 * Sends alerts to the mobile app through Expo's push service (#354), which passes them to Apple
 * and Google. It needs no keys here: those are kept in the Expo project. Set `EXPO_ACCESS_TOKEN`
 * only if the project requires one.
 *
 * Push receipts are not fetched. They are ready minutes later and nothing here runs on a schedule;
 * the immediate tickets already name devices Expo knows are gone. See docs/mobile-push-alerts.md.
 */
export class ExpoPushTransport implements PushTransport {
  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs = EXPO_PUSH_TIMEOUT_MS,
  ) {}

  isConfigured(): boolean {
    return true;
  }

  async send(subscription: PushSubscriptionRecord, payload: PushPayload): Promise<PushSendResult> {
    return (await this.sendMany([subscription], payload))[0]!;
  }

  async sendMany(
    subscriptions: readonly PushSubscriptionRecord[],
    payload: PushPayload,
  ): Promise<readonly PushSendResult[]> {
    const chunks: PushSubscriptionRecord[][] = [];
    for (let i = 0; i < subscriptions.length; i += PUSH_SEND_CHUNK_SIZE) {
      chunks.push(subscriptions.slice(i, i + PUSH_SEND_CHUNK_SIZE));
    }
    return (await Promise.all(chunks.map((chunk) => this.sendChunk(chunk, payload, true)))).flat();
  }

  private async sendChunk(
    subscriptions: readonly PushSubscriptionRecord[],
    payload: PushPayload,
    splitByProject: boolean,
  ): Promise<readonly PushSendResult[]> {
    try {
      const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
      const response = await this.fetchImpl(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify(
          subscriptions.map((subscription) => ({
            to: subscription.endpoint,
            title: payload.title,
            body: payload.body,
            data: { url: payload.url, pollId: payload.pollId },
            sound: "default",
            priority: "high",
            ttl: TTL_SECONDS,
            channelId: "default",
            collapseId: payload.tag.slice(0, 64),
          })),
        ),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const body = (await response.json().catch(() => null)) as ExpoPushResponse | null;

      if (!response.ok || !Array.isArray(body?.data)) {
        const groups = splitByProject ? groupsByProject(body, subscriptions) : null;
        if (groups) {
          const sent = await Promise.all(groups.map((group) => this.sendChunk(group, payload, false)));
          const byToken = new Map(
            groups.flatMap((group, g) => group.map((item, i) => [item.endpoint, sent[g]![i]!] as const)),
          );
          return subscriptions.map((subscription) => byToken.get(subscription.endpoint)!);
        }
        const errorMessage = (
          body?.errors?.[0]?.message ?? `Expo's push service responded with HTTP ${response.status}.`
        ).slice(0, 500);
        return subscriptions.map(() => ({ ok: false, statusCode: response.status, errorMessage }));
      }

      const tickets = body.data;
      return subscriptions.map((_, index) => toResult(tickets[index], response.status));
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message.slice(0, 500) : "Expo's push service could not be reached.";
      return subscriptions.map(() => ({ ok: false, errorMessage }));
    }
  }
}

/** Sends each alert to browsers and to the mobile app, whichever each device uses. */
export class WebAndExpoPushTransport implements PushTransport {
  constructor(
    private readonly web: PushTransport,
    private readonly expo: PushTransport,
  ) {}

  isConfigured(): boolean {
    return this.web.isConfigured() || this.expo.isConfigured();
  }

  send(subscription: PushSubscriptionRecord, payload: PushPayload): Promise<PushSendResult> {
    return (subscription.transport === "expo" ? this.expo : this.web).send(subscription, payload);
  }

  async sendMany(
    subscriptions: readonly PushSubscriptionRecord[],
    payload: PushPayload,
  ): Promise<readonly PushSendResult[]> {
    const expo = subscriptions.filter((subscription) => subscription.transport === "expo");
    const web = subscriptions.filter((subscription) => subscription.transport !== "expo");
    const [expoResults, webResults] = await Promise.all([
      sendToDevices(this.expo, expo, payload),
      sendToDevices(this.web, web, payload),
    ]);
    const byId = new Map([
      ...expo.map((subscription, index) => [subscription.id, expoResults[index]!] as const),
      ...web.map((subscription, index) => [subscription.id, webResults[index]!] as const),
    ]);
    return subscriptions.map((subscription) => byId.get(subscription.id)!);
  }
}
