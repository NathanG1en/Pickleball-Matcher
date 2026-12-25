import "server-only";

import type postgres from "postgres";

import type {
  McpConnection,
  McpConnectionKey,
  McpConnectionRepository,
  ToolCallOutcome,
  ToolCallStart,
} from "@/lib/mcp/connection-repository";

type ConnectionRow = {
  id: string;
  account_id: string;
  auth_user_id: string;
  auth_session_id: string;
  client_id: string;
  client_name: string;
  redirect_host: string;
  session_version: number;
  created_at: Date;
  last_used_at: Date | null;
  disconnected_at: Date | null;
};

const mapConnection = (row: ConnectionRow): McpConnection => ({
  id: row.id,
  accountId: row.account_id,
  authUserId: row.auth_user_id,
  authSessionId: row.auth_session_id,
  clientId: row.client_id,
  clientName: row.client_name,
  redirectHost: row.redirect_host,
  sessionVersion: Number(row.session_version),
  createdAt: row.created_at,
  lastUsedAt: row.last_used_at,
  disconnectedAt: row.disconnected_at,
});

export class PostgresMcpConnectionRepository implements McpConnectionRepository {
  constructor(private readonly database: postgres.Sql) {}

  async saveConnection(connection: McpConnection): Promise<McpConnection> {
    const [row] = await this.database<ConnectionRow[]>`
      insert into mcp_connections (
        id, account_id, auth_user_id, auth_session_id, client_id, client_name, redirect_host,
        session_version, created_at, last_used_at, disconnected_at
      ) values (
        ${connection.id}, ${connection.accountId}, ${connection.authUserId}, ${connection.authSessionId},
        ${connection.clientId}, ${connection.clientName}, ${connection.redirectHost},
        ${connection.sessionVersion}, ${connection.createdAt}, ${connection.lastUsedAt}, ${connection.disconnectedAt}
      )
      on conflict (auth_user_id, auth_session_id, client_id) do update
        set account_id = excluded.account_id,
            client_name = excluded.client_name,
            redirect_host = excluded.redirect_host,
            session_version = excluded.session_version,
            created_at = excluded.created_at,
            disconnected_at = null
      returning *
    `;
    return mapConnection(row!);
  }

  async findConnection(key: McpConnectionKey): Promise<McpConnection | null> {
    const [row] = await this.database<ConnectionRow[]>`
      select * from mcp_connections
      where auth_user_id = ${key.authUserId}
        and auth_session_id = ${key.authSessionId}
        and client_id = ${key.clientId}
    `;
    return row ? mapConnection(row) : null;
  }

  async resolveConnection(key: McpConnectionKey): Promise<McpConnection | null> {
    const [row] = await this.database<ConnectionRow[]>`
      select c.*
      from mcp_connections c
      join player_accounts a on a.id = c.account_id
      where c.auth_user_id = ${key.authUserId}
        and c.auth_session_id = ${key.authSessionId}
        and c.client_id = ${key.clientId}
        and c.disconnected_at is null
        and a.email_verified = true
        and a.session_version = c.session_version
    `;
    return row ? mapConnection(row) : null;
  }

  async listConnections(accountId: string): Promise<readonly McpConnection[]> {
    const rows = await this.database<ConnectionRow[]>`
      select * from mcp_connections
      where account_id = ${accountId} and disconnected_at is null
      order by created_at desc, id
    `;
    return rows.map(mapConnection);
  }

  async disconnectClient(accountId: string, clientId: string, at: Date): Promise<number> {
    const rows = await this.database`
      update mcp_connections set disconnected_at = ${at}
      where account_id = ${accountId} and client_id = ${clientId} and disconnected_at is null
      returning id
    `;
    return rows.length;
  }

  async disconnect(connectionId: string, at: Date): Promise<void> {
    await this.database`
      update mcp_connections set disconnected_at = ${at}
      where id = ${connectionId} and disconnected_at is null
    `;
  }

  async startToolCall(call: ToolCallStart, since: Date, limit?: number): Promise<number> {
    // One round-trip: update last_used_at, count active and rate-limited rows in the window,
    // and insert either a 'started' row (under limit) or at most one 'rate_limited' row per window.
    const cap = limit ?? null;
    const [row] = await this.database<{ calls: number }[]>`
      with used as (
        update mcp_connections set last_used_at = ${call.at} where id = ${call.connectionId}
      ),
      window_counts as (
        select
          count(*) filter (where outcome <> 'rate_limited')::int as active_calls,
          count(*) filter (where outcome = 'rate_limited')::int as limited_calls
        from mcp_tool_calls
        where account_id = ${call.accountId} and created_at > ${since}
      ),
      inserted as (
        insert into mcp_tool_calls (id, connection_id, account_id, tool, outcome, created_at)
        select
          ${call.id},
          ${call.connectionId},
          ${call.accountId},
          ${call.tool},
          case when ${cap}::int is not null and active_calls >= ${cap}::int then 'rate_limited' else 'started' end,
          ${call.at}
        from window_counts
        where ${cap}::int is null or active_calls < ${cap}::int or limited_calls = 0
        returning id
      )
      select (window_counts.active_calls + 1)::int as calls
      from window_counts
    `;
    return row?.calls ?? 0;
  }

  async finishToolCall(callId: string, outcome: ToolCallOutcome): Promise<void> {
    await this.database`update mcp_tool_calls set outcome = ${outcome} where id = ${callId}`;
  }

  async pruneToolCalls(accountId: string, before: Date): Promise<void> {
    await this.database`
      delete from mcp_tool_calls where account_id = ${accountId} and created_at < ${before}
    `;
  }
}
