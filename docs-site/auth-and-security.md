# Auth, RBAC & Privacy

Pickleball Matchmaker separates **authentication** (who the visitor is: a registered player account, a device-scoped guest, both, or neither) from **group authorization** (what that visitor is permitted to do in a specific group) and **profile privacy** (which portions of a player's profile a viewer can see).

---

## Multi-Identity Authentication Architecture

Signed `httpOnly`, `sameSite: "lax"` HS256 JWT cookies carry visitor identity. The first three are signed with the 32+-byte key from `getPlayerSessionSigningKey()` (`src/lib/auth/session-secret.ts`); `google_return` uses `NEON_AUTH_COOKIE_SECRET`, which the proxy already needs:

| Cookie | Audience (`aud`) | TTL | Payload | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `player_session` | `pickleball-player` | 30 days | `{ accountId, sv }` (`sub = accountId`, `jti`) | Primary authenticated player account session with `session_version` revocation (`#220`). |
| `guest_session` | `pickleball-guest` | 24 hours | `{ guests: Record<groupId, playerId> }` (`sub = "guest"`) | Per-group device identity for visitors who join a group as an unauthenticated guest. |
| `pending_google_signup` | `pickleball-google-signup` | 30 minutes | `{ email, name }` | Server-signed handoff holding a Google-verified email between `/auth/google/complete` and `/player-signup/finish`. |
| `google_return` | `pickleball-google-return` | 2 minutes | `{ email, name, emailVerified }` | Proof that this browser just came back from Google (`#320`). Sent only to `/auth/google/complete`, and deleted once it signs the player in. |

### Password Authentication & Session Version Revocation <span class="arch-tag arch-tag--issue">#220</span>

Password-based sign-up and sign-in (`src/app/actions/player-account.ts`, with the rules in `src/lib/domain/player-account-service.ts`) enforce several defensive invariants:

- **Cost-12 bcrypt with 72-byte ceiling**: Passwords are hashed with `bcryptjs` at `PASSWORD_HASH_COST = 12` (`src/lib/auth/passwords.ts`), and passwords over 72 UTF-8 bytes are refused to avoid silent bcrypt truncation.
- **Same work for an unknown account**: `PlayerAccountService.authenticate` checks the password through `PasswordHasher.matches`. With no account it still runs a full cost-12 comparison against `DUMMY_PASSWORD_HASH` (`src/lib/auth/passwords.ts`), so response time does not reveal whether a username or email exists.
- **Cross-device revocation via `session_version`**: Changing or resetting a password atomically executes `SET password_hash = $1, session_version = session_version + 1` (`src/lib/db/postgres-identity-repository.ts:171-177`). On every request, `getActivePlayerAccountId` (`src/app/actions/action-context.ts:142-161`, memoized per RSC render via React `cache()`) verifies the cookie's `sv` claim against `player_accounts.session_version`:

```ts title="src/app/actions/action-context.ts:142-161"
export const getActivePlayerAccountId = cache(async (): Promise<string | null> => {
  try {
    const cookieStore = await cookies();
    const session = await readPlayerSession(cookieStore.get(PLAYER_SESSION_COOKIE)?.value);
    if (!session) return null;
    return (await isCurrentPlayerSession(session)) ? session.accountId : null;
  } catch {
    return null;
  }
});

/**
 * A signed cookie is only current while its session version matches the account's: changing
 * or resetting the password moves the version on and signs other devices out (#220). A missing
 * account is left to the pages, as before.
 */
export async function isCurrentPlayerSession(session: PlayerSessionClaims): Promise<boolean> {
  const currentVersion = await getActionRepository().getPlayerSessionVersion(session.accountId);
  return currentVersion === null || currentVersion === session.sessionVersion;
}
```

`updatePlayerPasswordAction` then reissues `player_session` on the initiating device (`reissueSessionCookie`), signing out all other devices immediately while keeping the current session active. `GET /api/session/status` performs the same check and deletes stale cookies from the browser.

### Neon Auth, Google OAuth & Allowlisted Proxy

Neon Auth (`@neon/auth`) serves **two distinct roles** without ever owning the app's primary session cookie:

1. **Google OAuth sign-in**:
   - `src/app/api/auth/[...path]/route.ts` proxies browser requests to Neon Auth, **strictly allowlisting only three method/path pairs** and returning `404` for everything else:

```ts title="src/app/api/auth/[...path]/route.ts:12-31"
const ALLOWED = new Set(["POST sign-in/social", "GET get-session", "POST sign-out"]);

type Handlers = ReturnType<ReturnType<typeof getNeonAuth>["handler"]>;
type Handler = Handlers["GET"];
type Method = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

// Built on the first allowed request, so a missing Neon Auth setting fails that request with a
// clear error instead of breaking the build.
let handlers: Handlers | null = null;

function allowOnly(method: Method): Handler {
  return (async (request: NextRequest, context: Parameters<Handler>[1]) => {
    const path = request.nextUrl.pathname.replace(/^\/api\/auth\/?/, "");
    if (!ALLOWED.has(`${method} ${path}`)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    handlers ??= getNeonAuth().handler();
    return handlers[method](request, context);
  }) as Handler;
}
```

   **Why this allowlist is security-critical:** Neon Auth has its own email sign-up and sign-in. The allowlist keeps those endpoints out of the browser's reach, so Neon sessions start with Google here. The return page does not rely on that alone (<span class="arch-tag arch-tag--issue">#320</span>): it never reads a Neon session, only the signed cookie described next.
   - `src/proxy.ts` runs **only** on `matcher: ["/auth/google/complete"]`. It strips any Neon session the request brought along, lets `getNeonAuth().middleware(...)` swap Google's one-time verifier for a new session, asks Neon Auth who that new session belongs to, and stores the answer in the signed `google_return` cookie (`src/lib/auth/google-return.ts`).
   - `src/app/auth/google/complete/route.ts` trusts only that cookie and requires `emailVerified`. An account that has verified the same email gets a `player_session` cookie (at its current `session_version`) and goes to `safeReturnPath(next)`. An account that never verified it is not opened, because someone else may have made it. First-time Google users receive a signed `pending_google_signup` cookie and go to `/player-signup/finish` (with a username suggested by `suggestUsernameForEmail` in `src/lib/auth/social-sign-in.ts`), where `completeGoogleSignupAction` reads the email only from the signed cookie, never from form input.
2. **Headless OTP Email Delivery (`src/lib/auth/neon-auth.ts`)**:
   - Verification codes and password reset OTPs are sent server-to-server via Neon Auth's mailer (`auth@mail.myneon.app`).
   - When creating a Neon Auth shadow user solely to dispatch OTPs, `neonSignup` assigns a random 24-byte unguessable password (`Np-<hex>`) so the shadow user can never be signed into directly.
   - `neonTriggerEmailVerification` calls `neonSendVerificationOtp` *first* and `neonSignup` *second* so both already-registered and brand-new emails receive exactly one OTP email without leaking account existence.

### Guest Device Sessions (`src/lib/auth/guest-session.ts`)

Unauthenticated visitors who join a group as a guest store a signed `{ guests: Record<groupId, playerId> }` map in `guest_session` (24-hour TTL). `recordGuestPlayer`, `clearGuestPlayer`, and `getGuestPlayerIdForGroup` manage per-group entries without clobbering guest memberships in other groups.

---

## Brute-Force & Rate Limiting

Because Netlify production runs across ephemeral serverless Node.js instances, an in-memory Map would reset on cold starts and fail to coordinate across concurrent instances. Sign-in and other account attempts are therefore limited in Postgres (`auth_rate_limits` table + `check_auth_rate_limit` PL/pgSQL function, `migrations/202612200002_player_login_throttle_and_session_version.sql`).

- **Subject keying (`loginSubjectHash`)**: Computes `HMAC-SHA256(key, "${identifier.trim().toLowerCase()}|${clientAddress}")`, where `clientAddressFrom` prefers Netlify's `x-nf-client-connection-ip` header before falling back to the first `x-forwarded-for` entry. Raw usernames, emails, and IP addresses are never stored.
- **Sign-in limit (`src/lib/auth/login-throttle.ts:13-16`)**: `PLAYER_LOGIN_MAX_FAILURES = 10` failures within a `15-minute` window triggers a `15-minute` lockout (`FOR UPDATE` row lock inside `check_auth_rate_limit` prevents race bypasses). Successful login deletes the throttle row.
- **Other limits (`AUTH_LIMITS`, <span class="arch-tag arch-tag--issue">#310</span>)**: These count every attempt, not only failures. Sign-up allows 20 per address in 15 minutes. Reset requests allow 20 per address in 15 minutes and 5 per username or email in an hour. Verification emails allow 5 an hour per account and per recipient. Guessing an emailed code allows 10 per email and address in 15 minutes, 30 per address in 15 minutes, and 50 per email in an hour from anywhere.
- **Fail-open resilience**: In `playerLoginAction` (`src/app/actions/player-account.ts:263-270`), if the throttle query fails due to a transient DB hiccup, the error is logged and login is not blocked by throttle unavailability.
- **Test parity**: `setTestDependencies({ repository })` automatically binds `InMemoryLoginThrottle` (`src/lib/auth/login-throttle.ts:115-141`), which mirrors the exact Postgres window/lockout state machine without needing a database.

!!! note "Legacy Organizer PIN Throttle"
    `src/lib/auth/rate-limit.ts` (`checkOrganizerRateLimit`) and the `organizer_login_attempts` table (`migrations/202610060002_organizer_rate_limit.sql`) remain from the retired organizer PIN era (`groups.organizer_pin_hash` was dropped in `202612220001_drop_organizer_pin_hash.sql`). All active authentication throttling routes through `PostgresLoginThrottle` and `auth_rate_limits`.

---

## Centralized Group RBAC (`GroupAccess` & `can()`) <span class="arch-tag arch-tag--issue">#226</span>

Every authorization check in a group—whether in a Server Component, a Server Action, a domain service, a polling Route Handler, or an MCP tool—routes through `can(access, action, context)` in `src/lib/auth/group-access.ts`.

### Lazy-Memoized Fact Loading (`GroupAccess`)

`GroupAccess` caches four asynchronous facts (`groupLoad`, `organizerLoad`, `rosterLoad`, `guestLoad`) on first access and lets callers seed already-loaded `group` or `roster` records:

```ts title="src/lib/auth/group-access.ts:31-103"
export class GroupAccess {
  private groupLoad?: Promise<GroupRecord | null>;
  private organizerLoad?: Promise<boolean>;
  private rosterLoad?: Promise<readonly PlayerRecord[]>;
  private guestLoad?: Promise<string | null>;

  constructor(
    private readonly repository: GroupAccessRepository,
    readonly groupId: string,
    readonly actor: Actor,
    loaded: { group?: GroupRecord | null; roster?: readonly PlayerRecord[] } = {},
  ) {
    if (loaded.group !== undefined) this.groupLoad = Promise.resolve(loaded.group);
    if (loaded.roster) this.rosterLoad = Promise.resolve(loaded.roster);
  }

  get accountId(): string | null {
    return this.actor.accountId;
  }

  group(): Promise<GroupRecord | null> {
    return (this.groupLoad ??= this.repository.getGroup(this.groupId));
  }

  /** The host, or an organizer the host appointed. */
  isOrganizer(): Promise<boolean> {
    const { accountId } = this;
    return (this.organizerLoad ??= accountId
      ? this.repository.isGroupOrganizer(this.groupId, accountId)
      : Promise.resolve(false));
  }

  async isHost(): Promise<boolean> {
    const group = await this.group();
    return Boolean(this.accountId && group?.ownerAccountId === this.accountId);
  }

  async permissions(): Promise<GroupOrganizerPermissions> {
    return parseGroupOrganizerPermissions((await this.group())?.organizerPermissions);
  }

  roster(): Promise<readonly PlayerRecord[]> {
    return (this.rosterLoad ??= this.repository.listPlayers(this.groupId, { includeInactive: true }));
  }

  guestPlayerId(): Promise<string | null> {
    return (this.guestLoad ??= this.actor.guestPlayerId());
  }

  /** The signed-in account's active roster player. */
  async accountPlayer(): Promise<PlayerRecord | null> {
    const { accountId } = this;
    if (!accountId) return null;
    return (await this.roster()).find((p) => p.accountId === accountId && p.active) ?? null;
  }

  /** The active roster player this device joined as a guest. */
  async guestPlayer(): Promise<PlayerRecord | null> {
    const guestId = await this.guestPlayerId();
    if (!guestId) return null;
    return (await this.roster()).find((p) => p.id === guestId && p.active) ?? null;
  }

  /** The player acting: the account's player when signed in, otherwise the guest's. */
  async actingPlayer(): Promise<PlayerRecord | null> {
    return this.accountId ? this.accountPlayer() : this.guestPlayer();
  }

  /** On the active roster, as an account or as this device's guest. */
  async isMember(): Promise<boolean> {
    return Boolean((await this.accountPlayer()) ?? (await this.guestPlayer()));
  }
}
```

### Decision Routing in `can()`

--8<-- "who-can.html"

```ts title="src/lib/auth/group-access.ts:139-186"
export async function can(
  access: GroupAccess,
  action: GroupAction,
  context: { readonly endedAt?: Date | null; readonly now?: Date } = {},
): Promise<GroupDecision> {
  switch (action) {
    case "organize":
      return decide(await access.isOrganizer());

    case "host":
      return decide(await access.isHost());

    case "belong":
      if (await access.isOrganizer()) return ALLOW;
      return decide(Boolean(await access.accountPlayer()));

    case "view_session": {
      if (!access.accountId && !(await access.guestPlayerId())) return DENY;
      if (await access.isMember()) return ALLOW;
      return decide(await access.isOrganizer());
    }

    case "start_open_play":
    case "revise_completed_session": {
      if (await access.isOrganizer()) return ALLOW;
      if (!access.accountId) return DENY;
      if (!(await access.group())) return DENY;
      if (await access.isHost()) return ALLOW;
      const permissions = await access.permissions();
      const memberKey = action === "start_open_play" ? "members_start_open_play" : "members_revise_session";
      if (!permissions[memberKey]) return DENY;
      if (!(await access.accountPlayer())) return DENY;
      if (
        action === "revise_completed_session" &&
        !isWithinRevisionWindow(context.endedAt, permissions.members_revise_session_window_hours, context.now ?? new Date())
      ) {
        return { allowed: false, reason: "window_closed" };
      }
      return ALLOW;
    }

    default: {
      if (await access.isHost()) return ALLOW;
      if (!(await access.isOrganizer())) return DENY;
      return decide((await access.permissions())[action]);
    }
  }
}
```

### Permission Keys & Revision Window (`src/lib/auth/group-permissions.ts`)

`GroupOrganizerPermissions` (stored as JSONB on `groups.organizer_permissions`) supports 5 organizer-delegatable keys (`edit_group_name` default `true`, `edit_group_privacy` default `true`, `manage_organizers`, `manage_member_permissions`, `delete_group` default `false`) and 2 member-delegatable keys (`members_start_open_play`, `members_revise_session` default `false`) plus `members_revise_session_window_hours` (`2`, `6`, `12`, `24`, `48`, or `null` for unlimited).

`isWithinRevisionWindow(endedAt, windowHours, now)` returns `true` when `windowHours == null` and checks `now.getTime() - endedAt.getTime() <= windowHours * 3_600_000` otherwise. When denied due to expiration, `can()` returns `{ allowed: false, reason: "window_closed" }` so callers display `"The editing window for this session has closed."` rather than a generic permission error.

### Server Action Guard Wrappers

Actions and pages never construct `GroupAccess` manually; they call thin wrappers built on `getGroupAccess` (`src/app/actions/group-access.ts`) and `action-context.ts`:

| Wrapper | File | Behavior |
| :--- | :--- | :--- |
| `getGroupAccess(groupId, loaded?)` | `src/app/actions/group-access.ts:18-32` | Resolves current account (unless pre-supplied) and returns a request-scoped `GroupAccess`. |
| `requireOrganizer(groupId)` | `src/app/actions/action-context.ts:107-110` | Throws `AuthorizationError` (HTTP 403) unless `can(access, "organize").allowed`. |
| `requireGroupPermission(groupId, perm)` | `src/app/actions/action-context.ts:113-124` | Loads group + account in parallel; throws `AuthorizationError` unless `can(access, perm).allowed`. |
| `requireGroupHost(groupId)` | `src/app/actions/action-context.ts:128-140` | Requires signed-in player and `can(access, "host").allowed`. |
| `canViewGroupSession(groupId, roster?)` | `src/app/actions/session-access.ts:13-18` | Shared by RSC session pages and both live-sync Route Handlers so polling never leaks private sessions (`#219`). |
| `canReviseCompletedSession(groupId, session)` | `src/app/actions/session-revision.ts:13-21` | Evaluates `revise_completed_session` with `defaultDependencies.now()`. |

---

## Error Sanitization Boundary <span class="arch-tag arch-tag--issue">#221</span> <span class="arch-tag arch-tag--issue">#227</span>

Errors thrown inside server code fall into two strictly separated categories:

1. **Application errors (`AppError` subclasses)** — `DomainError` (`400`, `403`, `404` or `409` by code, `src/lib/domain/errors.ts`), `AuthorizationError` (`403`), `RepositoryConflictError` (`409`), and `PollError`. Their messages are written for players and returned verbatim to the client.
2. **Infrastructure errors** — `PostgresError`, `postgres.js` connection errors (`CONNECT_TIMEOUT`, `CONNECTION_CLOSED`), SQLSTATE codes, and Node OS errors (`errno`, `syscall`). `publicErrorMessage` logs them server-side and substitutes the action's safe `fallback` string:

```ts title="src/lib/errors/public-error.ts:24-40"
export function isInfrastructureError(error: Error): boolean {
  if (error instanceof AppError || APPLICATION_ERROR_NAMES.has(error.name)) return false;
  if (error.name === "PostgresError") return true;
  const details = error as Error & { code?: unknown; errno?: unknown; syscall?: unknown };
  // postgres.js connection errors (CONNECT_TIMEOUT, CONNECTION_CLOSED, ...), SQLSTATE codes,
  // and Node system errors (ECONNREFUSED, ...) all carry a driver/system code.
  return typeof details.code === "string" || details.errno !== undefined || details.syscall !== undefined;
}

export function publicErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  if (isInfrastructureError(error)) {
    console.error("[server] Hid an internal error from the client:", error);
    return fallback;
  }
  return error.message;
}
```

`actionErrorResult` (`src/app/actions/action-result.ts:54-79`) shows a refusal that names a form field beside that field, and adds two escape hatches for Server Actions:
- **`onError` + `whenUniqueViolation(answer)`**: Intercepts Postgres SQLSTATE `23505` (or SQLite `SQLITE_CONSTRAINT_UNIQUE`, via `src/lib/errors/unique-violation.ts`) before sanitization so race-condition duplicate usernames/emails return friendly field errors.
- **`hideErrorDetails: true`**: Used on sensitive authentication actions (`playerLoginAction`, `createAccountGroupAction`, `verifyEmailAction`) to collapse thrown errors into `fallback` while logging the root error on the server. An action can still show service refusals by passing `domainRefusal` as `onError`.

---

## Profile Visibility & Privacy Clamping

Player profile privacy (`src/lib/privacy/profile-visibility.ts`) operates at **three ordered visibility levels**: `only_you` (rank `1`), `group_members` (rank `2`), and `everyone` (rank `3`), across **five independent portions**: `profile`, `activities`, `ratingStats`, `chemistry`, and `groups`.

Two invariants prevent contradictory privacy states:

1. **Master ceiling clamping (`clampVisibilityLevel`)**: `parseProfileVisibilitySettings` clamps `activities`, `ratingStats`, `chemistry`, and `groups` so no sub-portion can ever exceed the master `profile` level (`profile-visibility.ts:71-80`). Setting `profile: "group_members"` automatically caps `ratingStats` and `chemistry` at `group_members` even if legacy JSON stored `"everyone"`.
2. **Owner bypass + server-side redaction (`resolveProfileVisibility`)**: Account owners always see all five portions. For other viewers, `canViewPortion` checks overall `isPublic` / `settings.profile` first, then the requested portion against `isGroupMember`. If overall viewing is denied, `resolveProfileVisibility` returns a minimal `{ isRestricted: true }` shell stripping `skillLevel`, `rating`, `bestPartner`, and `viewerSynergyScore` before the payload reaches the browser.

---

## AI App Connections (MCP) <span class="arch-tag arch-tag--issue">#318</span>

A player can let an AI app such as Claude or Gemini act for them through `POST /api/mcp`. The connector is **off** unless `MCP_CONNECTOR_ENABLED` is `true`, and every connector page and route then answers "not found".

A request has to pass three checks:

1. **The token is real.** `verifyAccessToken` (`src/lib/mcp/access-token.ts`) checks the Neon Auth token's signature, issuer, audience and expiry.
2. **The player approved this app.** `McpConnectionService.resolve` (`src/lib/mcp/connection-service.ts`) needs an open row in `mcp_connections` for that exact user, sign-in and app. Anyone can create a Neon login, so a valid token alone is refused. Disconnecting the app, changing the password, or losing the verified email stops access at once.
3. **The player may do this in this group.** Each tool goes through `ToolContext` (`src/lib/mcp/tool-context.ts`), which asks `can()`. Someone outside the group gets the same "not found" as for an id that doesn't exist.

Calls are limited to 60 a minute per player across all their apps. `mcp_tool_calls` keeps the tool name, outcome and time, never the arguments. See [Feature Subsystems](feature-subsystems.md#6-mcp-connector-srclibmcp) for the tools.
