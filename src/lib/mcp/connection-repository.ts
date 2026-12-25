/** An app a player connected through the MCP connector (#318). */
export interface McpConnection {
  readonly id: string;
  readonly accountId: string;
  readonly authUserId: string;
  /** The Google sign-in that approved the app; its tokens carry the same id. */
  readonly authSessionId: string;
  readonly clientId: string;
  readonly clientName: string;
  readonly redirectHost: string;
  readonly sessionVersion: number;
  readonly createdAt: Date;
  readonly lastUsedAt: Date | null;
  readonly disconnectedAt: Date | null;
}

/** What a token says about who approved which app. */
export type McpConnectionKey = Pick<McpConnection, "authUserId" | "authSessionId" | "clientId">;

export type ToolCallOutcome = "ok" | "refused" | "failed" | "rate_limited";

export interface ToolCallStart {
  readonly id: string;
  readonly connectionId: string;
  readonly accountId: string;
  readonly tool: string;
  readonly at: Date;
}

export interface McpConnectionRepository {
  /** Stores a connection. Approving the same app again in the same sign-in reopens it. */
  saveConnection(connection: McpConnection): Promise<McpConnection>;
  findConnection(key: McpConnectionKey): Promise<McpConnection | null>;
  /** The account's connections that are not disconnected, newest first. */
  listConnections(accountId: string): Promise<readonly McpConnection[]>;
  /** Disconnects every open connection the account has to this app; answers how many. */
  disconnectClient(accountId: string, clientId: string, at: Date): Promise<number>;
  /** Disconnects one connection. */
  disconnect(connectionId: string, at: Date): Promise<void>;
  /**
   * Records a call as started and marks the connection used. Answers how many calls the account
   * has made since `since`, this one included.
   */
  startToolCall(call: ToolCallStart, since: Date): Promise<number>;
  finishToolCall(callId: string, outcome: ToolCallOutcome): Promise<void>;
  /** Deletes the account's call records older than `before`. */
  pruneToolCalls(accountId: string, before: Date): Promise<void>;
}
