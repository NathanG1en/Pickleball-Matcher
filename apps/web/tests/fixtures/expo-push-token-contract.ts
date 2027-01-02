import { expect, it } from "vitest";

import type { CourtPollRepository } from "@/lib/polls/repository";

export const PHONE = "ExponentPushToken[made-up-phone-1]";
export const REINSTALLED_PHONE = "ExponentPushToken[made-up-phone-2]";
export const DEVICE = "made-up-device-0001";

/**
 * How the mobile app's push tokens are stored (#354), run on Postgres and in memory.
 * `repository()` starts with a poll whose audience is acc_host, acc_p1 and acc_p2.
 */
export function expoPushTokenContract(
  repository: () => Promise<{ repo: CourtPollRepository; pollId: string }>,
) {
  const endpoints = (rows: readonly { endpoint: string }[]) => rows.map((row) => row.endpoint).sort();

  it("keeps one row per token and lists it with the account's browsers", async () => {
    const { repo, pollId } = await repository();
    const first = await repo.saveExpoPushToken({ accountId: "acc_p1", token: PHONE, deviceId: DEVICE, deviceLabel: "iPhone" });
    const again = await repo.saveExpoPushToken({ accountId: "acc_p1", token: PHONE, deviceId: DEVICE });
    await repo.upsertPushSubscription({ accountId: "acc_p1", endpoint: "https://web.push.apple.com/a", p256dh: "k", auth: "a" });

    expect(again).toMatchObject({ id: first.id, transport: "expo", endpoint: PHONE, deviceLabel: "iPhone", p256dh: "", auth: "" });
    const targets = await repo.listPushSubscriptionsForPollAudience(pollId);
    expect(targets.map((row) => [row.transport, row.endpoint]).sort()).toEqual([
      ["expo", PHONE],
      ["web", "https://web.push.apple.com/a"],
    ]);
  });

  it("stops alerting the old account when a phone signs in to another", async () => {
    const { repo, pollId } = await repository();
    await repo.saveExpoPushToken({ accountId: "acc_p1", token: PHONE, deviceId: DEVICE });
    await repo.saveExpoPushToken({ accountId: "acc_p2", token: PHONE, deviceId: DEVICE });

    expect(await repo.listPushSubscriptionsForAccount("acc_p1")).toEqual([]);
    expect(endpoints(await repo.listPushSubscriptionsForAccount("acc_p2"))).toEqual([PHONE]);
    expect((await repo.listPushSubscriptionsForPollAudience(pollId)).map((row) => row.accountId)).toEqual(["acc_p2"]);
    // A late sign-out by the first account leaves the second one's alerts alone.
    expect(await repo.deletePushSubscription("acc_p1", PHONE)).toBe(0);
    expect(await repo.listPushSubscriptionsForAccount("acc_p2")).toHaveLength(1);
  });

  it("replaces a device's old token, whichever account had it", async () => {
    const { repo } = await repository();
    await repo.saveExpoPushToken({ accountId: "acc_p1", token: PHONE, deviceId: DEVICE });
    await repo.saveExpoPushToken({ accountId: "acc_p2", token: REINSTALLED_PHONE, deviceId: DEVICE });

    expect(await repo.listPushSubscriptionsForAccount("acc_p1")).toEqual([]);
    expect(endpoints(await repo.listPushSubscriptionsForAccount("acc_p2"))).toEqual([REINSTALLED_PHONE]);
  });

  it("removes only the phone that asked, and turning off every browser keeps phones on", async () => {
    const { repo } = await repository();
    await repo.saveExpoPushToken({ accountId: "acc_p1", token: PHONE, deviceId: DEVICE });
    await repo.saveExpoPushToken({ accountId: "acc_p1", token: REINSTALLED_PHONE, deviceId: "made-up-device-0002" });
    await repo.upsertPushSubscription({ accountId: "acc_p1", endpoint: "https://web.push.apple.com/a", p256dh: "k", auth: "a" });

    expect(await repo.deletePushSubscription("acc_p1")).toBe(1);
    expect(await repo.deletePushSubscription("acc_p1", PHONE)).toBe(1);
    expect(endpoints(await repo.listPushSubscriptionsForAccount("acc_p1"))).toEqual([REINSTALLED_PHONE]);
  });

  it("applies the same alert settings to phones as to browsers", async () => {
    const { repo, pollId } = await repository();
    await repo.saveExpoPushToken({ accountId: "acc_host", token: PHONE, deviceId: DEVICE });
    await repo.saveExpoPushToken({ accountId: "acc_p1", token: REINSTALLED_PHONE, deviceId: "made-up-device-0002" });

    // Votes are off until a player turns them on.
    expect(await repo.listPushSubscriptionsForPollActivity(pollId, "poll_vote", "acc_p2")).toEqual([]);
    await repo.upsertScopedNotificationPreferences(
      "acc_p1",
      { notifyNewCourtProposals: false, notifyPollVotes: true, notifyNewTimeProposals: true },
      { pollId },
    );
    expect(endpoints(await repo.listPushSubscriptionsForPollActivity(pollId, "poll_vote", "acc_p2"))).toEqual([REINSTALLED_PHONE]);
    expect(endpoints(await repo.listPushSubscriptionsForPollActivity(pollId, "new_court_proposal", "acc_p2"))).toEqual([PHONE]);
    // The player who acted is never alerted.
    expect(await repo.listPushSubscriptionsForPollActivity(pollId, "poll_vote", "acc_p1")).toEqual([]);
  });
}
