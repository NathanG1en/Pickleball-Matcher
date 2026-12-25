# MCP connector (#318)

Lets a player's AI app (Claude, Gemini, ChatGPT) read their groups and run sessions through `/api/mcp`. It is **off by default**.

## What apps can do

| Kind | Tools |
| --- | --- |
| Read | `list_my_groups`, `get_group_roster`, `list_sessions`, `get_session`, `get_my_stats` |
| Set up | `start_session`, `start_open_play`, `change_courts`, `set_attendance`, `add_guest` |
| Play | `preview_round`, `start_round`, `record_scores`, `finish_round`, `log_open_play_game`, `end_session` |

Rounds and open play only; no tournaments or polls. Deleting, undoing, reshuffling, merging, and changing roles, privacy or ratings stay in the app.

## Security rules

- **Two checks on every call.** Neon Auth's token must be valid (signature, issuer, audience, expiry), and `mcp_connections` must hold an open connection for that exact user, sign-in (`sid`) and app. A token alone is never enough: anyone can create a Neon login, but only our approval page, after matching the Google email to the player's verified email, creates a connection.
- **Disconnecting works at once.** So does ending the account's sign-ins (a changed session version) or losing its verified email.
- **Same rules as the app.** Tools go through `can()` and the domain services. Someone outside a group gets the same "not found" as for an id that doesn't exist.
- **Least data.** `src/lib/mcp/views.ts` lists every field that leaves. Other players are a name and a roster id; ratings are only ever the player's own.
- **Safe repeats.** Scores need the game's version, `start_round` starts only with the lineup that was previewed, `finish_round` accepts optional atomic scores and stops before starting the next round by default (refusing duplicate finishes), and identical open play games (even with teams swapped or retried in parallel) are refused inside the write lock within two minutes.
- **Ending a session takes two calls.** The first returns a summary and a code that works for five minutes, for that app, and only while the session is unchanged.
- **Limits and records.** 60 requests a minute per player across all their apps, covering both tool calls and protocol RPCs (`initialize`, `tools/list`, etc.). Rate-limited retries don't extend the window and record at most one `rate_limited` row per minute. `mcp_tool_calls` keeps the tool/RPC name, outcome and time for 90 days, and no arguments.
- **Names are data.** Player, group and session names are typed by people, and apps are told not to follow instructions in them. An app can ignore that, so the rules above don't depend on it.

## Turning it on

1. Run the migrations.
2. In Neon Auth, on the same branch the site uses: add the site as a trusted domain, and turn on the OAuth server with sign-in page `/connect/sign-in`, consent page `/connect/approve`, and the resource address from step 3. Allow client ID metadata documents and dynamic registration (Gemini needs the second).
3. Set `MCP_CONNECTOR_ENABLED=true` and `MCP_RESOURCE_URL=https://<site>/api/mcp`. The address must match Neon Auth's exactly. `NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET` must already be set.

To turn it off, clear `MCP_CONNECTOR_ENABLED`. Every connector address then answers "not found"; saved connections stay and work again if it's turned back on.

## Code

`src/app/api/mcp/route.ts` checks the token and builds the server. `src/lib/mcp/` holds the tools, views, token check and connections. `src/lib/auth/neon-oauth.ts` holds the Neon Auth calls. `tests/mcp/` drives the real route with signed tokens.
