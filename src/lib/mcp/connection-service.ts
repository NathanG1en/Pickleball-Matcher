import type { IdentityRepository } from "@/lib/domain/repositories";
import type { McpConnection, McpConnectionKey, McpConnectionRepository } from "@/lib/mcp/connection-repository";

/** A connected app as Settings shows it. */
export interface ConnectedApp {
  readonly clientId: string;
  readonly name: string;
  readonly host: string;
  readonly lastUsedAt: Date | null;
}

/** What Settings needs: the address to give an AI app, and the apps already connected. */
export interface ConnectedAppsSettings {
  readonly address: string;
  readonly apps: readonly ConnectedApp[];
}

export interface ConnectionApproval extends McpConnectionKey {
  readonly accountId: string;
  readonly clientName: string;
  readonly redirectHost: string;
}

type Accounts = Pick<IdentityRepository, "getPlayerAccount" | "getPlayerSessionVersion">;

/**
 * Which apps may act for which player (#318). Neon Auth proves a token is real; a connection
 * proves this player approved it on our own page. A valid token with no open connection is
 * refused, so disconnecting works at once instead of when the token runs out.
 */
export class McpConnectionService {
  constructor(
    private readonly connections: McpConnectionRepository,
    private readonly accounts: Accounts,
    private readonly dependencies: { now(): Date; nextId(prefix: string): string },
  ) {}

  async approve(approval: ConnectionApproval): Promise<McpConnection> {
    return this.connections.saveConnection({
      id: this.dependencies.nextId("mcp"),
      accountId: approval.accountId,
      authUserId: approval.authUserId,
      authSessionId: approval.authSessionId,
      clientId: approval.clientId,
      clientName: cleanName(approval.clientName) || "Unnamed app",
      redirectHost: approval.redirectHost.slice(0, 255),
      sessionVersion: (await this.accounts.getPlayerSessionVersion(approval.accountId)) ?? 0,
      createdAt: this.dependencies.now(),
      lastUsedAt: null,
      disconnectedAt: null,
    });
  }

  /** The open connection a token belongs to, or null when the token must be refused. */
  async resolve(key: McpConnectionKey): Promise<McpConnection | null> {
    if (this.connections.resolveConnection) return this.connections.resolveConnection(key);
    const connection = await this.connections.findConnection(key);
    if (!connection || connection.disconnectedAt) return null;
    const [account, sessionVersion] = await Promise.all([
      this.accounts.getPlayerAccount(connection.accountId),
      this.accounts.getPlayerSessionVersion(connection.accountId),
    ]);
    if (!account?.emailVerified || sessionVersion !== connection.sessionVersion) return null;
    return connection;
  }

  /** One entry per app, however many times it was connected. */
  async list(accountId: string): Promise<ConnectedApp[]> {
    const sessionVersion = await this.accounts.getPlayerSessionVersion(accountId);
    const apps = new Map<string, ConnectedApp>();
    for (const connection of await this.connections.listConnections(accountId)) {
      if (connection.sessionVersion !== sessionVersion) continue;
      const seen = apps.get(connection.clientId);
      apps.set(connection.clientId, {
        clientId: connection.clientId,
        name: seen?.name ?? connection.clientName,
        host: seen?.host ?? connection.redirectHost,
        lastUsedAt: latest(seen?.lastUsedAt ?? null, connection.lastUsedAt),
      });
    }
    return [...apps.values()];
  }

  async disconnectApp(accountId: string, clientId: string): Promise<void> {
    await this.connections.disconnectClient(accountId, clientId, this.dependencies.now());
  }

  async cancel(connection: McpConnection): Promise<void> {
    await this.connections.disconnect(connection.id, this.dependencies.now());
  }
}

/** Apps choose their own names, so drop characters that hide or reorder text. */
export function cleanName(name: string): string {
  return name.replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim().slice(0, 100);
}

function latest(a: Date | null, b: Date | null): Date | null {
  if (!a || !b) return a ?? b;
  return a > b ? a : b;
}
