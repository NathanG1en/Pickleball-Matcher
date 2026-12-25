import type {
  McpConnection,
  McpConnectionKey,
  McpConnectionRepository,
  ToolCallOutcome,
  ToolCallStart,
} from "@/lib/mcp/connection-repository";

type StoredCall = ToolCallStart & { outcome: ToolCallOutcome | "started" };

/** The test twin of PostgresMcpConnectionRepository (#318). */
export class InMemoryMcpConnections implements McpConnectionRepository {
  connections: McpConnection[] = [];
  calls: StoredCall[] = [];

  async saveConnection(connection: McpConnection) {
    const existing = await this.findConnection(connection);
    const saved = existing
      ? { ...connection, id: existing.id, lastUsedAt: existing.lastUsedAt, disconnectedAt: null }
      : connection;
    this.connections = [...this.connections.filter((c) => c.id !== saved.id), saved];
    return saved;
  }

  async findConnection(key: McpConnectionKey) {
    return this.connections.find((c) =>
      c.authUserId === key.authUserId && c.authSessionId === key.authSessionId && c.clientId === key.clientId) ?? null;
  }

  async listConnections(accountId: string) {
    return this.connections
      .filter((c) => c.accountId === accountId && !c.disconnectedAt)
      .toSorted((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id));
  }

  async disconnectClient(accountId: string, clientId: string, at: Date) {
    const open = (await this.listConnections(accountId)).filter((c) => c.clientId === clientId);
    for (const connection of open) await this.disconnect(connection.id, at);
    return open.length;
  }

  async disconnect(connectionId: string, at: Date) {
    this.connections = this.connections.map((c) =>
      c.id === connectionId && !c.disconnectedAt ? { ...c, disconnectedAt: at } : c);
  }

  async startToolCall(call: ToolCallStart, since: Date, limit?: number) {
    this.connections = this.connections.map((c) => (c.id === call.connectionId ? { ...c, lastUsedAt: call.at } : c));
    const recent = this.calls.filter((c) => c.accountId === call.accountId && c.at > since);
    const active = recent.filter((c) => c.outcome !== "rate_limited").length;
    const limited = limit !== undefined && active >= limit;
    if (!limited) {
      this.calls.push({ ...call, outcome: "started" });
    } else if (!recent.some((c) => c.outcome === "rate_limited")) {
      this.calls.push({ ...call, outcome: "rate_limited" });
    }
    return active + 1;
  }

  async finishToolCall(callId: string, outcome: ToolCallOutcome) {
    const call = this.calls.find((c) => c.id === callId);
    if (call) call.outcome = outcome;
  }

  async pruneToolCalls(accountId: string, before: Date) {
    this.calls = this.calls.filter((c) => c.accountId !== accountId || c.at >= before);
  }
}
