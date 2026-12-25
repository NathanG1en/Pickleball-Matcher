import { generateKeyPair } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET as metadata } from "@/app/.well-known/oauth-protected-resource/[[...path]]/route";
import { setTestDependencies } from "@/lib/server/dependencies";
import { call, ISSUER, post, RESOURCE, rpc, setUpConnector, START, token } from "./connector-harness";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const list = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };

describe("the MCP route (#318)", () => {
  let app: Awaited<ReturnType<typeof setUpConnector>>;
  beforeEach(async () => { app = await setUpConnector(); });
  afterEach(() => {
    setTestDependencies(null);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("answers not found while it is turned off", async () => {
    vi.stubEnv("MCP_CONNECTOR_ENABLED", "");
    const { GET, DELETE } = await import("@/app/api/mcp/route");
    expect((await post(list, await token())).status).toBe(404);
    expect((await GET()).status).toBe(404);
    expect((await DELETE()).status).toBe(404);
    expect((await metadata(new Request("https://pickleball.example.test/.well-known/oauth-protected-resource"))).status).toBe(404);
  });

  it("answers method not allowed on GET and DELETE without checking tokens", async () => {
    const { GET, DELETE } = await import("@/app/api/mcp/route");
    for (const handler of [GET, DELETE]) {
      const response = await handler();
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("POST");
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("tells an app with no token where to sign in", async () => {
    const response = await post(list);
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const url = /resource_metadata="([^"]+)"/.exec(response.headers.get("www-authenticate") ?? "")?.[1];
    expect(url).toBe("https://pickleball.example.test/.well-known/oauth-protected-resource/api/mcp");
    const answer = await metadata(new Request(url!));
    expect(await answer.json()).toMatchObject({ resource: RESOURCE, authorization_servers: [ISSUER], scopes_supported: ["offline_access"] });
    expect((await metadata(new Request(url!.replace("/api/mcp", "/elsewhere")))).status).toBe(404);
  });

  it.each([
    ["another audience", { aud: "https://other.example.test/api/mcp" }],
    ["another branch's issuer", { iss: "https://other.example.test/neondb/auth" }],
    ["an expired token", { exp: 1 }],
    ["no sign-in id", { sid: undefined }],
    ["no app id", { client_id: undefined }],
    ["a sign-in that never approved the app", { sid: "sid-2" }],
    ["an app that was never approved", { client_id: "app-2" }],
  ])("refuses %s", async (_name, claims) => {
    expect((await post(list, await token("host", claims))).status).toBe(401);
  });

  it("refuses a token signed with another key", async () => {
    const { privateKey } = await generateKeyPair("EdDSA");
    expect((await post(list, await token("host", {}, privateKey))).status).toBe(401);
  });

  it("refuses at once after a disconnect", async () => {
    const bearer = await token();
    expect((await post(list, bearer)).status).toBe(200);
    await app.connections.disconnectClient("acc-host", "app-1", START);
    expect((await post(list, bearer)).status).toBe(401);
  });

  it("lists every tool with its effect, strict input, output schema, and no way to delete or undo", async () => {
    const { result } = await rpc("tools/list");
    const tools = result.tools as {
      name: string;
      annotations: { readOnlyHint: boolean; destructiveHint: boolean };
      inputSchema: { additionalProperties?: boolean };
      outputSchema?: { type?: string };
    }[];
    const named = (keep: (tool: (typeof tools)[number]) => boolean) => tools.filter(keep).map((tool) => tool.name).sort();
    expect(named((t) => t.annotations.readOnlyHint)).toEqual(
      ["get_group_roster", "get_my_stats", "get_session", "list_my_groups", "list_sessions", "preview_round"]);
    expect(named((t) => t.annotations.destructiveHint)).toEqual(["end_session", "finish_round", "record_scores"]);
    expect(named((t) => !t.annotations.readOnlyHint && !t.annotations.destructiveHint)).toEqual(
      ["add_guest", "change_courts", "log_open_play_game", "set_attendance", "start_open_play", "start_round", "start_session"]);
    expect(tools.every((tool) => tool.inputSchema.additionalProperties === false)).toBe(true);
    expect(tools.every((tool) => tool.outputSchema?.type === "object")).toBe(true);
  });

  it("limits how often one player's apps may call, caps retry rows, throttles non-tool RPCs, and recovers", async () => {
    for (let i = 0; i < 60; i++) {
      await app.connections.startToolCall({ id: `c${i}`, connectionId: "mcp-acc-host", accountId: "acc-host", tool: "x", at: START }, START);
    }
    expect(await call("list_my_groups")).toMatchObject({ ok: false, text: expect.stringContaining("Too many requests") });
    // Repeated retries while limited must not extend the lockout window or bloat call records.
    app.clock.now = new Date(START.getTime() + 30_000);
    expect(await call("list_my_groups")).toMatchObject({ ok: false, text: expect.stringContaining("Too many requests") });
    const limitedList = await post(list, await token());
    expect(limitedList.status).toBe(429);
    expect(limitedList.headers.get("retry-after")).toBe("60");
    expect(limitedList.headers.get("cache-control")).toBe("no-store");
    expect(app.connections.calls.filter((c) => c.outcome === "rate_limited")).toHaveLength(1);
    expect((await call("list_my_groups", {}, "member")).ok).toBe(true);
    app.clock.now = new Date(START.getTime() + 61_000);
    expect((await call("list_my_groups")).ok).toBe(true);
  });

  it("refuses oversized request bodies before dispatching", async () => {
    const response = await post({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { pad: "x".repeat(70_000) } }, await token());
    expect(response.status).toBe(413);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("never shows an app an unexpected error", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(app.repository, "listAccountGroups").mockRejectedValue(new Error("relation secret_table at db.internal"));
    const failed = await call("list_my_groups");
    vi.spyOn(app.connections, "startToolCall").mockRejectedValue(new Error("relation secret_table at db.internal"));
    const unrecorded = await call("list_my_groups");
    for (const result of [failed, unrecorded]) {
      expect(result.ok).toBe(false);
      expect(result.text).not.toContain("secret_table");
    }
    expect(logged).toHaveBeenCalled();
    expect(app.connections.calls.at(-1)?.outcome).toBe("failed");
  });
});
