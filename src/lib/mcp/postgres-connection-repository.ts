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

  async startToolCall(call: ToolCallStart, since: Date): Promise<number> {
    // One round-trip: update last_used_at, insert the call, and count non-rate-limited calls
    // in the window (adding this newly inserted row, which isn't visible in the same CTE snapshot).
    // Excluding rate_limited prevents a retry storm from locking an account out indefinitely.
    const [row] = await this.database<{ calls: number }[]>`
      with used as (
        update mcp_connections set last_used_at = ${call.at} where id = ${call.connectionId}
      ),
      inserted as (
        insert into mcp_tool_calls (id, connection_id, account_id, tool, outcome, created_at)
        values (${call.id}, ${call.connectionId}, ${call.accountId}, ${call.tool}, 'started', ${call.at})
        returning id
      )
      select (
        (select count(*)::int from mcp_tool_calls
         where account_id = ${call.accountId} and created_at > ${since} and outcome <> 'rate_limited')
        + (select count(*)::int from inserted)
      )::int as calls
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
