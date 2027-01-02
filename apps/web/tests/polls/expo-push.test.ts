import { afterEach, describe, expect, it, vi } from "vitest";

import { ExpoPushTransport, WebAndExpoPushTransport } from "@/lib/polls/expo-push";
import { deliverPollActivityNotification, deliverPollNotificationEvent, type PushPayload, type PushTransport } from "@/lib/polls/push";
import { isExpoPushToken } from "@/lib/polls/push-endpoint";
import type { PushSubscriptionRecord } from "@/lib/polls/types";
import { InMemoryCourtPollRepository } from "@/test-support/in-memory-court-poll-repository";
import { expoPushTokenContract } from "../fixtures/expo-push-token-contract";

const AT = new Date("2027-01-02T12:00:00Z");
const payload: PushPayload = {
  title: "Dumbledore's Army", body: "Vote now?", url: "/g/grp_1/polls/poll_1", tag: "pevt_1", pollId: "poll_1", eventId: "pevt_1",
};
const token = (n: number) => `ExponentPushToken[made-up-${n}]`;
const device = (n: number, transport: "web" | "expo" = "expo"): PushSubscriptionRecord => ({
  id: `psub_${transport}_${n}`, accountId: `acc_${n}`, transport,
  endpoint: transport === "expo" ? token(n) : `https://web.push.apple.com/${n}`,
  p256dh: "", auth: "", userAgent: null, deviceLabel: null, createdAt: AT, updatedAt: AT, lastSeenAt: AT,
});
const sentTo = (fetchImpl: ReturnType<typeof vi.fn<typeof fetch>>) =>
  fetchImpl.mock.calls.map(([, init]) => (JSON.parse(String(init?.body)) as { to: string }[]).map((message) => message.to));
/** Answers like Expo: one ticket per message. */
const expoAnswering = (ticket: (to: string) => object = () => ({ status: "ok", id: "ticket" })) =>
  vi.fn<typeof fetch>(async (_url, init) =>
    Response.json({ data: (JSON.parse(String(init?.body)) as { to: string }[]).map(({ to }) => ticket(to)) }));

async function pollWithAudience() {
  const repo = new InMemoryCourtPollRepository({ acc_host: "Harry", acc_p1: "Hermione", acc_p2: "Ron" });
  const { poll } = await repo.createPoll({
    groupId: "grp_1", createdByAccountId: "acc_host", title: null,
    playAt: new Date("2027-01-05T18:00:00Z"), votingDeadline: new Date("2027-01-04T18:00:00Z"),
    options: [{ courtName: "Quidditch Pitch" }, { courtName: "Great Hall" }],
    audienceAccountIds: ["acc_host", "acc_p1", "acc_p2"],
  }, AT);
  return { repo, pollId: poll.id };
}

describe("Expo push tokens in memory", () => expoPushTokenContract(pollWithAudience));

describe("isExpoPushToken", () => {
  it.each([token(1), "ExpoPushToken[abc_DEF-123]"])("accepts %s", (value) => expect(isExpoPushToken(value)).toBe(true));
  it.each(["", "ExponentPushToken[]", "https://exp.host/x", `${token(1)}x`, "ExponentPushToken[a b]"])(
    "refuses %s", (value) => expect(isExpoPushToken(value)).toBe(false));
});

describe("ExpoPushTransport", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("sends the alert and the page to open, without an access token unless one is set", async () => {
    const fetchImpl = expoAnswering();
    expect(await new ExpoPushTransport(fetchImpl).send(device(1), payload)).toEqual({ ok: true, statusCode: 200 });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://exp.host/--/api/v2/push/send");
    expect(init?.headers).not.toHaveProperty("authorization");
    expect(JSON.parse(String(init?.body))).toEqual([{
      to: token(1), title: payload.title, body: payload.body, data: { url: payload.url, pollId: "poll_1" },
      sound: "default", priority: "high", ttl: 43_200, channelId: "default", collapseId: "pevt_1",
    }]);

    vi.stubEnv("EXPO_ACCESS_TOKEN", "made-up-access-token");
    await new ExpoPushTransport(fetchImpl).send(device(1), payload);
    expect(fetchImpl.mock.calls[1]![1]?.headers).toMatchObject({ authorization: "Bearer made-up-access-token" });
  });

  it("puts at most 100 messages in a request and answers in order", async () => {
    const fetchImpl = expoAnswering((to) =>
      to === token(150) ? { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } } : { status: "ok" });
    const results = await new ExpoPushTransport(fetchImpl).sendMany(Array.from({ length: 230 }, (_, n) => device(n)), payload);
    expect(sentTo(fetchImpl).map((chunk) => chunk.length)).toEqual([100, 100, 30]);
    expect(results.flatMap((result, n) => (result.ok ? [] : [n]))).toEqual([150]);
    expect(results[150]).toMatchObject({ ok: false, expired: true });
  });

  it("only forgets a device for DeviceNotRegistered", async () => {
    const fetchImpl = expoAnswering(() => ({ status: "error", message: "Too big", details: { error: "MessageTooBig" } }));
    expect(await new ExpoPushTransport(fetchImpl).send(device(1), payload)).toEqual({ ok: false, expired: false, errorMessage: "Too big" });
  });

  it("sends again per project when one token belongs to another Expo project", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (_url, init) => {
      const to = (JSON.parse(String(init?.body)) as { to: string }[]).map((message) => message.to);
      if (to.length === 3) {
        return Response.json({ errors: [{
          code: "PUSH_TOO_MANY_EXPERIENCE_IDS", message: "mixed",
          details: { "@owner/relly": [token(1), token(3)], "@someone/else": [token(2)] },
        }] }, { status: 400 });
      }
      return to[0] === token(2)
        ? Response.json({ errors: [{ code: "UNAUTHORIZED", message: "Not your project" }] }, { status: 403 })
        : Response.json({ data: to.map(() => ({ status: "ok" })) });
    });
    const results = await new ExpoPushTransport(fetchImpl).sendMany([device(1), device(2), device(3)], payload);
    expect(results.map((result) => result.ok)).toEqual([true, false, true]);
    expect(results[1]!.errorMessage).toBe("Not your project");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("reports a failure instead of throwing when Expo is down, unreadable or slow", async () => {
    const down = new ExpoPushTransport(vi.fn<typeof fetch>().mockResolvedValue(new Response("<html>", { status: 502 })));
    expect(await down.send(device(1), payload)).toEqual({
      ok: false, statusCode: 502, errorMessage: "Expo's push service responded with HTTP 502.",
    });
    const offline = new ExpoPushTransport(vi.fn<typeof fetch>().mockRejectedValue(new Error("fetch failed")));
    expect(await offline.send(device(1), payload)).toEqual({ ok: false, errorMessage: "fetch failed" });
    const slow = new ExpoPushTransport(vi.fn<typeof fetch>((_url, init) =>
      new Promise((_, reject) => init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason)))), 10);
    expect(await slow.send(device(1), payload)).toMatchObject({ ok: false, errorMessage: expect.stringContaining("timeout") });
  });
});

