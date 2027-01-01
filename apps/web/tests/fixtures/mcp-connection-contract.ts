import { expect, it } from "vitest";

import type { McpConnection, McpConnectionRepository } from "@/lib/mcp/connection-repository";

/**
 * How connected apps are stored (#318), on Postgres and in memory. `repository()` must return an
 * empty store in which accounts "acc-1" and "acc-2" exist.
 */
export function mcpConnectionContract(repository: () => McpConnectionRepository | Promise<McpConnectionRepository>) {
  const START = new Date("2026-12-25T18:00:00.000Z");
  const at = (minutes: number) => new Date(START.getTime() + minutes * 60_000);
  const connection = (over: Partial<McpConnection> = {}): McpConnection => ({
    id: "mcp-1", accountId: "acc-1", authUserId: "user-1", authSessionId: "sid-1", clientId: "app-1",
    clientName: "Example App", redirectHost: "app.example.test", sessionVersion: 3,
    createdAt: START, lastUsedAt: null, disconnectedAt: null, ...over,
  });

  it("finds a connection only by its user, sign-in and app together", async () => {
    const repo = await repository();
    await repo.saveConnection(connection());
    const key = { authUserId: "user-1", authSessionId: "sid-1", clientId: "app-1" };
    expect(await repo.findConnection(key)).toEqual(connection());
    expect(await repo.findConnection({ ...key, authUserId: "user-2" })).toBeNull();
    expect(await repo.findConnection({ ...key, authSessionId: "sid-2" })).toBeNull();
    expect(await repo.findConnection({ ...key, clientId: "app-2" })).toBeNull();
  });

  it("reopens the same connection when it is approved again", async () => {
    const repo = await repository();
    await repo.saveConnection(connection());
    await repo.disconnect("mcp-1", at(1));
    const again = await repo.saveConnection(connection({ id: "mcp-2", clientName: "Renamed", sessionVersion: 4, createdAt: at(2) }));
    expect(again).toEqual(connection({ clientName: "Renamed", sessionVersion: 4, createdAt: at(2) }));
  });

  it("disconnects every sign-in of one app, for one account", async () => {
    const repo = await repository();
    await repo.saveConnection(connection());
    await repo.saveConnection(connection({ id: "mcp-2", authSessionId: "sid-2", createdAt: at(1) }));
    await repo.saveConnection(connection({ id: "mcp-3", clientId: "app-2", createdAt: at(2) }));
    await repo.saveConnection(connection({ id: "mcp-4", accountId: "acc-2", authUserId: "user-2" }));
    expect((await repo.listConnections("acc-1")).map((c) => c.id)).toEqual(["mcp-3", "mcp-2", "mcp-1"]);

    expect(await repo.disconnectClient("acc-1", "app-1", at(5))).toBe(2);
    expect(await repo.disconnectClient("acc-1", "app-1", at(6))).toBe(0);
    expect((await repo.listConnections("acc-1")).map((c) => c.id)).toEqual(["mcp-3"]);
    expect((await repo.listConnections("acc-2")).map((c) => c.id)).toEqual(["mcp-4"]);
    const stopped = await repo.findConnection({ authUserId: "user-1", authSessionId: "sid-1", clientId: "app-1" });
    expect(stopped?.disconnectedAt).toEqual(at(5));
  });

  it("counts an account's calls since a time, over all its apps", async () => {
    const repo = await repository();
    await repo.saveConnection(connection());
    await repo.saveConnection(connection({ id: "mcp-2", clientId: "app-2" }));
    await repo.saveConnection(connection({ id: "mcp-3", accountId: "acc-2", authUserId: "user-2" }));
    const call = (id: string, connectionId: string, accountId: string, minutes: number) =>
      repo.startToolCall({ id, connectionId, accountId, tool: "get_session", at: at(minutes) }, at(minutes - 1));
    expect(await call("c1", "mcp-1", "acc-1", 0)).toBe(1);
    expect(await call("c2", "mcp-3", "acc-2", 0.5)).toBe(1);
    expect(await call("c3", "mcp-2", "acc-1", 0.5)).toBe(2);
    expect(await call("c4", "mcp-1", "acc-1", 10)).toBe(1);
    await repo.finishToolCall("c4", "ok");
    // Rate-limited calls are capped and never count against the sliding window.
    expect(await repo.startToolCall({ id: "c4b", connectionId: "mcp-1", accountId: "acc-1", tool: "get_session", at: at(10.1) }, at(9.1), 1)).toBe(2);
    expect(await repo.startToolCall({ id: "c4c", connectionId: "mcp-1", accountId: "acc-1", tool: "get_session", at: at(10.2) }, at(9.2), 1)).toBe(2);
    expect(await call("c4d", "mcp-1", "acc-1", 10.3)).toBe(2);
    await repo.finishToolCall("c4d", "ok");
    expect((await repo.listConnections("acc-1")).map((c) => c.lastUsedAt)).toEqual([at(10.3), at(0.5)]);

    await repo.pruneToolCalls("acc-1", at(10));
    expect(await repo.startToolCall({ id: "c5", connectionId: "mcp-1", accountId: "acc-1", tool: "get_session", at: at(11) }, at(-100))).toBe(3);
    expect(await repo.startToolCall({ id: "c6", connectionId: "mcp-3", accountId: "acc-2", tool: "get_session", at: at(11) }, at(-100))).toBe(2);
  });
}
