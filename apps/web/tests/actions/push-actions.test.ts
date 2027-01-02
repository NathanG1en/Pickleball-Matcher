import { beforeEach, describe, expect, it, vi } from "vitest";

// Push alert writes moved from /api/push/* PUT/POST/DELETE handlers to server actions (#235).

const accountId = vi.hoisted(() => ({ current: "acc-1" as string | null }));
const scopeAllowed = vi.hoisted(() => ({ current: true }));
const repo = vi.hoisted(() => ({
  upsertScopedNotificationPreferences: vi.fn(),
  deleteScopedNotificationPreferences: vi.fn(),
  getScopedNotificationPreferences: vi.fn(),
  listPushSubscriptionsForAccount: vi.fn(),
  getNotificationPreferences: vi.fn(),
  upsertPushSubscription: vi.fn(),
  deletePushSubscription: vi.fn(),
}));

vi.mock("@/app/actions/action-context", () => ({
  getActivePlayerAccountId: vi.fn(async () => accountId.current),
}));
vi.mock("@/app/actions/push-access", () => ({
  canAccessNotificationScope: vi.fn(async () => scopeAllowed.current),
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
import { GET as getPushPreferences } from "@/app/api/push/preferences/route";
import { GET as getPushSubscriptions } from "@/app/api/push/subscriptions/route";

const prefs = { notifyNewCourtProposals: true, notifyPollVotes: false, notifyNewTimeProposals: true };
const scoped = { preferences: prefs, source: "group", hasOverride: true };
const subscription = { endpoint: "https://fcm.googleapis.com/abc", keys: { p256dh: "p-key", auth: "a-key" } };

beforeEach(() => {
  vi.clearAllMocks();
  accountId.current = "acc-1";
  scopeAllowed.current = true;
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

  it("refuses saving preferences for an unauthorized group or poll scope (#324)", async () => {
    scopeAllowed.current = false;
    expect(await saveNotificationPreferencesAction({ ...prefs, groupId: "g-other" })).toEqual({
      ok: false,
      error: "You don't have access to those notification settings.",
    });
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

  it("refuses resetting an override for an unauthorized scope (#324)", async () => {
    scopeAllowed.current = false;
    expect(await resetNotificationOverrideAction({ pollId: "poll-other" })).toEqual({
      ok: false,
      error: "You don't have access to those notification settings.",
    });
    expect(repo.deleteScopedNotificationPreferences).not.toHaveBeenCalled();
  });
});

describe("GET /api/push/* routes (#324)", () => {
  it("returns 403 for unauthorized preference scopes and sets no-store", async () => {
    scopeAllowed.current = false;
    const res = await getPushPreferences(new Request("http://localhost/api/push/preferences?groupId=g-other"));
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(repo.getScopedNotificationPreferences).not.toHaveBeenCalled();
  });

  it("returns preferences and subscriptions with no-store cache headers", async () => {
    repo.getScopedNotificationPreferences.mockResolvedValue(scoped);
    const prefRes = await getPushPreferences(new Request("http://localhost/api/push/preferences?groupId=g-1"));
    expect(prefRes.status).toBe(200);
    expect(prefRes.headers.get("cache-control")).toContain("no-store");

    repo.listPushSubscriptionsForAccount.mockResolvedValue([]);
    repo.getNotificationPreferences.mockResolvedValue(prefs);
    const subRes = await getPushSubscriptions();
    expect(subRes.status).toBe(200);
    expect(subRes.headers.get("cache-control")).toContain("no-store");

    // A phone's token is never sent to a browser (#354).
    repo.listPushSubscriptionsForAccount.mockResolvedValue([
      { transport: "expo", endpoint: "ExponentPushToken[made-up]" },
      { transport: "web", endpoint: subscription.endpoint },
    ]);
    expect(await (await getPushSubscriptions()).json()).toMatchObject({
      subscriptionCount: 1, endpoints: [subscription.endpoint],
    });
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
