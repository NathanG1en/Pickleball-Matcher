# Client, Live Sync & UI System

<div class="arch-links-row">
  <span class="arch-tag arch-tag--prod">Production · Netlify + Neon</span>
  <span class="arch-tag arch-tag--preview">Preview · Cloudflare Workers</span>
  <span class="arch-tag arch-tag--issue">#231 Read-Only Auto-Close</span>
  <span class="arch-tag arch-tag--issue">#233 Pure Client Reducers</span>
  <span class="arch-tag arch-tag--issue">#234 Lean Sync Stamps</span>
  <span class="arch-tag arch-tag--issue">#235 Client-Server Convention</span>
</div>

Pickleball Matchmaker is built for **courtside mobile operation in bright outdoor sunlight**: multiple players and organizers watch and score the same live session simultaneously on cellular networks, phones lock in pockets between 15-minute games, and installed PWAs run without browser chrome. This chapter documents the Next.js 16 App Router surface, the Route Handler vs. Server Action boundary, adaptive multi-device live sync, pure optimistic client state, and the automated neobrutalist design system.

---

## 1. App Router Route Map (`src/app/`)

Every route follows a strict **Server Component data loader + focused Client Component interactive shell** pattern ([System Architecture](architecture.md)):

- **React Server Components (`page.tsx`, `layout.tsx`)** resolve authentication once per render pass via React `cache()` (`getActivePlayerAccountId`, `getCachedPlayerAccount` in `src/app/actions/action-context.ts:140-164`), evaluate group authorization through `getGroupAccess(groupId)` (`src/app/actions/group-access.ts`), run parallel repository reads with `Promise.all`, apply non-mutating projections such as `viewOpenPlaySession` (<span class="arch-tag arch-tag--issue">#231</span>), and stream skeletons through sibling `loading.tsx` boundaries.
- **Client Components (`"use client"`)** own ephemeral interaction state—unsaved score drafts, drag-and-drop lineup edits, optimistic round advancement, modal focus traps, and background sync timers.

### Core Production Route Tree

| Surface | Route Pattern | Server Entry & Loading Boundary | Interactive Client Shell(s) | Primary Responsibility |
| :--- | :--- | :--- | :--- | :--- |
| **Root Shell** | `/*` | `src/app/layout.tsx`, `error.tsx` (`"use client"`), `global-error.tsx` (`"use client"`), `not-found.tsx`, `manifest.ts` | `AppNavigationShell` (`ResponsiveNavigation`, `SessionGuard`, `OnboardingWalkthrough`), `ServiceWorkerRegister` | Loads `@fontsource/*` weights and flushes the page at once; the account and navigation stream in behind `<Suspense>` (<span class="arch-tag arch-tag--issue">#312</span>). |
| **Home** | `/` | `src/app/(home)/page.tsx` + `loading.tsx` | Home dashboard cards & quick actions | Active session banners, votable court polls, personal stats, and entry points to groups. Sections stream independently. |
| **Auth & Recovery** | `/player-login`<br>`/player-signup`<br>`/player-signup/finish`<br>`/verify-email`<br>`/forgot-password`<br>`/reset-password`<br>`/auth/google/complete` | RSC `page.tsx` files + `GET` Route Handler at `src/app/auth/google/complete/route.ts` | Auth form components & `OtpInput` | Username/password login, 6-digit OTP email verification/recovery, and Google OAuth completion (issuing `PLAYER_SESSION_COOKIE` or `PENDING_GOOGLE_SIGNUP_COOKIE`). |
| **Group Setup & Dashboard** | `/setup`<br>`/g/[groupId]`<br>`/g/[groupId]/join`<br>`/g/[groupId]/players` | `setup/page.tsx` (+ `loading.tsx`)<br>`g/[groupId]/(dashboard)/page.tsx` (+ `loading.tsx`)<br>`join/page.tsx` (+ `loading.tsx`)<br>`players/page.tsx` (+ `loading.tsx`) | `JoinGroupClient`<br>`PlayersClient`<br>Group settings & overview tabs | Group creation (host auto-added to roster), public join flow, roster/guest management, organizer permissions, session history. |
| **Live Sessions** | `/g/[groupId]/sessions/new`<br>`/g/[groupId]/sessions/[sessionId]` | `sessions/new/page.tsx` (+ `loading.tsx`)<br>`sessions/[sessionId]/page.tsx` (+ `loading.tsx`) | `NewSessionClient`<br>`SessionManagerClient` (Round mode)<br>`OpenPlayManagerClient` (Open Play) | Attendance check-in, court sizing, deterministic initial round proposal (`defaultLineupSeed`), live scoring, partner requests, completed-session revision. |
| **Court Polls** | `/g/[groupId]/polls/new`<br>`/g/[groupId]/polls/[pollId]` | `polls/new/page.tsx`<br>`polls/[pollId]/page.tsx` | Poll builder, voter matrix, weather badges, push toggle | `vote` and `open_signup` court scheduling, time suggestions, Photon autocomplete, Open-Meteo forecasts. |
| **Tournaments** | `/g/[groupId]/tournaments/new`<br>`/g/[groupId]/tournaments/[tournamentId]` | `tournaments/new/page.tsx` (+ `loading.tsx`)<br>`tournaments/[tournamentId]/page.tsx` (+ `loading.tsx`) | Bracket tree & Team Battle line editors | Single-elimination division brackets and multi-team dual-meet line tournaments. |
| **Training Hub** | `/training`<br>`/training/drills/[challengeId]`<br>`/training/plan/new`<br>`/g/[groupId]/training/plan/new` | `training/(hub)/page.tsx` (+ `loading.tsx`)<br>`drills/[challengeId]/page.tsx` (+ `loading.tsx`)<br>`plan/new/page.tsx` (+ `loading.tsx`)<br>`g/[groupId]/training/plan/new/page.tsx` | `PersonalPlanForm`<br>`NewPlanForm`<br>Drill logger & hexagon `PracticeProfile` | 30 system drills, personal and group weekly plans (up to 6 drills), accuracy/streak tracking, partner drill verification. |
| **Players & Discovery** | `/players`<br>`/players/[username]`<br>`/players/find`<br>`/players/groups` | `players/(own)/page.tsx` (+ `loading.tsx`)<br>`[username]/page.tsx` (+ `loading.tsx`)<br>`find/page.tsx` (+ `loading.tsx`)<br>`groups/page.tsx` (+ `loading.tsx`) | Profile tabs, privacy toggles, search & directory filters | DUPR rating trajectory, Chemistry Spotlight (`getBestPartner`), activity calendar, public player/group discovery. |
| **Guest Profiles** | `/guests/[shareToken]`<br>`/guests/[shareToken]/claim` | `src/app/guests/[shareToken]/page.tsx`<br>`claim/page.tsx` | Guest claim & stats shell | Shareable cross-group guest profile, with a confirmation page to claim it into a registered player account ([Auth, RBAC & Privacy](auth-and-security.md)). |
| **Season Recap** | `/recap` | `src/app/recap/page.tsx` | `RecapBook`, `RecapLottie` | Personalized 2026 3D flip-book season story and synchronous `1080×1440` PNG share-card generator. |
| **Connect an AI App** | `/connect/sign-in`<br>`/connect/approve` | `connect/sign-in/page.tsx`<br>`connect/approve/page.tsx` | Google sign-in and approval cards | Where a player approves an AI app for the MCP connector (<span class="arch-tag arch-tag--issue">#318</span>). "Not found" while the connector is off. |

### Dev & Design Preview Routes

Two routes exist strictly for local engineering diagnostics and visual regression inspection:

- **`/neon-auth-test`** (`src/app/neon-auth-test/layout.tsx:5-8` + `page.tsx`, `"use client"`): Interactive test harness for Neon Auth signup/OTP/session flows. Hard-gated in `NeonAuthTestLayout` via `if (process.env.NODE_ENV === "production") notFound();` (<span class="arch-tag arch-tag--issue">#220</span>).
- **`/recap-design-preview`** (`src/app/recap-design-preview/page.tsx:204-206`): Renders `RecapBook` against either `?sample=1` fictional data or `?username=...` live DB records. Hard-gated in RSC via `if (!isDev || (!signedInAccount || !canViewRecap(signedInAccount.username))) notFound();`.

---

## 2. All 9 API Route Handlers (`src/app/api/`)

Under the **Client-Server Convention (<span class="arch-tag arch-tag--issue">#235</span>)**, **100% of browser-initiated mutations** are implemented as Server Actions in `src/app/actions/` returning `ActionResult<T>` via `runAction` / `guardAction`.

**Why `src/app/api/` Route Handlers exist:** The Next.js App Router client runtime dispatches Server Actions **sequentially one at a time** to preserve mutation causal ordering. If background 2-second live-session polling, keystroke-driven venue autocomplete, or parallel multi-slot weather fetches were implemented as Server Actions, they would serialize inside that single-file queue—delaying courtside score saves behind slow third-party HTTP calls or stalled background polls. Route Handlers execute as standard concurrent `fetch()` requests completely outside the Server Action queue.

| # | Route Handler File | HTTP Method(s) | Purpose | Why Route Handler Instead of Server Action (#235) |
| :-: | :--- | :---: | :--- | :--- |
| 1 | `src/app/api/auth/[...path]/route.ts` | `GET`, `POST`, `PUT`, `DELETE`, `PATCH` | Proxies Neon Auth client SDK calls, strictly allowlisting **only** `POST sign-in/social`, `GET get-session`, and `POST sign-out` (`404` on all other paths). | External OAuth/SDK HTTP contract required by `@neon/auth` browser social sign-in while blocking direct Neon email/password endpoints from minting sessions trusted by `/auth/google/complete`. |
| 2 | `src/app/api/session/status/route.ts` | `GET` | Verifies `PLAYER_SESSION_COOKIE` JWT signature and checks `isCurrentPlayerSession` against the account's DB `sessionVersion` (#220), deleting revoked cookies. | Polled asynchronously by `<SessionGuard />` on window focus/navigation to detect cross-device password resets without queueing behind UI mutations. |
| 3 | `src/app/api/groups/[groupId]/sessions/[sessionId]/live-stamp/route.ts` | `GET` | Checks `canViewGroupSession(groupId)` (returning indistinguishable `404` if unauthorized) and returns `{ stamp }` from `buildSessionLiveStamp`. When `?stamp=` (a digest of the stamp on screen) is out of date, it also returns a `snapshot`: the session, roster, attendance and started rounds. | Polled every `2s` (foreground) / `20s` (background) by `useLiveSessionSync`; must never block or queue behind organizer score/round Server Actions. |
| 4 | `src/app/api/groups/[groupId]/sessions/[sessionId]/open-play-sync/route.ts` | `GET` | Computes SHA-256 sync stamp over lean `listOpenPlaySyncGames` (#234) + `viewOpenPlaySession` (#231); returns `{ unchanged: true }` if `?stamp=` matches, else full `{ session, players, attendance, games }`. | High-frequency multi-device background poll in `useOpenPlaySync`; read-only (`Cache-Control: no-store`) and isolated from `submitOpenPlayGameAction`. |
| 5 | `src/app/api/polls/places/route.ts` | `GET` | Authenticated proxy to Komoot Photon (`photon.komoot.io/api/`) with optional `(lat, lon)` bias, `4,000 ms` `AbortController` timeout, OSM deduplication, and 5-minute 150-entry in-memory cache. | Dispatched on keystrokes while typing court names; concurrent `fetch` allows aborting/superseding stale queries without stalling the action queue. |
| 6 | `src/app/api/polls/weather/route.ts` | `POST` | Validates up to `12` `{ key, latitude, longitude, playAt }` items with Zod and fetches Open-Meteo hourly forecasts in parallel (`Promise.all`). | Purely a **read** endpoint (`POST` is used solely to transmit a JSON array of up to 12 coordinate/timestamp lookups cleanly without unwieldy query strings). |
| 7 | `src/app/api/push/preferences/route.ts` | `GET` | Returns `ScopedPollNotificationPreferences` (`source: "poll" | "group" | "global" | "default"`) for optional `?groupId=&pollId=`. | Parallel client fetch when opening notification drawers; all preference writes live in `src/app/actions/push.ts`. |
| 8 | `src/app/api/push/subscriptions/route.ts` | `GET` | Returns `{ enabled, subscriptionCount, endpoints, vapidPublicKey, preferences }` for the signed-in account. | Read-only status check reconciling browser `PushManager.getSubscription()` with server DB state on mount; subscribe/unsubscribe mutations live in `src/app/actions/push.ts`. |
| 9 | `src/app/api/mcp/route.ts` | `POST` | The MCP connector (<span class="arch-tag arch-tag--issue">#318</span>): checks the bearer token and the approved connection, then runs one tool. `404` while the connector is off. | Called by AI apps, not the browser. It is the only route handler that writes, and it writes through the same `can()` and domain services as the actions. |

!!! note "Route Handlers Outside `/api/`"
    In addition to the 9 endpoints under `src/app/api/`, `src/app/.well-known/oauth-protected-resource/[[...path]]/route.ts` tells AI apps where to sign players in, and `src/app/auth/google/complete/route.ts` (`GET`) handles the browser redirect after Google OAuth completes (`src/proxy.ts` exchanges the Neon Auth verifier first and passes the identity in a signed cookie), issuing `PLAYER_SESSION_COOKIE` for existing verified emails or setting `PENDING_GOOGLE_SIGNUP_COOKIE` and redirecting new users to `/player-signup/finish` ([Auth, RBAC & Privacy](auth-and-security.md)).

---

## 3. Real-Time Live Session Sync Architecture

Rather than maintaining stateful WebSocket servers—which conflict with <span class="arch-tag arch-tag--prod">Production</span> **Netlify** serverless Node.js function lifecycles and Neon PgBouncer connection pooling—live sessions synchronize across devices via **adaptive jittered HTTP stamp polling**.

--8<-- "live-sync.html"

### Adaptive Jittered Polling (`src/lib/sessions/adaptive-polling.ts`)

```ts title="src/lib/sessions/adaptive-polling.ts:1-19"
export const ACTIVE_SESSION_POLL_INTERVAL_MS = 2_000;
export const BACKGROUND_SESSION_POLL_INTERVAL_MS = 20_000;
export const SESSION_POLL_JITTER_RATIO = 0.1;
/** The longest wait between polls after repeated failures (#292). */
export const MAX_SESSION_POLL_BACKOFF_MS = 60_000;

/**
 * The wait before the next live-session poll. Each failure in a row since the last success
 * doubles it, up to a minute, so a server error or a dropped connection isn't hammered every
 * two seconds; one success brings it back to normal.
 */
export function getSessionPollDelay(isBackground: boolean, random = Math.random, failures = 0): number {
  const baseDelay = isBackground
    ? BACKGROUND_SESSION_POLL_INTERVAL_MS
    : ACTIVE_SESSION_POLL_INTERVAL_MS;
  const backedOff = Math.max(baseDelay, Math.min(baseDelay * 2 ** Math.min(failures, 10), MAX_SESSION_POLL_BACKOFF_MS));
  const jitter = 1 + (random() * 2 - 1) * SESSION_POLL_JITTER_RATIO;
  return Math.round(backedOff * jitter);
}
```

- **Foreground tabs (`document.hidden === false`)** poll every **`2,000 ms ± 10%`** (`1,800 – 2,200 ms`), keeping courtside scoreboards within ~2 seconds of any score entry.
- **Background tabs (`document.hidden === true`)** drop 10× to **`20,000 ms ± 10%`** (`18,000 – 22,000 ms`), conserving phone battery and serverless invocations while locked.
- **`±10%` Uniform Jitter** desynchronizes devices that opened the session link simultaneously (e.g., from a QR code or push notification), preventing thundering-herd bursts against Neon Postgres.
- **Failures back off** (<span class="arch-tag arch-tag--issue">#292</span>): each failed poll in a row doubles the wait, up to `60` seconds (then jittered). One success brings it back to normal, and waking the phone or coming back online still checks at once.

### Round Sessions: `useLiveSessionSync` & `buildSessionLiveStamp`

For structured round-based sessions, `buildSessionLiveStamp` (`src/lib/sessions/live-stamp.ts:12-24`) serializes a deterministic text fingerprint over everything a spectator sees change mid-session:

```ts title="src/lib/sessions/live-stamp.ts:12-24"
export function buildSessionLiveStamp(
  session: Pick<SessionRecord, "status" | "currentRoundNumber" | "version">,
  startedRounds: readonly LiveStampRound[],
): string {
  const rounds = startedRounds.map(({ round, matches }) => {
    const matchParts = [...matches]
      .sort((a, b) => a.courtNumber - b.courtNumber || a.id.localeCompare(b.id))
      .map((match) => `${match.id}:${match.status}:${match.team1Score ?? "-"}:${match.team2Score ?? "-"}`)
      .join(",");
    return `${round.id}:${round.status}[${matchParts}]`;
  });
  return `${session.status}|${session.currentRoundNumber}|${session.version}|${rounds.join(";")}`;
}
```

`useLiveSessionSync` (`src/lib/sessions/use-live-session-sync.ts:29-150`) wraps this endpoint and returns the session, roster, attendance and rounds to show. It starts with what the server rendered, then swaps in newer data as it arrives:

1. **In-Flight Re-Entrancy Guard (`inFlight`)**: Slow cellular RTTs never stack overlapping `fetch` requests; the next timer is scheduled strictly inside `.finally(scheduleNext)`.
2. **Changes Apply in Place (<span class="arch-tag arch-tag--issue">#233</span>)**: Each poll sends a short digest of the stamp on screen (`liveStampDigest`). If the session changed, the server answers with a `snapshot`, and the hook shows it without re-rendering the page. `router.refresh()` runs only when the session has just ended, to load the completed view's extra data, or as a fallback if a change arrives without a snapshot.
3. **Pocket-Wake Catch-Up (`visibilitychange`, `focus`, `online`)**: Pulling a phone out of a pocket cancels the pending 20-second background timer and fires `checkNow()` immediately.

```ts title="src/lib/sessions/use-live-session-sync.ts:82-113"
    const check = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await fetch(`${pollUrl}?stamp=${encodeURIComponent(liveStampDigest(stampRef.current))}`, { cache: "no-store" });
        if (!response.ok) {
          failures += 1;
          return;
        }
        const result = (await response.json()) as { ok: boolean; data?: LiveStampPollResult };
        failures = 0;
        if (cancelled || !result.ok || !result.data) return;
        const serverStamp = result.data.stamp;
        const step = liveSessionPollStep({ stamp: stampRef.current, status: statusRef.current }, result.data);
        if (step.kind === "apply") {
          stampRef.current = serverStamp;
          setSnapshot(step.snapshot);
          // The completed view also shows data the snapshot doesn't carry; load it once.
          if (step.refresh) router.refresh();
        } else if (step.kind === "refresh" && refreshRequestedForRef.current !== serverStamp) {
          // Ask for a refresh once per new server state, not on every tick while it loads.
          refreshRequestedForRef.current = serverStamp;
          router.refresh();
        }
      } catch {
        // Offline or a bad response: wait longer before the next try. Focus and coming back
        // online still check at once.
        failures += 1;
      } finally {
        inFlight = false;
      }
    };
```

### Open Play Sync: Opaque SHA-256 Fingerprints & Lean Reads (<span class="arch-tag arch-tag--issue">#231</span> <span class="arch-tag arch-tag--issue">#234</span>)

Open Play differs from round-based sessions because any checked-in player may be mid-way through selecting four players and typing scores in `<SubmitGameCard />` while teammates record games on other courts.

- **Opaque SHA-256 Stamp (`src/lib/sessions/open-play-sync-stamp.ts:15-42`)**: Because Open Play state includes dynamic guest/player names, ratings, and attendance joins, `buildOpenPlaySyncStamp` hashes the canonical state string with `createHash("sha256").update(state).digest("hex")` so roster PII never travels in `?stamp=` URL query strings or CDN access logs.
- **Two-Stage Lean Database Check (<span class="arch-tag arch-tag--issue">#234</span>)**: `GET .../open-play-sync` (`src/app/api/groups/[groupId]/sessions/[sessionId]/open-play-sync/route.ts:34-82`) runs `listOpenPlaySyncGames` first and only executes the heavier `listSessionGames` query when `clientStamp` differs.
- **Zero-Write Read Projection (<span class="arch-tag arch-tag--issue">#231</span>)**: Polling applies `viewOpenPlaySession(session, syncGames, now)` (`src/lib/sessions/open-play-auto-close.ts:37-41`), projecting sessions idle past `OPEN_PLAY_INACTIVITY_TIMEOUT_MS` (`4 hours`) as `"completed"` without performing a `GET`-time database write.
- **Surgical Client Merging (`src/lib/open-play/open-play-sync.ts:28-67`)**: When `unchanged: false` arrives, `useOpenPlaySync` (`src/components/sessions/open-play/use-open-play-sync.ts:57-90`) revives ISO date strings (`reviveSyncData`) and merges `server.players`, `server.attendance`, and `server.games` while preserving any local optimistic games whose IDs carry the `"opt_"` prefix (`mergeSyncedGames`)—leaving in-progress form selections untouched and calling `router.refresh()` only when the session transitions from `"active"` to `"completed"`.

---

## 4. Resilient Courtside Client State (<span class="arch-tag arch-tag--issue">#233</span>)

Complex client state transitions are extracted out of React components into pure, unit-tested state machines under `src/lib/rounds/`, `src/lib/open-play/`, and `src/lib/sessions/`.

### `liveSessionReducer` & In-Flight Write Reconciliation

`liveSessionReducer` (`src/lib/rounds/live-session-reducer.ts:38-269`) models the entire round-session screen as a single immutable state object `{ session, rounds, attendance, proposal, drafts }` driven by a 24-variant discriminated union `LiveSessionEvent`:

- **Optimistic Round Advancement (`advancedOptimistically` -> `advancedOnServer` / `restored`)**: When an organizer finishes a round and starts the next, `optimisticNextRound` (`src/lib/rounds/round-updates.ts:144-184`) immediately renders temporary IDs (`temp_round_${sessionId}_${roundNumber}_${seed}` and `temp_match_${sessionId}_${roundNumber}_${courtIndex}`) so players can walk to their assigned courts without waiting on serverless cold starts. When the Server Action resolves, `replaceAdvancedRounds` atomically swaps `temp_*` records for authoritative Postgres rows; on failure, `restored` rolls back the pre-mutation snapshot and typed `drafts`.
- **Flicker-Free Server Reconciliation (`serverRoundsArrived`)**: If new rounds arrive from a poll or a page refresh while a score save is still in flight on the current device—or after another organizer saved a score on Court 2—`reconcileServerRounds` and `draftsAfterServerUpdate` (`src/lib/rounds/round-updates.ts:294-335`) merge both timelines cleanly:

```ts title="src/lib/rounds/round-updates.ts:294-335"
/**
 * Drafts after new server rounds arrive: a match someone else saved loses its draft here. Returns
 * the same object when nothing changes.
 */
export function draftsAfterServerUpdate<D extends ScoreDraftMap>(drafts: D, previous: Rounds, next: Rounds): D | Record<string, { team1: string; team2: string }> {
  const updatedMatchIds = matchesUpdatedOnServer(previous, next);
  if (updatedMatchIds.length > 0 && Object.keys(drafts).some((id) => updatedMatchIds.includes(id))) {
    return withoutDrafts(drafts, updatedMatchIds);
  }
  return drafts;
}

/**
 * The server's rounds, keeping this screen's copy of any match the server still has pending but
 * that was finished or cancelled here, or is being saved, so an in-flight write doesn't flicker back.
 */
export function reconcileServerRounds(
  serverRounds: Rounds,
  localRounds: Rounds,
  savingMatchIds: ReadonlySet<string>,
): StartedRoundRecord[] {
  return serverRounds.map((sr) => {
    const localSr = localRounds.find((l) => l.round.id === sr.round.id);
    return {
      ...sr,
      matches: sr.matches.map((serverMatch) => {
        if (serverMatch.status !== "pending") return serverMatch;
        const localMatch =
          localSr?.matches.find((lm) => lm.id === serverMatch.id) ??
          localRounds.flatMap((r) => r.matches).find((lm) => lm.id === serverMatch.id);
        if (localMatch && (localMatch.status !== "pending" || savingMatchIds.has(serverMatch.id))) {
          return localMatch;
        }
        return serverMatch;
      }),
    };
  });
}
```

### Browser Storage Drafts & Kept Lineups

| Module | Storage Key & Scope | Validation & Invalidation Invariant | Failure Mode Prevented |
| :--- | :--- | :--- | :--- |
| `src/lib/rounds/score-drafts.ts` | `sessionStorage`<br>`score-drafts:${roundId}` | Zod `Record<matchId, { team1, team2 }>` (`max(3)` chars); `readScoreDrafts` filters strictly to `pendingMatchIds`. | iOS Safari evicting a locked phone's tab after typing 3 of 4 court scores—typed digits survive reload, while already-completed matches never resurrect stale drafts. |
| `src/lib/rounds/lineup-draft.ts` | `localStorage`<br>`lineup-draft:${sessionId}` | Zod schema + exact `context` match + sorted player multiset equality + sorted `courtNumber` set equality against `proposal`. | Organizer manually swapping players across courts before starting a round; automatically invalidated the instant attendance or court count changes. |
| `src/lib/rounds/lineup-seed.ts` & `kept-lineup.ts` | `localStorage`<br>`lineup-choice:${sessionId}` | Subscribed via `useSyncExternalStore`; `parseLineupChoice` requires exact `(roundNumber, sessionVersion)` match. `keptLineupFromRound` strips pickup games (`courtNumber > courtCount`) and reconciles newly arrived/departed sitters. | Preserves an organizer's Reshuffle seed, temperature, or "Edit Lineup" rollback across reloads without applying an outdated lineup after another organizer bumps `session.version`. |

### Duplicate Game Detection & Stale Session Recovery

- **Order- and Side-Invariant Duplicate Detection (`src/lib/sessions/duplicate-games.ts:25-106`)**: In Open Play, two players on opposing teams often walk off the court and log the same game simultaneously from different perspectives (e.g., Alice logs `Alice & Bob 11 – 9 Carol & Dan`, while Carol logs `Carol & Dan 9 – 11 Alice & Bob`). `areGamesDuplicate(a, b)` sorts player IDs within each team and checks both **direct** equality (`aT1 == bT1 && aT2 == bT2 && scores match`) and **inverted** equality (`aT1 == bT2 && aT2 == bT1 && team1Score == team2Score`), powering pre-submit warning modals (`<DuplicateWarningModal />`) and post-hoc duplicate badges (`detectDuplicateMatchPairs`).
- **PWA Stale-State Auto-Refresh (`src/lib/sessions/stale-session.ts:1-11`)**: Installed home-screen PWAs (`display-mode: standalone`) have no browser reload button. When optimistic concurrency checks reject an action with `"the session changed"`, `"the round changed"`, `"a match changed"`, `"lineup is out of date"`, or `"request is no longer pending"`, `isStaleSessionError(message)` triggers an automatic `router.refresh()` so the device self-heals.

### SSR-Safe Hydration (`src/lib/utils/hydration.ts`)

Server Components render in UTC on Netlify serverless nodes, whereas courtside browsers format timestamps in the player's local timezone and attach React form submission handlers after hydration. Using `useState(false)` + `useEffect(() => setMounted(true), [])` triggers cascading double-renders and React 19 lint warnings; instead, `useHydrated()` uses React's `useSyncExternalStore`:

```ts title="src/lib/utils/hydration.ts:1-17"
import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/**
 * Returns true if the component has mounted on the client, or if running in a test environment.
 * During production SSR (e.g. Netlify edge / serverless), returns false to prevent timezone
 * and locale hydration flashes.
 */
export function useHydrated(): boolean {
  const isTest = typeof process !== "undefined" && process.env.NODE_ENV === "test";
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => isTest
  );
}
```

Client forms expose `data-hydrated={isHydrated ? "true" : "false"}` so Playwright E2E helpers and early taps never trigger native HTML form refreshes before React attaches event listeners, while `<ClientDate />` and `<ClientTime />` (`src/components/ui/client-date-time.tsx`) avoid React `#418` timezone hydration mismatches.

---

## 5. Design System, UI Primitives & Automated UI Audit

The visual system (`DESIGN.md` and `src/app/globals.css`) implements **light-mode courtside neobrutalism**: `color-scheme: light`, warm cream cards (`#FFFDF7`) over a subtle `20×20px` dot-grid canvas (`#f7f4ee`), pure `#000000` `2px`/`3px` borders, pure `#FFFFFF` inset interactive controls, and high-visibility `#ccff00` pickleball-lime primary CTAs—engineered for maximum legibility under direct midday sun with zero decorative blur or low-contrast gray text.

### Semantic Tokens & Contrast Rules (`src/app/globals.css:5-39`)

| CSS / Tailwind `@theme` Token | Hex Value | Tailwind Utilities | Architectural Rule |
| :--- | :---: | :--- | :--- |
| `--color-canvas` | `#f7f4ee` | `bg-canvas` | Page background with `radial-gradient(rgba(0,0,0,0.05) 1px, transparent 1px)` grid. |
| `--color-surface` | `#FFFDF7` | `bg-surface` | Top-level cards, modals, bottom sheets, headers (`border-2 border-black`, **no outer shadow**). |
| `--color-ink` | `#000000` | `text-ink`, `border-ink`, `bg-ink` | Primary text, crisp borders, and offset button shadows (never mix `#111` or `#111111`). |
| `--color-accent` / `--color-accent-hover` | `#ccff00` / `#b8eb00` | `bg-accent`, `hover:bg-accent-hover` | Reserved for **at most one primary CTA per view** plus active `SegmentedTabs`. |
| `--color-warning` | `#fde047` | `bg-warning` | Caution banners and attention states. |
| `--color-danger` / `--color-danger-hover` | `#ff6b6b` / `#ff5252` | `bg-danger`, `hover:bg-danger-hover` | Destructive actions and error states. |
| `--color-emerald` / `--color-sky` | `#10b981` / `#7dd3fc` | `bg-emerald`, `bg-sky` | Confirmed status and informational accents. |

!!! warning "Three Non-Negotiable Visual Invariants"
    1. **Interactive-Only Dropshadows**: Static containers (`<div>`, `<section>`, `<article>`, `<header>`, `<Modal>`, `<BottomSheet>`, `<Badge>`) **must never** carry offset box-shadows. Hard offset shadows (`shadow-[2px_2px_0px_0px_#000]` or `shadow-[4px_4px_0px_0px_#000]` with `active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000]`) are reserved exclusively for clickable controls so touch affordances read unambiguously outdoors.
    2. **`>= 4.5:1` Contrast Floor**: Secondary text and placeholders must use `text-neutral-600` (`#525252`, preferred) or `text-neutral-500` (`#737373`, `4.7:1` minimum on white). `text-neutral-400` (`~2.5:1`) is banned on light surfaces.
    3. **Mobile-Native Ergonomics**: All `<input>`, `<select>`, and `<textarea>` controls enforce `font-size: max(16px, 1rem)` (`src/app/globals.css:89-95`) to prevent iOS Safari auto-zoom, interactive controls maintain `44×44px` minimum touch targets, and decorative animations are gated inside `@media (prefers-reduced-motion: no-preference)`.

### Core UI Primitives (`src/components/ui/`)

Twenty primitives are barrel-exported from `src/components/ui/index.ts` (`@/components/ui`), while heavy or specialized modules (`BottomSheet`, `IntentPrefetchLink`, `useDialogFocusTrap`, `ActivityCalendar`, `Skeleton*`, and `icons.tsx`) are imported directly from their subpaths to keep client bundle trees tight.

- **`Button` & `buttonVariants` (`src/components/ui/button.tsx:1-77`)**: Provides `primary`, `secondary`, `dark`, `danger`, `outline`, `ghost`, and `icon` variants across `sm` (`min-h-[36px]`), `md` (`min-h-[44px]`), `lg` (`min-h-[52px]`), and `icon` (`w-11 h-11`) sizes. Uses explicit property transitions (`transition-[transform,background-color,box-shadow,border-color,color]`, never `transition-all`) and strips shadows/transforms when `disabled`.
- **`Modal` (`src/components/ui/modal.tsx:1-154`) & `BottomSheet` (`src/components/ui/bottom-sheet.tsx:1-162`)**:
  - `Modal` portals via `useSyncExternalStore` into `document.body` with `border-[3px] border-black bg-surface` (no outer shadow), `Escape` dismissal, and `useDialogFocusTrap`.
  - `BottomSheet` wraps `react-modal-sheet` (`unstyled`) and subscribes to `window.matchMedia("(min-width: 768px)")` via `useSyncExternalStore`—rendering a draggable bottom sheet on phones (`disableDrag={false}`) and automatically morphing into a centered modal (`desktopVariant="center"`) or right-hand drawer (`desktopVariant="right"`) on tablets/desktops. It tracks `isOpenRef` across close animations so rapidly reopening a sheet never unmounts it when a stale `onCloseEnd` callback fires.
- **`useDialogFocusTrap` (`src/components/ui/use-dialog-focus-trap.ts:1-93`)**: Captures `document.activeElement` on open, schedules initial focus inside `requestAnimationFrame` (honoring `[autofocus]`, else first focusable element, else container `tabIndex={-1}`), wraps `Tab` / `Shift+Tab` cyclically across live focusable descendants, and restores focus to the originating trigger element on unmount if still connected.
- **`IntentPrefetchLink` (`src/components/ui/intent-prefetch-link.tsx:1-43`)**: Keeps Next.js's lightweight default route prefetching at rest, then promotes `prefetch={true}` on `onMouseEnter`, `onTouchStart`, or `onFocus` so dynamic routes with `loading.tsx` boundaries fetch their full RSC payload during the `~80–150 ms` between finger-down/hover and click navigation without saturating cellular bandwidth on pages with dozens of links.

```tsx title="src/components/ui/intent-prefetch-link.tsx:14-42"
export function IntentPrefetchLink({
  onMouseEnter,
  onTouchStart,
  onFocus,
  prefetch,
  ...props
}: IntentPrefetchLinkProps) {
  const [intentActive, setIntentActive] = useState(false);

  return (
    <Link
      {...props}
      prefetch={prefetch !== undefined ? prefetch : intentActive ? true : undefined}
      onMouseEnter={(e) => {
        setIntentActive(true);
        onMouseEnter?.(e);
      }}
      onTouchStart={(e) => {
        setIntentActive(true);
        onTouchStart?.(e);
      }}
      onFocus={(e) => {
        setIntentActive(true);
        onFocus?.(e);
      }}
    />
  );
}
```

- **`SegmentedTabs` (`src/components/ui/segmented-tabs.tsx:1-110`)**: Accessible `role="tablist"` / `role="tab"` switcher in `md`, `sm`, and `xs` sizes. Compact `sm` (`min-h-7`) and `xs` (`min-h-6`) tabs expand their vertical hit zones invisibly via `before:absolute before:-inset-y-1.5` / `before:-inset-y-2` so compact toolbars remain easy to tap courtside.
- **`BackButton` (`src/components/ui/back-button.tsx:1-88`)**: Standardized route-back pill (`min-h-11`, `shadow-[2px_2px_0px_0px_#000]`). When `href` is omitted, `handleBack` inspects `document.referrer` and `window.history.length > 1`, calling `router.back()` only for same-origin navigation and falling back to `router.push(fallbackHref)` when a player deep-linked from an SMS, QR code, or external notification.
- **`CloseButton` (`src/components/ui/close-button.tsx:1-43`)**: Renders a compact `36×36px` (`h-9 w-9`) visual circle while expanding its touch target to `44×44px` via `before:absolute before:-inset-1` (achieving `DESIGN.md`'s `44×44px` hit-target mandate without crowding modal headers).

### Automated Static UI Enforcement (`scripts/ui-audit.mjs`)

`npm run audit:ui` (diff-scoped to staged, unstaged, and untracked files under `src/components/` and `src/app/`) and `npm run audit:ui:all` (full-tree scan) enforce design-system invariants statically in under a second (`scripts/ui-audit.mjs:1-568`):

| Rule ID | What `scripts/ui-audit.mjs` Inspects | Exception / Escape Hatch |
| :--- | :--- | :--- |
| `hardcoded-hex` | Regex scan for `#rgb`, `#rrggbb`, `#rrggbbaa` literals outside comments and URL/SVG `href`/`url(#...)` attributes, suggesting exact semantic replacements from `HEX_SUGGESTIONS`. | Permits `#000` / `#000000` inside neobrutalist `shadow-[..._#000]` utilities; excludes `src/app/globals.css` and bespoke print/poster palette files in `EXCLUDED_PATH_PATTERNS` (`recap-posters.css`, `recap-pages.tsx`, `recap-rally.tsx`, `recap-design-preview/`). |
| `low-contrast-neutral` | Flags `\btext-(neutral|gray|zinc|stone|slate)-(300|400)\b` violating the `>= 4.5:1` contrast floor. | Automatically skipped when the same `className` line sets a dark background (`bg-black`, `bg-ink`, `bg-neutral-900`, `bg-neutral-950`). |
| `static-container-shadow` | Parses opening `<(div|section|article|header|aside|main)>` JSX tags in `.tsx`/`.jsx` files and flags `shadow-[...]` or `shadow-btn-*` offset dropshadows. | Permitted only when the tag declares an interactive handler (`onClick`, `onPointerDown`, `onKeyDown`, `tabIndex`, `cursor-pointer`) or widget role (`role="button" | "link" | "tab" | "menuitem" | "option"`). |
| `duplicate-block` | Normalizes whitespace, strips imports/comments/type exports, and indexes SHA-1 hashes of every 10-line sliding window (`DUP_WINDOW_LINES = 10`, `DUP_MIN_CHARS = 240`) across all UI files to catch copy-pasted JSX blocks. | Extract shared markup into a component or `src/components/ui/` primitive; for rare legitimate cases (such as HTML `<meta name="theme-color">` hex literals), annotate with `// ui-audit-ignore-next-line: <reason>`. |
| `long-ui-copy` | Flags `<p>` text over `12` words or `80` characters. | Paragraphs with ternaries or template strings are skipped; same ignore comment. |
