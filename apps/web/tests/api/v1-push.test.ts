import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { POST as signupPost } from "@/app/api/v1/auth/signup/route";
import { POST as groupsPost } from "@/app/api/v1/groups/route";
import { DELETE as prefsDelete, GET as prefsGet, PUT as prefsPut } from "@/app/api/v1/push/preferences/route";
import { DELETE as tokenDelete, PUT as tokenPut } from "@/app/api/v1/push/tokens/route";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryCourtPollRepository } from "@/test-support/in-memory-court-poll-repository";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { DEVICE, PHONE } from "../fixtures/expo-push-token-contract";

const BASE = "https://example.test/api/v1";

function req(path: string, method: string, body?: unknown, bearer?: string) {
  return new Request(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("/api/v1/push", () => {
  let polls: InMemoryCourtPollRepository;

  beforeEach(() => {
    process.env.ORGANIZER_SESSION_SECRET = "test-session-secret-that-is-at-least-32-bytes";
    polls = new InMemoryCourtPollRepository();
    setTestDependencies({
      repository: new InMemoryRepositories(),
      pollRepository: () => polls,
      passwords: { hash: async (p) => `hashed:${p}`, matches: async (p, h) => h === `hashed:${p}` },
    });
  });
  afterEach(() => setTestDependencies(null));

  async function signUp(username: string) {
    const response = await signupPost(req("/auth/signup", "POST", {
      username, name: username, gender: "female", password: "test-password-1",
    }));
    const { token, account } = (await response.json()).data;
    return { token: token as string, id: account.id as string };
  }

  it("needs a signed-in player", async () => {
    for (const response of [
      await tokenPut(req("/push/tokens", "PUT", { token: PHONE, deviceId: DEVICE })),
      await tokenDelete(req("/push/tokens", "DELETE", { token: PHONE })),
      await prefsGet(req("/push/preferences", "GET")),
      await prefsPut(req("/push/preferences", "PUT", {})),
      await prefsDelete(req("/push/preferences?groupId=g", "DELETE")),
    ]) expect(response.status).toBe(401);
  });

  it("registers a phone, moves it to the next account and removes it on sign-out", async () => {
    const hermione = await signUp("hermione");
    const luna = await signUp("luna");
    const body = { token: PHONE, deviceId: DEVICE, deviceLabel: "iPhone" };

    expect((await tokenPut(req("/push/tokens", "PUT", body, hermione.token))).status).toBe(200);
    expect((await tokenPut(req("/push/tokens", "PUT", body, hermione.token))).status).toBe(200);
    expect(await polls.listPushSubscriptionsForAccount(hermione.id)).toHaveLength(1);

    await tokenPut(req("/push/tokens", "PUT", body, luna.token));
    expect(await polls.listPushSubscriptionsForAccount(hermione.id)).toEqual([]);

    const late = await tokenDelete(req("/push/tokens", "DELETE", { token: PHONE }, hermione.token));
    expect((await late.json()).data).toEqual({ removed: false });
    const signOut = await tokenDelete(req("/push/tokens", "DELETE", { token: PHONE }, luna.token));
    expect((await signOut.json()).data).toEqual({ removed: true });
    expect(await polls.listPushSubscriptionsForAccount(luna.id)).toEqual([]);
  });

  it("refuses anything that isn't an Expo token", async () => {
    const { token } = await signUp("hermione");
    for (const body of [
      { token: "https://evil.example/hook", deviceId: DEVICE },
      { token: PHONE, deviceId: "short" },
      { token: PHONE },
    ]) expect((await tokenPut(req("/push/tokens", "PUT", body, token))).status).toBe(422);
  });

  it("reads, saves and resets settings for the account and a group, and keeps outsiders out", async () => {
    const host = await signUp("hermione");
    const outsider = await signUp("luna");
    const created = await groupsPost(req("/groups", "POST", { name: "Dumbledore's Army" }, host.token));
    const groupId: string = (await created.json()).data.group.id;
    const on = { notifyNewCourtProposals: true, notifyPollVotes: true, notifyNewTimeProposals: true };
    const off = { notifyNewCourtProposals: false, notifyPollVotes: false, notifyNewTimeProposals: false };
    const read = async (query = "") =>
      (await (await prefsGet(req(`/push/preferences${query}`, "GET", undefined, host.token))).json()).data;

    expect(await read()).toMatchObject({ source: "default", hasOverride: false });
    await prefsPut(req("/push/preferences", "PUT", on, host.token));
    expect(await read(`?groupId=${groupId}`)).toMatchObject({ preferences: on, source: "global", hasOverride: false });

    await prefsPut(req("/push/preferences", "PUT", { ...off, groupId }, host.token));
    expect(await read(`?groupId=${groupId}`)).toMatchObject({ preferences: off, source: "group", hasOverride: true });
    expect(await read()).toMatchObject({ preferences: on });

    const reset = await prefsDelete(req(`/push/preferences?groupId=${groupId}`, "DELETE", undefined, host.token));
    expect((await reset.json()).data).toMatchObject({ preferences: on, source: "global" });
    expect((await prefsDelete(req("/push/preferences", "DELETE", undefined, host.token))).status).toBe(422);
    expect((await prefsPut(req("/push/preferences", "PUT", { notifyPollVotes: "yes" }, host.token))).status).toBe(422);

    expect((await prefsGet(req(`/push/preferences?groupId=${groupId}`, "GET", undefined, outsider.token))).status).toBe(403);
    expect((await prefsPut(req("/push/preferences", "PUT", { ...on, groupId }, outsider.token))).status).toBe(403);
    expect((await prefsGet(req("/push/preferences?pollId=poll_missing", "GET", undefined, host.token))).status).toBe(403);
  });
});
