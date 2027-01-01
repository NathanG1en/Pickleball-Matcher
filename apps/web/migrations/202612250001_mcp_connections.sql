-- #318: apps such as Claude and Gemini that a player connected through the MCP connector.
-- A token works only while its connection is here and not disconnected. Only the app's own
-- database role reads these tables.
create table if not exists mcp_connections (
  id text primary key,
  account_id text not null references player_accounts(id) on delete cascade,
  -- The Neon Auth user and the exact Google sign-in that approved the app.
  auth_user_id text not null,
  auth_session_id text not null,
  client_id text not null check (length(client_id) between 1 and 2048),
  client_name text not null check (length(client_name) between 1 and 100),
  redirect_host text not null check (length(redirect_host) between 1 and 255),
  -- The account's session version when it connected: a password change disconnects apps too.
  session_version integer not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  disconnected_at timestamptz,
  unique (auth_user_id, auth_session_id, client_id)
);
create index if not exists mcp_connections_account_idx on mcp_connections(account_id) where disconnected_at is null;
alter table mcp_connections enable row level security;

-- One row per tool call, for rate limits and to see what an app did. It holds no arguments,
-- names, tokens or emails.
create table if not exists mcp_tool_calls (
  id text primary key,
  connection_id text not null references mcp_connections(id) on delete cascade,
  account_id text not null references player_accounts(id) on delete cascade,
  tool text not null check (length(tool) between 1 and 64),
  outcome text not null check (outcome in ('started', 'ok', 'refused', 'failed', 'rate_limited')),
  created_at timestamptz not null default now()
);
create index if not exists mcp_tool_calls_account_time_idx on mcp_tool_calls(account_id, created_at);
create index if not exists mcp_tool_calls_connection_idx on mcp_tool_calls(connection_id);
alter table mcp_tool_calls enable row level security;
