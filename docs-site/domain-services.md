# Domain Services & Aggregates

Business rules in Pickleball Matchmaker are strictly separated from Next.js Server Actions and raw SQL queries. Server Actions parse Zod schemas, assemble a `GroupAccess` policy object, invoke a domain service method, and call `revalidatePath`. A service refuses by throwing `DomainError` (`notFound`, `notAllowed`, `invalid`, `conflict` in `src/lib/domain/errors.ts`, <span class="arch-tag arch-tag--issue">#289</span>): the transaction rolls back and `runAction` shows the message. Every multi-step invariant executes inside a single repository transaction so checks cannot go stale before their corresponding writes (`#225`).

---

## Service Architecture & Separation of Concerns

--8<-- "log-a-game.html"

| Service / Aggregate | Location | Concurrency Control | Scope |
| :--- | :--- | :--- | :--- |
| `SessionService` | `src/lib/domain/session-service.ts` | `lockGroupSessionStart`, `lockPartnerRequests`, `lockSynergyState`, versioned updates | Structured (`regular`) sessions, attendance, court configs, round proposals/starts, single & batch score recording, undo, reshuffle, session end. |
| `OpenPlaySession` + `openPlayStore` + `OpenPlayService` | `src/lib/domain/open-play.ts`, `open-play-store.ts`, `open-play-service.ts` | `lockGroupSessionStart`, `lockSynergyState` (double-checked auto-close), versioned updates | Open play sessions, check-in/out, direct-session games (no rounds), backdated timestamp anchoring, inactivity auto-close, date moves. |
| `GuestIdentityService` | `src/lib/domain/guest-identity-service.ts` | `lockSynergyState`, `lockPlayerAccount`, sorted `lockGuestAccount` | Linking guests to accounts, claiming cross-group guest profiles, linking guest profiles, merging guest duplicates. |
| `PartnerRequestService` | `src/lib/domain/partner-request-service.ts` | `lockPartnerRequests`, versioned updates on requests & session | Submitting, cancelling, approving, and auto-declining conflicting Stay Together partner requests. |
| `SessionAdminService` | `src/lib/domain/session-admin-service.ts` | `lockSynergyState`, `lockGroupSessionStart` | Adding a guest mid-session, a player's own attendance, renaming, deleting and duplicating sessions, pickup games. |
| `RosterService` | `src/lib/domain/roster-service.ts` | Through `GuestIdentityService` | Adding, editing, importing and finding players, plus the access checks in front of guest linking, claiming and merging. |
| `TournamentService` | `src/lib/domain/tournament-service.ts` | One transaction per create | Creating brackets and team tournaments, scores, slot swaps and lines. |
| `TrainingService` | `src/lib/domain/training-service.ts` | One transaction per logged attempt | Drill results, partner requests, group and personal weekly plans. |
| `PlayerAccountService` | `src/lib/domain/player-account-service.ts` | One transaction per token or email change | Sign-up, sign-in checks, passwords, email verification, privacy, joining and leaving groups. |

Each service declares the repository steps it needs as a narrow type, for example `OpenPlayServiceRepository` (<span class="arch-tag arch-tag--issue">#290</span>), instead of taking the whole `DomainRepository`. The MCP connector calls these same services, so an AI app gets the same rules as the app.

---

## `SessionService`: Structured Sessions & Atomic Round Progression

`SessionService` (`src/lib/domain/session-service.ts`) orchestrates structured (`type = "regular"`) sessions. Every write method runs inside `this.repository.transaction(...)` and coordinates optimistic versions with deterministic rating/chemistry replays:

- **`startSession`** (`session-service.ts:59-112`): Validates court counts/sizes (`2`, `3`, or `4` players per court) and verifies all selected `playerIds` belong to the session's group (`#218`) and satisfy `validateStayTogetherPairs`. Inside the transaction, it acquires `lockGroupSessionStart(groupId)` and closes any stale active Open Play session via `autoCloseOpenPlaySessionIfInactive` before inserting the new session and initial `session_attendance` rows.
- **`changeAttendance`** (`session-service.ts:114-158`): Acquires `lockPartnerRequests(sessionId)`, computes `joinedRound` / `leftRound` against `session.currentRoundNumber + 1`, and synchronizes `round_sits` on the currently active round if a player joins mid-round (adding a sit) or leaves before ever playing (removing a sit).
- **`proposeRound` / `proposeRoundForSession` / `proposeRoundFromSnapshot`** (`session-service.ts:251-290`): Builds `matchmakingPlayers` and `sessionPairHistory` and invokes the pure `generateRound` solver (covered in [Matchmaking, Ratings & Synergy](matchmaking-and-ratings.md)).
- **`startRound`** (`session-service.ts:315-381`): Re-validates the supplied lineup inside the transaction (`validateSuppliedLineup`)—naming specifically who arrived or departed if another device modified attendance—checks `expectedVersion`, inserts the round, matches, match players, and sit-outs in one CTE (`insertStartedRound`), and increments `sessions.current_round_number` with optimistic locking.
- **`recordResult` & `recordMultipleResults`** (`session-service.ts:385-477`): Validates non-negative non-tied whole scores, acquires `lockSynergyState()`, checks `matchVersion` (using atomic batch `updateMatches` for multi-court saves), and triggers a replay. Callers pass the group they were authorized for as `scope`; a match from any other group is refused as "Match not found." (<span class="arch-tag arch-tag--issue">#305</span>). The replay is:
  - `replayRatingsAndSynergies(groupId, tx)` when editing a **completed** round or session (because completed rounds feed `player_synergy`).
  - `replayRatings(groupId, tx)` when recording scores in an **in-progress** round (deferring full synergy rebuild until round completion).
- **`saveAndStartNextRound`** (`session-service.ts:604-778`): Executes a 5-step atomic pipeline in one transaction behind `lockSynergyState()`: (1) batch-save scores, (2) auto-cancel unresolved 2-player singles courts or throw `UNRESOLVED_MATCHES` for unresolved doubles/3-player courts and mark the current round `completed`, (3) `replayRatingsAndSynergies`, (4) generate or validate the next round proposal, and (5) insert the next round and bump `session.currentRoundNumber`.
- **`undoLatestRound` & `reshuffleRound`** (`session-service.ts:780-914`): Delete the latest round, clamp any `session_attendance` `joinedRound`/`leftRound` values back down to `nextRoundNumber`, decrement `currentRoundNumber`, and run `replayRatingsAndSynergies`. `reshuffleRound` retries up to 3 deterministic seed offsets to guarantee an alternative lineup (`candidateKey(proposal) !== latestKey`) or throws `DomainError("NO_ALTERNATIVE", ...)` before deleting anything.
- **`endSession`** (`session-service.ts:916-960`): Idempotently completes an active session, auto-cancelling any `pending` matches in an open round and marking that round `completed`, then running `replayRatingsAndSynergies` (if any matches were cancelled) or `replaySynergies`.

---

## Open Play: Pure Aggregate + Store + Transactional Service <span class="arch-tag arch-tag--issue">#225</span> <span class="arch-tag arch-tag--issue">#230</span> <span class="arch-tag arch-tag--issue">#231</span>

Open Play separates **pure domain rules** (`OpenPlaySession`), **persistence translation** (`openPlayStore`), and **transactional/policy orchestration** (`OpenPlayService`). Since `migrations/202612230003_remove_open_play_rounds.sql`, Open Play sessions have **no `rounds` rows**; all games are stored directly on `matches` with `round_id = NULL` and `session_id = session.id`.

### Pure Aggregate (`src/lib/domain/open-play.ts`)

`OpenPlaySession` holds `{ session, attendance, games, recordedAt }` and performs zero I/O. Two timing constants govern backdated entry and inactivity auto-close:

- **`OPEN_PLAY_BACKDATE_THRESHOLD_MS` (`18 * 60 * 60 * 1000` = 18 hours)**: If `now - session.startedAt > 18h` (or the session is already `completed`), games recorded in it are anchored `1 minute` (`ANCHORED_GAME_SPACING_MS = 60_000`) after the latest earlier game (or `startedAt`) instead of using wall-clock `now`, preserving chronological Elo replay order. Ending a backdated session sets `endedAt` to `max(startedAt + 60s, latestGameCompletedAt)` rather than today's clock.
- **`OPEN_PLAY_INACTIVITY_TIMEOUT_MS` (`4 * 60 * 60 * 1000` = 4 hours)**: Last activity is `max(session.startedAt, session.recordedAt, latestNonCancelledGameCompletedAt)`. Using `recordedAt` (updated on creation or when an active session is moved to a new date) ensures a freshly created backdated session does not auto-close immediately.

```ts title="src/lib/domain/open-play.ts:223-249"
  recordGame(
    input: GameLineup & { readonly id: string; readonly courtNumber?: number },
    activeRosterIds: ReadonlySet<string>,
    now: Date,
  ): OpenPlayDecision<NewOpenPlayGame> {
    const present = this.presentPlayerIds(activeRosterIds);
    if ([...input.team1PlayerIds, ...input.team2PlayerIds].some((id) => !present.has(id))) {
      return refuse(NOT_CHECKED_IN_ERROR);
    }
    const maxCourt = this.games.reduce((max, g) => Math.max(max, g.match.courtNumber), 0);
    const completedAt = this.timesGamesFromStart(now)
      ? new Date(
          this.games.reduce((max, g) => Math.max(max, g.match.completedAt?.getTime() ?? 0), this.session.startedAt.getTime())
            + ANCHORED_GAME_SPACING_MS,
        )
      : now;
    return allow({
      id: input.id,
      courtNumber: input.courtNumber ?? maxCourt + 1,
      team1Score: input.team1Score,
      team2Score: input.team2Score,
      completedAt,
      rated: isRatedLineup(input),
      team1PlayerIds: input.team1PlayerIds,
      team2PlayerIds: input.team2PlayerIds,
    });
  }
```

- **Rated rule**: `isRatedLineup` marks only `2v2` doubles games as `rated: true` (`singles` and `2v1` games are stored with `rated: false`).
- **Revision check-in rule (`reviseGame`)**: Players already in the game may remain even if they later checked out; any *newly added* player must currently be checked in and active.
- **Date shifting (`movedTo`)**: Shifts `startedAt`, `endedAt`, and every game's `completedAt` by the identical `deltaMs` offset so relative game ordering stays intact, and updates `recordedAt = now` if the session is still active.

### Aggregate Store (`src/lib/domain/open-play-store.ts`)

`openPlayStore(repository)` translates between `OpenPlaySession` and `PlayRepository`:
- `load(sessionId)` loads `getSession`, `listAttendance`, and `listSessionGames` in parallel (returning `null` if `session.type !== "open_play"`).
- `insertGame`, `updateGame`, `deleteGame`, `saveEnded`, and `saveMoved` write through versioned repository methods (`updateSession`, `updateMatch`, `updateMatches`).

### Double-Checked Auto-Close & Read/Write Split (`OpenPlayService` & `open-play-auto-close.ts`)

Polling never mutates Postgres (`#231`). Instead:
- **Read path (`src/lib/sessions/open-play-auto-close.ts:37-41`)**: `viewOpenPlaySession` delegates to `openPlayShouldAutoClose` and `openPlayAutoCloseEndedAt` from `open-play.ts` and returns a synthetic `{ ...session, status: "completed", endedAt, version: session.version + 1 }` view for pages and `GET .../open-play-sync` without writing a single row.
- **Write path (`OpenPlayService.load`)**: Uses double-checked locking behind `lockSynergyState()` inside the caller's transaction so concurrent writes never race to close the same session twice:

```ts title="src/lib/domain/open-play-service.ts:58-70"
  /** The session as a write sees it: one past the inactivity window is closed first (#231). */
  private async load(repository: OpenPlayServiceRepository, store: OpenPlayStore, sessionId: string): Promise<OpenPlaySession | null> {
    const now = this.dependencies.now();
    const openPlay = await store.load(sessionId);
    if (!openPlay || !openPlay.shouldAutoClose(now)) return openPlay;
    // Close it behind the rating lock, checking again once the lock is held.
    await repository.lockSynergyState();
    const fresh = await store.load(sessionId);
    if (!fresh || !fresh.shouldAutoClose(now)) return fresh;
    await store.saveEnded(fresh, fresh.autoCloseEndedAt(now));
    await replayRatingsAndSynergies(fresh.session.groupId, repository);
    return store.load(sessionId);
  }
```

!!! note "Coexistence of `open-play-auto-close.ts` and `OpenPlaySession`"
    `src/lib/sessions/open-play-auto-close.ts` still coexists with `OpenPlaySession.shouldAutoClose` (`src/lib/domain/open-play.ts`) by design: it reuses `openPlayShouldAutoClose` / `openPlayAutoCloseEndedAt` as the single rule source, exposes the read-only `viewOpenPlaySession` helper for pages/polling, and exposes `autoCloseOpenPlaySessionIfInactive`, which `SessionService.startSession` (`session-service.ts:108`) and `OpenPlayService.start` (`open-play-service.ts:154`) call under `lockGroupSessionStart` to finalize a stale Open Play session before starting a new session.

### Thin Server Action Delegation Example

Comparing `src/app/actions/open-play.ts` to `OpenPlayService` illustrates the intended boundary across the codebase: the action contains **zero** SQL, transaction, or business-rule logic—only Zod validation, `getGroupAccess`, delegation, and `revalidatePath`:

```ts title="src/app/actions/open-play.ts:177-189"
export async function submitOpenPlayGameAction(
  input: unknown,
): Promise<ActionResult<SessionGameRecord>> {
  return runAction(input, {
    schema: submitOpenPlayGameSchema,
    invalid: { firstIssue: "Invalid game submission." },
    fallback: "Failed to submit game score",
  }, async (data) => {
    const { session, match } = await openPlayService().submitGame(await getGroupAccess(data.groupId), data);
    revalidateGamePages(data.groupId, session);
    return { ok: true, data: match };
  });
}
```

---

## `GuestIdentityService`: Linking, Claiming & Merging <span class="arch-tag arch-tag--issue">#224</span>

`GuestIdentityService` (`src/lib/domain/guest-identity-service.ts`) centralizes all four guest identity transitions using plain, low-level `GroupRepository` steps (`getRosterEntry`, `findRosterEntry`, `listGuestProfileEntries`, `lockGuestAccount`, `sharedAGame`, `foldPlayerInto`, `updateRosterEntry`, `deleteGuestAccount`, `setGuestProfileStartingRating`):

1. **`linkGuestPlayer(groupId, playerId, accountId)`**: Locks `lockSynergyState()` and `lockPlayerAccount(accountId)`. Rejects if the guest row and any roster row of `accountId` ever appeared in the same match (`sharedAGame`). If the account already has a roster row in `groupId`, folds the guest's history into it via `foldPlayerInto`; otherwise converts the guest row in place (`updateRosterEntry(..., { onlyIfGuest: true })`), switching its `competitor_id` to the account's competitor (`#229`). Cleans up the old `guest_accounts` row if unused and runs `replayRatingsAndSynergies`.
2. **`claimGuestAccount(guestAccountId, accountId)`**: Locks `lockSynergyState()`, `lockPlayerAccount`, and `lockGuestAccount`. Verifies the shared-game invariant across *every* group where the guest profile has a roster entry, folds or converts each group's row, deletes the guest profile, and replays ratings and synergies.
3. **`linkGuestToGuestAccount(groupId, playerId, targetGuestAccountId, options)`**: Locks both guest profile IDs in **sorted order** to prevent deadlocks under concurrent cross-linking (`guest-identity-service.ts:167-169`), verifies `sharedAGame`, folds or repoints all source profile entries, applies `startingRatingSource` (`"source"` vs. `"target"`), deletes the vacated profile, and runs `replayRatings`.
4. **`mergeGuestPlayers(groupId, targetPlayerId, sourcePlayerIds, mergedName)`**: Rejects any account-owned rows, folds each duplicate guest row into `targetPlayerId`, updates the target profile's name via `updatePlayer`, deletes unused source guest profiles, and runs `replayRatings`.

### History Folding (`foldPlayerInto`)

When two roster rows in the same group represent the same person, `PostgresGroupRepository.foldPlayerInto` (`src/lib/db/postgres-group-repository.ts:730-828`) merges their history safely:
- **`session_attendance`**: Merges overlapping rows using `min(joined_round)` and `null` if either was still present (otherwise `max(left_round)`).
- **`match_players` & `round_sits`**: Reassigns non-colliding rows to `targetPlayerId` and deletes duplicates.
- **Sit-out consistency cleanup**: Deletes any `round_sits` entry for a round where `targetPlayerId` now has a `match_players` row (`postgres-group-repository.ts:814-821`).
- **Row & competitor cleanup**: Deletes the source `players` row (`AND account_id IS NULL`) and calls `deleteUnusedCompetitors`.

### Contract-Test Alignment (`tests/fixtures/guest-rules-contract.ts`)

Because guest identity transitions involve subtle edge cases (attendance range merging, sit-out conflict removal, rating replay precedence, and multi-group claims), `tests/fixtures/guest-rules-contract.ts` seeds scenarios exclusively through the `DomainRepository` interface and asserts normalized snapshots against `GUEST_RULES_EXPECTED`. The exact same fixture executes in both `tests/domain/guest-rules-contract.test.ts` (in-memory) and `tests/integration/guest-rules-contract.test.ts` (live Postgres), guaranteeing that in-memory fakes never diverge from Postgres behavior.

---

## `PartnerRequestService`: Serialized Stay Together Approvals

`PartnerRequestService` (`src/lib/domain/partner-request-service.ts`) governs player-submitted **Stay Together** partner requests in active structured (`regular`) sessions. Every operation (`submit`, `cancel`, `decide`) opens a transaction and acquires `lockPartnerRequests(sessionId)` (`pg_advisory_xact_lock`):

```ts title="src/lib/domain/partner-request-service.ts:71-93"
  async decide(sessionId: string, requestId: string, decision: "approved" | "declined"): Promise<SessionRecord> {
    return this.repository.transaction(async repository => {
      await repository.lockPartnerRequests(sessionId);
      const session = await this.activeSession(repository, sessionId);
      const request = await this.pending(repository, sessionId, requestId);
      let updated = session;
      const resolvedAt = this.dependencies.now();
      if (decision === "approved") {
        await this.eligible(repository, session, request.requesterPlayerId, request.partnerPlayerId);
        updated = await repository.updateSession({ ...session, stayTogetherPairs: canonicalPairs([...(session.stayTogetherPairs ?? []), [request.requesterPlayerId, request.partnerPlayerId]]) }, session.version);
      }
      await repository.updatePartnerRequest({ ...request, status: decision, resolvedAt }, request.version);
      if (decision === "approved") {
        const paired = new Set([request.requesterPlayerId, request.partnerPlayerId]);
        for (const other of await repository.listPartnerRequests(sessionId)) {
          if (other.status === "pending" && (paired.has(other.requesterPlayerId) || paired.has(other.partnerPlayerId))) {
            await repository.updatePartnerRequest({ ...other, status: "declined", resolvedAt }, other.version);
          }
        }
      }
      return updated;
    });
  }
```

**Why this design matters & failure mode prevented:** Without `lockPartnerRequests(sessionId)` plus versioned updates on both `sessions` and `session_partner_requests`, two organizers could simultaneously approve conflicting requests (e.g., approving `(A, B)` and `(B, C)`), leaving player `B` in two Stay Together pairs and breaking the matchmaking solver's disjoint-pair invariant. Serializing under the session lock automatically declines every remaining pending request involving either newly paired player in the same atomic transaction.
