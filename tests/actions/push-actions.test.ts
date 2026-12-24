import { beforeEach, describe, expect, it, vi } from "vitest";

// Push alert writes moved from /api/push/* PUT/POST/DELETE handlers to server actions (#235).

const accountId = vi.hoisted(() => ({ current: "acc-1" as string | null }));
const repo = vi.hoisted(() => ({
  upsertScopedNotificationPreferences: vi.fn(),
  deleteScopedNotificationPreferences: vi.fn(),
  upsertPushSubscription: vi.fn(),
  deletePushSubscription: vi.fn(),
}));

vi.mock("@/app/actions/action-context", () => ({
  getActivePlayerAccountId: vi.fn(async () => accountId.current),
}));
vi.mock("@/lib/polls/context", () => ({ getPollRepository: () => repo }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "x".repeat(400) }),
}));

import {
  deletePushSubscriptionAction,
  resetNotificationOverrideAction,
  saveNotificationPreferencesAction,
  savePushSubscriptionAction,
} from "@/app/actions/push";

const prefs = { notifyNewCourtProposals: true, notifyPollVotes: false, notifyNewTimeProposals: true };
const scoped = { preferences: prefs, source: "group", hasOverride: true };
const subscription = { endpoint: "https://fcm.googleapis.com/abc", keys: { p256dh: "p-key", auth: "a-key" } };

beforeEach(() => {
  vi.clearAllMocks();
  accountId.current = "acc-1";
});

describe("push actions when signed out", () => {
  it("each asks the visitor to sign in and writes nothing", async () => {
    accountId.current = null;
    for (const call of [
      () => saveNotificationPreferencesAction(prefs),
      () => resetNotificationOverrideAction({ groupId: "g-1" }),
      () => savePushSubscriptionAction(subscription),
      () => deletePushSubscriptionAction({}),
    ]) {
      expect(await call()).toEqual({ ok: false, error: "Sign in required." });
    }
    for (const fn of Object.values(repo)) expect(fn).not.toHaveBeenCalled();
  });
});

describe("saveNotificationPreferencesAction", () => {
  it("saves the toggles for the given scope and returns the scoped preferences", async () => {
    repo.upsertScopedNotificationPreferences.mockResolvedValue(scoped);
    expect(await saveNotificationPreferencesAction({ ...prefs, groupId: " g-1 " })).toEqual({ ok: true, data: scoped });
    expect(repo.upsertScopedNotificationPreferences).toHaveBeenCalledWith("acc-1", prefs, { groupId: "g-1", pollId: undefined });
  });

  it("answers the first validation message for bad input", async () => {
    const result = await saveNotificationPreferencesAction({ notifyPollVotes: "yes" });
    expect(result.ok).toBe(false);
    expect(repo.upsertScopedNotificationPreferences).not.toHaveBeenCalled();
  });

  it("hides a database error behind the message the client already showed", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    repo.upsertScopedNotificationPreferences.mockRejectedValue(Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }));
    expect(await saveNotificationPreferencesAction(prefs)).toEqual({ ok: false, error: "Could not save notification preferences." });
    log.mockRestore();
  });
});

describe("resetNotificationOverrideAction", () => {
  it("requires a group or poll", async () => {
    expect(await resetNotificationOverrideAction({ groupId: "  " })).toEqual({
      ok: false,
      error: "Specify groupId or pollId to reset an override.",
    });
    expect(repo.deleteScopedNotificationPreferences).not.toHaveBeenCalled();
  });

  it("resets the override for that scope", async () => {
    repo.deleteScopedNotificationPreferences.mockResolvedValue({ ...scoped, hasOverride: false });
    expect(await resetNotificationOverrideAction({ pollId: "poll-1" })).toMatchObject({ ok: true, data: { hasOverride: false } });
    expect(repo.deleteScopedNotificationPreferences).toHaveBeenCalledWith("acc-1", { groupId: undefined, pollId: "poll-1" });
  });
});

describe("savePushSubscriptionAction", () => {
  it("stores the device with its user agent cut to 300 characters", async () => {
    repo.upsertPushSubscription.mockResolvedValue({ id: "sub-1", endpoint: subscription.endpoint });
    expect(await savePushSubscriptionAction({ ...subscription, deviceLabel: "iPhone Home Screen" })).toEqual({
      ok: true,
      data: { subscriptionId: "sub-1", endpoint: subscription.endpoint },
    });
    expect(repo.upsertPushSubscription).toHaveBeenCalledWith({
      accountId: "acc-1",
      endpoint: subscription.endpoint,
      p256dh: "p-key",
      auth: "a-key",
      userAgent: "x".repeat(300),
      deviceLabel: "iPhone Home Screen",
    });
  });

  it("rejects an endpoint that is not a URL", async () => {
    expect(await savePushSubscriptionAction({ ...subscription, endpoint: "nope" })).toEqual({
      ok: false,
      error: "Push subscription endpoint must be a valid URL.",
    });
  });
});

describe("deletePushSubscriptionAction", () => {
  it("removes one device by endpoint, or every device without one", async () => {
    repo.deletePushSubscription.mockResolvedValue(1);
    expect(await deletePushSubscriptionAction({ endpoint: subscription.endpoint })).toEqual({ ok: true, data: { deletedCount: 1 } });
    expect(repo.deletePushSubscription).toHaveBeenCalledWith("acc-1", subscription.endpoint);
    await deletePushSubscriptionAction({});
    expect(repo.deletePushSubscription).toHaveBeenLastCalledWith("acc-1", undefined);
  });
});