describe("WebAndExpoPushTransport", () => {
  it("routes each device and keeps one side working when the other throws", async () => {
    const webSend = vi.fn<PushTransport["send"]>().mockRejectedValue(new Error("web down"));
    const fetchImpl = expoAnswering();
    const both = new WebAndExpoPushTransport({ isConfigured: () => false, send: webSend }, new ExpoPushTransport(fetchImpl));
    expect(both.isConfigured()).toBe(true);
    const results = await both.sendMany([device(1, "web"), device(2), device(3, "web"), device(4)], payload);
    expect(results.map((result) => result.ok)).toEqual([false, true, false, true]);
    expect(webSend.mock.calls.map(([subscription]) => subscription.id)).toEqual(["psub_web_1", "psub_web_3"]);
    expect(sentTo(fetchImpl)).toEqual([[token(2), token(4)]]);
  });
});

describe("poll alerts on phones", () => {
  async function published() {
    const { repo, pollId } = await pollWithAudience();
    await repo.saveExpoPushToken({ accountId: "acc_p1", token: token(1), deviceId: "made-up-device-0001" });
    await repo.saveExpoPushToken({ accountId: "acc_p2", token: token(2), deviceId: "made-up-device-0002" });
    const { event } = await repo.publishPollAndEnsureEvent({
      pollId, actorAccountId: "acc_host", title: "t", body: "b", url: `/g/grp_1/polls/${pollId}`, now: AT,
    });
    return { repo, pollId, event };
  }

  it("counts each phone, forgets a dead one and doesn't alert twice", async () => {
    const { repo, event } = await published();
    const fetchImpl = expoAnswering((to) =>
      to === token(2) ? { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } } : { status: "ok" });
    const transport = new WebAndExpoPushTransport({ isConfigured: () => false, send: vi.fn() }, new ExpoPushTransport(fetchImpl));
    const deliver = () => deliverPollNotificationEvent({ repository: repo, event, reusedExistingEvent: false, transport, now: AT });

    expect(await deliver()).toMatchObject({ targetedSubscriptions: 2, sentCount: 1, expiredPrunedCount: 1, failedCount: 0 });
    expect(await repo.listPushSubscriptionsForAccount("acc_p2")).toEqual([]);
    expect((await repo.listDeliveriesForEvent(event.id)).map((row) => [row.endpoint, row.status, row.httpStatus])).toEqual([
      [token(1), "sent", 200], [token(2), "expired", 410],
    ]);
    expect(await deliver()).toMatchObject({ targetedSubscriptions: 1, sentCount: 0, alreadySentCount: 1 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("finishes the action when sending or pruning fails", async () => {
    const { repo, pollId, event } = await published();
    const broken: PushTransport = {
      isConfigured: () => true, send: vi.fn(), sendMany: () => Promise.reject(new Error("boom")),
    };
    expect(await deliverPollNotificationEvent({ repository: repo, event, reusedExistingEvent: false, transport: broken, now: AT }))
      .toMatchObject({ failedCount: 2 });

    vi.spyOn(repo, "deletePushSubscriptionByEndpoint").mockRejectedValue(new Error("db down"));
    const gone = new ExpoPushTransport(expoAnswering(() => ({ status: "error", details: { error: "DeviceNotRegistered" } })));
    await expect(deliverPollActivityNotification({
      repository: repo, transport: gone, pollId, groupId: "grp_1", activityType: "new_court_proposal",
      actorAccountId: "acc_host", title: "t", body: "b",
    })).resolves.toBeUndefined();
  });
});
