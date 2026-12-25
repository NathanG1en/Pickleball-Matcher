# Feature Subsystems

<div class="arch-links-row">
  <span class="arch-tag">src/lib/polls/</span>
  <span class="arch-tag">src/lib/tournament/</span>
  <span class="arch-tag">src/lib/domain/*training*</span>
  <span class="arch-tag">src/lib/recap/</span>
  <span class="arch-tag">src/lib/temporary/</span>
  <span class="arch-tag">src/lib/mcp/</span>
</div>

Beyond live round matchmaking and Open Play ([Domain Services & Aggregates](domain-services.md), [Matchmaking, Ratings & Synergy](matchmaking-and-ratings.md)), Pickleball Matchmaker has six self-contained feature subsystems: **Court Polls & VAPID Web Push**, **Tournaments (Brackets & Team Battles)**, **Training Hub & Hexagonal Practice Profile**, **Season Recap**, **Temporary Quick Play** (kept in the code but not reachable), and the **MCP Connector** (off by default).

---

## 1. Court Polls & Web Push Notifications (`src/lib/polls/`)

Organizing a pickleball session starts hours or days before players arrive courtside: choosing among public park courts, checking wind and rain forecasts at the proposed play hour, rallying headcount, and alerting players when a court is locked in.

### Two Poll Modes & Lifecycle Rules

`CourtPollRecord` (`src/lib/polls/types.ts:34-49`) supports two distinct scheduling workflows governed by `createCourtPollInputSchema` (`src/lib/polls/validation.ts:99-198`) and `createCourtPoll` (`src/lib/polls/service.ts:92-219`):

| Dimension | Court Voting Poll (`pollType: "vote"`) | Open Signup Poll (`pollType: "open_signup"`) |
| :--- | :--- | :--- |
| **Who Can Create** | Group host or appointed organizer (`can(access, "organize")`). | Any active group member or organizer (`can(access, "belong")`). |
| **Options & Timing** | `2 – 12` court options sharing a poll-level `playAt` and explicit `votingDeadline < playAt`. | `1 – 12` court+time slots (`options[i].playAt`); `poll.playAt = min(slotDates)` and `poll.votingDeadline = max(slotDates)`. |
| **Creator Auto-Action** | Creator added to `court_poll_audience`; votes manually after publish. | Creator added to audience **and** auto-enrolled across their posted slot(s) upon publish. |
| **Time Suggestions** | Audience members may propose up to `10` minute-normalized alternative times (`court_poll_time_suggestions`) and toggle votes while live. | Additional court+time slots (`addPollOption`) automatically widen `poll.playAt` / `poll.votingDeadline` bounds. |
| **Terminal Transition** | Host/organizer calls `confirmCourtPoll` (`status: "confirmed"`), locking `confirmedOptionId` (and optional new `playAt`). | Remains `"published"` until the final slot passes; throws `400` if `confirmCourtPoll` is called. |

#### Overview Banner Surfacing (`src/lib/polls/active.ts`)

Both the Home dashboard (`/`) and Group overview (`/g/[groupId]`) surface active polls via `selectActiveOrUpcomingPolls` (`src/lib/polls/active.ts:36-51`), ordering open-for-voting polls first (by soonest `votingDeadline`) followed by confirmed upcoming polls (by soonest `playAt`). Confirmed polls remain pinned for **`CONFIRMED_POST_START_WINDOW_MS = 2 hours`** (`7,200,000 ms`) after `playAt` so players driving to the courts can still tap the banner for directions.

### Geocoding, Haversine Distance & Open-Meteo Weather

1. **Venue Autocomplete (`GET /api/polls/places` + `listSavedGroupCourts`)**:
   - `PostgresCourtPollRepository.listSavedGroupCourts(groupId)` (`src/lib/polls/postgres-poll-repository.ts:391`) queries `SELECT DISTINCT ON (lower(trim(o.court_name)))` across historical group polls so recurring local parks appear instantaneously with zero external requests.
   - As the user types (`q.length >= 2`), `/api/polls/places` (`src/app/api/polls/places/route.ts:94-171`) queries Komoot's OpenStreetMap Photon API (`https://photon.komoot.io/api/`) with optional geolocation bias (`lat`, `lon`), a `4,000 ms` `AbortController` timeout, OSM `(osm_type, osm_id)` + `name|address` deduplication (top `6` suggestions), and a `5-minute`, `150`-entry server memory cache.
   - On the client, `haversineDistanceMiles` (`src/lib/polls/location.ts:24-35`, `EARTH_RADIUS_MILES = 3958.7613`) computes `$0` straight-line distances, and `buildExternalMapUrl` (`src/lib/polls/location.ts:59-97`) generates native Apple Maps (`maps.apple.com/?daddr=...`) links on iOS/macOS Safari (`isApplePlatform()`) and Google Maps turn-by-turn URLs elsewhere.

2. **Hourly Court Weather (`POST /api/polls/weather` + `src/lib/polls/weather.ts`)**:
   - Accepts batches of up to `12` `{ key, latitude, longitude, playAt }` court slots (`src/app/api/polls/weather/route.ts:9-59`).
   - `fetchHourlyWeatherForecast` (`src/lib/polls/weather.ts:132-184`) skips dates more than `6 hours` in the past (`MAX_PAST_WINDOW_MS`) or `16 days` ahead (`MAX_FORECAST_HORIZON_MS`), rounds `playAt` to the nearest UTC hour (`YYYY-MM-DDTHH:00`), checks a `15-minute`, `250`-entry cache keyed on `lat.toFixed(2),lon.toFixed(2),targetHourKey`, and queries Open-Meteo (`https://api.open-meteo.com/v1/forecast`, `4,500 ms` timeout) for Fahrenheit temperature, precipitation probability, 10m wind speed (mph), and WMO weather code.
   - Outdoor pickleball playability is flagged automatically when rain probability hits `35%+`, wind reaches `15+ mph` (where plastic 26-gram pickleballs drift noticeably), or active precipitation is forecast:

```ts title="src/lib/polls/weather.ts:30-61"
export function classifyWeatherCode(code: number): WeatherCondition {
  if (code === 0 || code === 1) return "clear";
  if (code === 2) return "partly_cloudy";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82)
  ) {
    return "rain";
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return "snow";
  }
  if (code >= 95 && code <= 99) {
    return "storm";
  }
  return "partly_cloudy";
}

export function isAdverseWeather(params: {
  precipProbability: number;
  windMph: number;
  condition: WeatherCondition;
}): boolean {
  return (
    params.precipProbability >= 35 ||
    params.windMph >= 15 ||
    params.condition === "rain" ||
    params.condition === "storm" ||
    params.condition === "snow"
  );
}
```

### VAPID Web Push Delivery Lifecycle

--8<-- "push-alerts.html"

Web Push delivery in `src/lib/polls/push.ts` and `src/lib/polls/service.ts` is engineered around four reliability invariants:

1. **Commit-Before-Push Outbox Pattern**: In `publishCourtPoll` (`src/lib/polls/service.ts:250-266`) and `confirmCourtPoll` (`src/lib/polls/service.ts:306-331`), `publishPollAndEnsureEvent` / `confirmPollAndEnsureEvent` commits the database status transition and upserts a unique row in `poll_notification_events` (`(poll_id, event_type)`) **before** opening any network socket to Apple/Mozilla/Google push gateways. Third-party push outages never roll back or block a court confirmation.
2. **Per-Endpoint Delivery Idempotency & Dead-Endpoint Pruning**: `deliverPollNotificationEvent` processes audience devices in chunks of `PUSH_DELIVERY_BATCH_SIZE = 8` (`src/lib/polls/push.ts:138, 371-451`). For each device, `deliverToSubscription` (`src/lib/polls/push.ts:295-369`) calls `ensureDeliveryRecord`: if `status === "sent"` (from an earlier attempt), delivery is skipped (`"already_sent"`). When a browser vendor responds with HTTP `404` or `410 Gone` (uninstalled PWA or revoked OS permission), the delivery is marked `"expired"` and `deletePushSubscriptionByEndpoint` immediately prunes the dead endpoint. `WebPushTransport` sends only to known push services (`isPushServiceEndpoint`, <span class="arch-tag arch-tag--issue">#313</span>), so a saved address can't point the server somewhere else.
3. **Deterministic Publish Copy Rotation**: `buildPublishNotificationCopy` (`src/lib/polls/push.ts:246-278`) hashes `poll.id` with 32-bit FNV-1a (`2166136261` / `16777619`) across `13` playful templates (`PUBLISH_NOTIFICATION_TEMPLATES`) and formats relative days (`"today"`, `"tomorrow"`, `"in N days"`) in the organizer's validated IANA `timeZone`.
4. **Hierarchical Activity Preferences**: Secondary activity alerts (`"new_court_proposal"`, `"poll_vote"`, `"new_time_proposal"`) run best-effort via `deliverPollActivityNotification` (`src/lib/polls/push.ts:458-504`), excluding `actorAccountId` and resolving each recipient's preferences in specificity order **`poll` override → `group` override → `global` account setting → `DEFAULT_POLL_NOTIFICATION_PREFERENCES`** (`notifyNewCourtProposals: true`, `notifyPollVotes: false`, `notifyNewTimeProposals: true`).

```ts title="src/lib/polls/push.ts:295-360"
async function deliverToSubscription(params: {
  repository: CourtPollRepository;
  event: PollNotificationEventRecord;
  subscription: PushSubscriptionRecord;
  payload: PushPayload;
  transport: PushTransport;
  now: Date;
}): Promise<SingleDeliveryOutcome> {
  const { repository, event, subscription, payload, transport, now } = params;
  try {
    const delivery = await repository.ensureDeliveryRecord({
      eventId: event.id,
      subscription,
      now,
    });

    if (delivery.status === "sent") {
      return "already_sent";
    }
    if (delivery.status === "expired") {
      return "skipped_expired";
    }

    let result: PushSendResult;
    try {
      result = await transport.send(subscription, payload);
    } catch (error: unknown) {
      result = {
        ok: false,
        errorMessage:
          error instanceof Error ? error.message.slice(0, 500) : "Unexpected push delivery error.",
      };
    }

    if (result.ok) {
      await repository.updateDeliveryRecord({
        deliveryId: delivery.id,
        status: "sent",
        httpStatus: result.statusCode ?? 201,
        sentAt: now,
        now,
      });
      return "sent";
    }

    if (result.expired) {
      await repository.updateDeliveryRecord({
        deliveryId: delivery.id,
        status: "expired",
        httpStatus: result.statusCode ?? 410,
        errorMessage: result.errorMessage ?? "Push subscription expired.",
        now,
      });
      await repository.deletePushSubscriptionByEndpoint(subscription.endpoint);
      return "expired_pruned";
    }
    // ...
```

---

## 2. Tournaments (`src/lib/tournament/`)

`PostgresTournamentRepository` (`src/lib/db/postgres-tournament-repository.ts:7-66`) persists group tournaments in the `tournaments` table with JSON-serialized `divisions`, `brackets`, and `team_data` columns, supporting two competitive formats (`format: "bracket" | "team"`).

### Single-Elimination Division Brackets (`src/lib/tournament/bracket.ts`)

1. **Strict Gendered Division Seeding (`createParticipantsForDivision`, lines `72-104`)**:
   - Supports five standard divisions: `mens_singles`, `womens_singles`, `mens_doubles`, `womens_doubles`, and `mixed_doubles` (`MIN_DIVISION_ENTRANTS = 2`).
   - Players without an explicit `gender` (`"male"` or `"female"`) are excluded from gendered divisions rather than silently mis-seeded; `mixed_doubles` pairs `Math.min(men.length, women.length)` cross-gender teams via Fisher-Yates shuffle (`shuffleArray`).
2. **Power-of-Two Tree & Automatic Round-1 Byes (`generateBracket`, lines `112-199`)**:
   - Computes `power = Math.max(2, 2 ** Math.ceil(Math.log2(Math.max(n, 2))))`, `totalRounds = Math.log2(power)`, and `byesCount = power - n`.
   - Labels rounds backwards from the championship (`"Finals"`, `"Semifinals"`, `"Quarterfinals"`, `"Round of 16"`, ... via `getRoundNames`).
   - Links every match `${division}_r${r}_m${m}` to downstream `nextMatchId = ${division}_r${r + 1}_m${Math.ceil(m / 2)}` and `nextMatchSlot = (m % 2 === 1 ? 1 : 2)`.
   - Assigns all `byesCount` byes to the first Round-1 matches (`status: "bye"`, `winnerId = participant1Id`), immediately populating their Round-2 `nextMatchSlot` so Round 2 is ready for play as soon as contested Round-1 matches finish.
3. **Downstream Invalidation Cascade (`setMatchWinner`, lines `215-269`)**:
   - Correcting a score **without** changing `winnerId` preserves every downstream round's results.
   - Changing `winnerId` (or swapping an entrant via `updateMatchParticipant` / `swapParticipants`) walks the `nextMatchId` chain to the Finals, replacing the changed slot and clearing dependent downstream winners and scores so stale results never carry over to a different opponent:

```ts title="src/lib/tournament/bracket.ts:247-268"
  // A changed opponent invalidates a result even if that opponent lost.
  // Keep the unaffected side of each match, but clear the dependent winner
  // all the way to the final rather than transferring an old score to new players.
  let upstream = target;
  while (upstream.nextMatchId) {
    const downstream = matches.find((match) => match.id === upstream.nextMatchId);
    if (!downstream || !upstream.nextMatchSlot) break;
    const slot = upstream.nextMatchSlot === 1 ? "participant1Id" : "participant2Id";
    if (downstream[slot] === upstream.winnerId) break;

    downstream[slot] = upstream.winnerId;
    downstream.winnerId = null;
    downstream.score1 = null;
    downstream.score2 = null;
    downstream.status = "pending";
    upstream = downstream;
  }
```

### Team Battle Dual-Meet Tournaments (`src/lib/tournament/team-tournament.ts`)

For club team nights (`2` to `4` squads: *Team Fire*, *Team Ice*, *Team Thunder*, *Team Emerald*), `team-tournament.ts` provides:

- **Greedy Headcount + Elo Balancing (`autoBalanceTeams`, lines `35-134`)**: Locks pre-formed doubles pairs first (sorted by combined Elo descending), followed by solo players (sorted by individual Elo descending). Each unit is assigned to the squad with the **fewest players**, breaking ties by **lowest cumulative Elo**, equalizing both roster size and average skill rating.
- **Line Matchup Generation & Standings (`generateDefaultLines` & `computeTeamScore`, lines `140-291`)**: Aligns corresponding doubles pairs into `"Line N - Doubles"`, pairs excess solos into additional doubles lines while both teams have `>= 2` solos, emits trailing `"Line N - Singles"` matchups, and aggregates live line wins, total points scored, `leaderTeamId`, and `isTied`.

---

## 3. Training Hub (`src/lib/domain/*training*` & `practice-profile.ts`)

The Training Hub turns solo and partner drilling into structured, measurable skill progression without conflating practice XP with competitive match Elo/DUPR.

### 30 Curated System Drills & Skill Level Normalization

`SYSTEM_CHALLENGE_TEMPLATES` (`src/lib/domain/default-challenges.ts:3-580`) defines `30` built-in drills spanning six core pickleball skill categories:

| Skill Category (`PRACTICE_SKILLS` Hexagon Order) | Count | Representative System Drills | Tracking Formats Used |
| :--- | :---: | :--- | :--- |
| **`dinking`** (Dinking) | `6` | *Crosscourt Dink Streak*, *Dink Target Practice*, *Dink and Speed Up* | `highest_score`, `accuracy`, `wins` |
| **`third_shot`** (Third Shot) | `6` | *Third-Shot Drop Repetition*, *Drop vs. Drive Decision*, *Five-Ball Transition Drill* | `accuracy`, `highest_score` |
| **`resets`** (Resets) | `5` | *Reset Master*, *Transition Zone Resets*, *Defensive Footwork* | `highest_score`, `accuracy` |
| **`volleys`** (Volleys) | `5` | *Volley Rally Challenge*, *Hand Speed Battle*, *Body Bag Defense* | `highest_score`, `accuracy`, `wins` |
| **`serving`** (Serving) | `4` | *Deep Serve Challenge*, *Serve Placement Challenge*, *Deep Return Challenge* | `accuracy` |
| **`strategy`** (Strategy) | `4` | *Seven-Shot Patience*, *Skinny Singles*, *Attack vs. Defense*, *Situational Doubles* | `wins`, `highest_score` |

`drill-skill-levels.ts` (`src/lib/domain/drill-skill-levels.ts:1-89`) normalizes each drill's `skillLevels` array (`"beginner"` → `"2.0"`, `"intermediate"` → `"3.0"`, `"advanced"` → `"4.0"`, or range labels `"2.0–3.0"`, `"3.0–4.0"`, `"All Levels"`) and indexes shorthand search tokens (`"beg"`, `"mid"`, `"int"`, `"adv"`).

### Metric Calculation, XP & Sunday-Start Weeks (`training-calculator.ts`)

- **Canonical Metric (`calculateMetricValue`, lines `6-19`)**: For `"accuracy"` drills (e.g., `16` drops landed out of `20` attempts), computes `Math.round(Math.max(0, Math.min(1, scorePrimary / scoreSecondary)) * 1000) / 10` (`80%` with `0.1%` precision); other formats use `scorePrimary` directly.
- **Consistency-Focused XP (`calculateAttemptPoints`, lines `110-130`)**: Awards `10` base XP + `5` daily consistency bonus (`isFirstAttemptToday`) + `15` benchmark bonus (`metTargetBenchmark`) + `25` personal-best bonus (`isPersonalBest`).
- **DST-Safe Sunday-Start Weeks (`getWeekNumberFromDate` & `getWeekRange`, lines `147-169`)**: Computes whole calendar days elapsed since Jan 1 using `Date.UTC(...) / 86_400_000` (preventing spring/fall DST transitions from shifting Saturday evenings into the wrong week) and queries Postgres by explicit `[start, end)` Sunday timestamps rather than PostgreSQL's Monday-start ISO `extract(week ...)`. `calculateWeeklyStreak` (`lines 195-215`) counts consecutive active Sunday–Saturday weeks, keeping a streak alive during the current week if the immediately preceding week had a logged attempt.

### Daily-Best Trends & 30-Day Hexagonal Practice Profile

- **Volume-Invariant Trend Headlines (`src/lib/domain/training-history.ts:117-237`)**: `buildDailyBestSeries` collapses all attempts logged on the same local calendar day (`YYYY-MM-DD`) into that day's single best value so a 15-attempt session does not distort trend slopes. `summarizeDrillTrend` compares the first active day's best against the latest active day's best (e.g., `"Up 15 percentage points since Nov 3 (65% → 80%)."`), while `rankPersonalBests` keeps earlier timestamps ahead on ties.
- **Practice balance hexagon (`src/lib/domain/practice-profile.ts:1-193`)**: `computePracticeProfile` looks at the last **`PRACTICE_PROFILE_WINDOW_DAYS = 30`** days and gives two separate signals. Neither uses drill targets:
  - **Balance**: every logged drill counts, including wins and completion drills. Each skill's `balanceRatio` is its attempts divided by the most-practiced skill's attempts, so the shape shows where the time went, not how good the player is.
  - **Personal trend**: only numeric drills with at least two attempts count (`isTrendableDrill`). `computeDrillTrend` answers `"pr"` when the latest attempt beats every earlier one. Otherwise it compares the newer half of the attempts with the older half: a change of 5% or more is `"up"` or `"down"`, anything less is `"steady"`.
  - `getPracticeProfileState` answers `"never"`, `"stale"` (has practiced, but not in the window) or `"active"`, so a returning player is never told to start for the first time.

```ts title="src/lib/domain/practice-profile.ts:49-74"
function computeDrillTrend(
  entries: readonly TrainingResultRecord[],
  higherIsBetter: boolean,
): SkillTrend {
  if (entries.length < 2) return null;
  const sorted = [...entries].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
  const latest = sorted[sorted.length - 1].metricValue;
  const prior = sorted.slice(0, -1).map((r) => r.metricValue);

  const priorBest = higherIsBetter ? Math.max(...prior) : Math.min(...prior);
  const beatPriorBest = higherIsBetter ? latest > priorBest : latest < priorBest;
  if (beatPriorBest) return "pr";

  const mid = Math.floor(sorted.length / 2);
  const olderAvg = sorted.slice(0, mid).reduce((sum, r) => sum + r.metricValue, 0) / mid;
  const newerSlice = sorted.slice(mid);
  const newerAvg = newerSlice.reduce((sum, r) => sum + r.metricValue, 0) / newerSlice.length;

  const delta = higherIsBetter ? newerAvg - olderAvg : olderAvg - newerAvg;
  const baseline = Math.max(Math.abs(olderAvg), 1e-6);
  const pctChange = delta / baseline;

  if (pctChange >= 0.05) return "up";
  if (pctChange <= -0.05) return "down";
  return "steady";
}
```

### Weekly Plans & Partner Drill Verification (`src/lib/domain/training-service.ts`)

- **Group Weekly Plans (`tp_${groupId}_${year}_w${weekNumber}`)**: Published by group organizers, capped at `6` drills per week, and strictly reject `participantFormat === "individual"` drills (`TrainingService.publishGroupPlan`, `addDrillToGroupPlan`).
- **Personal Weekly Plans (`ptp_${accountId}_${year}_w${weekNumber}`)**: Managed by any signed-in player, capped at `6` drills, and strictly reject `participantFormat === "group"` drills. Logging a solo/partner result outside a group context atomically auto-adds that drill to the player's current personal training week inside the same `repo.transaction(...)` (`TrainingService.ensureDrillInPersonalWeek`).
- **Partner Drill Requests**: When `recordTrainingResultAction` includes `participantPlayerIds` (with optional `partnerScorePrimary` / `partnerScoreSecondary`), account-linked partners receive a `"pending"` row in `training_result_participants` (guest roster partners auto-mark `"accepted"`). Partners accept or decline from their Training Hub inbox via `respondPartnerTrainingRequestAction` (`TrainingService.respondToPartnerRequest`).

---

## 4. Season Recap (`src/lib/recap/` & `PostgresRecapQueries`)

Season Recap (`/recap`) synthesizes a signed-in player's entire calendar year (`RECAP_YEAR = 2026`, `canViewRecap(username)` in `src/lib/recap/access.ts:1-7`) into an interactive 3D pop-up flip-book and downloadable poster card.

### Data Loading & Group-Wide Thresholds

`loadPlayerRecap` (`src/lib/recap/recap-data.ts:36-79`) runs `PostgresRecapQueries.listPlayerRecapMatches(account.id, year)` (`src/lib/db/postgres-recap-queries.ts:91-200`) in parallel with `loadRecapChemistryPartner` (`repository.getBestPartner`). If the player logged at least **`5` matches** (`MIN_MATCHES_FOR_GROUP_WIDE = 5`) in their most-played group, it additionally loads `listGroupRecapMatches(topGroupId, year)` and `listPlayers(topGroupId)` to unlock group-wide superlatives (*Dynamic Duo*, *Upset of the Season*, *Group Villain*).

### 28-Slide Synthesis & 3-Pass Conflict Resolver (`recap-engine.ts`)

`buildPlayerRecap` (`src/lib/recap/recap-engine.ts:392-1915`) scans chronological match history in a single pass—computing monthly histograms, ISO week & UTC day density, clutch `<= 2`-point win/loss rates (`CLOSE_GAME_MARGIN = 2`), upset Elo gaps (`MIN_UPSET_GAP_ELO = 20` / `0.05` DUPR), revenge rematches (`lostFirst` then won), partner/opponent aggregates, and rating trajectory arcs via `classifyRatingArc`:

| Rating Arc Title (`classifyRatingArc`) | Elo Condition (`netElo = end - start`, `rangeElo = peak - trough`) |
| :--- | :--- |
| `"The Rollercoaster"` | `(rangeElo >= 100 && abs(netElo) < 60) \|\| rangeElo >= 140` |
| `"The Glow-Up"` | `netElo >= 60` (`+0.150+` DUPR) |
| `"Quiet Progress"` | `12 <= netElo < 60` |
| `"Steady as Ever"` | `-12 < netElo < 12` |
| `"The Plot Twist"` | `-60 <= netElo <= -12` |
| `"The Comeback Arc"` | `netElo < -60` |

Because up to 26 middle-page archetypes compete for **`MAX_MIDDLE_PAGES = 12`** slots between `year-intro` and `wrap`, `buildPlayerRecap` (`src/lib/recap/recap-engine.ts:1716-1818`) runs a deterministic 3-pass selector:

1. **Pass 0 (Required Chapters)**: Locks high-signal anchor chapters (`required: true`, such as *Partner in Crime* / *Power Couple*).
2. **Pass 1 (Category Diversity)**: Picks the highest-priority eligible slide from each unrepresented `RecapCategory` (`"personal"`, `"competitive"`, `"social"`, `"humorous"`, `"group"`).
3. **Pass 2 (Priority Fill with Anti-Duplication)**: Fills remaining slots up to `12` by descending `priority`, enforcing `conflictGroups` (e.g., preventing redundant `"upset-highlight"` or `"menace-villain"` slides), blocking `power-couple` from co-occurring with `loyalty-award` or `its-complicated` for the **same `partnerKey`**, and blocking `nemesis` from co-occurring with `unfinished-business` or `serial-rematcher` for the **same `opponentKey`**. Selected slides are then re-sorted into a fixed 26-slot narrative `naturalOrder`.

### 3D Flip-Book Mechanics, SSR-Safe Lottie & Synchronous Share Poster

- **3D Hinge Book State (`src/lib/recap/book.ts:1-62`)**: Computes left-hinge CSS `rotateY(-180deg)` stacking (`zIndex: flipped ? pageCount + index : pageCount - index`) so a turning leaf stays above both stacks throughout its `RECAP_FLIP_DURATION_MS = 700 ms` transition, paired with `10,000 ms` story auto-advance (`RECAP_PAGE_DURATION_MS`), `200 ms` press-and-hold pause (`isRecapHoldGesture`), and left/right half-width tap navigation (`getRecapTapDirection`).
- **Client-Only Lottie Loader (`src/components/recap/recap-lottie.tsx:1-93`)**: Because `lottie-web` accesses `document` on module import (crashing Node.js SSR), `preloadRecapLottie()` caches a client-only dynamic `import("lottie-web")` promise inside `useEffect`, binds `enterFrame` callbacks for 1:1 portal-slam choreography, and freezes on `reducedMotionFrame` when `(prefers-reduced-motion: reduce)` matches.
- **Gesture-Safe Synchronous Canvas Poster (`src/lib/recap/share-card.ts:76-370`)**: iOS Safari revokes transient user-activation if `navigator.share({ files })` awaits asynchronous rendering or network font loads. `renderRecapWrapImageDataUrlSync` draws the `1080×1440` neobrutalist keepsake poster onto an offscreen 2D `<canvas>` **synchronously in the tap handler** before calling `navigator.share` on coarse-pointer touch devices (retrying with `{ files: [file] }` alone if the OS share target rejects mixed `text` + `files`, and returning a `"preview"` modal with Download / Copy PNG / Copy Text actions on desktop).

---

## 5. Temporary Quick Play (`src/lib/temporary/`)

!!! warning "Not reachable in the app"
    The `/temporary` page and its home page link were removed. The component, server action, validation and tests are kept so it can come back (see `docs/temporary-quick-session.md`). This section describes the kept code.

Temporary Quick Play is a **zero-account, zero-database** way for pickup groups to get balanced rounds straight away, with an option to save the session later.

### LocalStorage Architecture (`TemporaryGroupClient`)

1. **Props**: `<TemporaryGroupClient />` takes `accountId` (`null` for anonymous visitors) and `userGroups`, the groups the player organizes with their rosters, so saved players can be matched to existing ones. A restored page would load both.
2. **Pure Client Persistence (`src/components/temporary/temporary-group-client.tsx:16-120`)**: Persists `{ group: TemporaryGroupState | null, draft: TemporarySetupDraft }` (`src/lib/temporary/types.ts:1-29`) in `window.localStorage` under `STORAGE_KEY = "pickleball-temporary-group-v1"`, subscribed via `useSyncExternalStore` across both native `"storage"` events and same-tab `"pickleball-temporary-group-change"` custom events.
3. **In-Browser Matchmaking**: Calls `generateRound` and `candidateKey` from `@/lib/matchmaking/generate-round` directly on the client device—supporting `2`, `3`, and `4`-player court configurations, reshuffling, mid-session player additions, and score entry completely offline after initial page load.

### Transactional Promotion to Postgres (`saveTemporaryGroupAction`)

When a signed-in user taps **Save Session**, `saveTemporaryGroupAction` (`src/app/actions/temporary.ts:101-209`) validates the client state via `saveTemporaryGroupSchema` and executes one of two atomic `repository.transaction(...)` workflows:

- **Path 1 — Attach to Existing Group (`data.targetGroupId`)**: Verifies `can(access, "organize")`, resolves `data.playerMappings` against existing active `players` rows (after `<TemporaryGroupClient />` prompts to link any case-insensitive `unincorporatedNameMatches`), creates new roster rows only for unmapped participants (linking `accountId` if a player's name matches the signed-in organizer), inserts the `SessionRecord` (`status: "active"` if `currentRound` is still open, else `"completed"`), inserts all `StartedRoundRecord`s, and runs `await replayRatings(targetGroupId, transaction)`.
- **Path 2 — Create New Group**: Inserts a new `groups` row owned by `accountId`, creates `players` rows (linking the organizer's `accountId` when uniquely matched by name), imports all rounds and scores, and runs `await replayRatings(groupId, transaction)`.

!!! note "Synergy Replay Scope on Temporary Session Import"
    Notice `recordSessionRounds` (`src/app/actions/temporary.ts:98`) invokes `replayRatings(groupId, transaction)` rather than `replayRatingsAndSynergies`. Unless an organizer attaches a quick-play session to an existing group and maps **both** partners on a court to existing account-linked roster entries, temporary players have at most one linked `accountId` (the host), making newly created quick-play rosters ineligible for two-account `player_synergy` rows until guest entries are later linked to accounts via `GuestIdentityService` (which triggers full `replayRatingsAndSynergies`).

---

## 6. MCP Connector (`src/lib/mcp/`)

The connector lets a player's AI app (Claude, Gemini, ChatGPT) read their groups and run sessions by chat, through `POST /api/mcp` (<span class="arch-tag arch-tag--issue">#318</span>). It is **off by default**. [Auth, RBAC & Privacy](auth-and-security.md#ai-app-connections-mcp-318) covers how an app gets access.

| Kind | Tools |
| :--- | :--- |
| Read (`tools/read-tools.ts`) | `list_my_groups`, `get_group_roster`, `list_sessions`, `get_session`, `get_my_stats` |
| Set up (`tools/setup-tools.ts`) | `start_session`, `start_open_play`, `change_courts`, `set_attendance`, `add_guest` |
| Play (`tools/play-tools.ts`) | `preview_round`, `start_round`, `record_scores`, `finish_round`, `log_open_play_game`, `end_session` |

Deleting, undoing, reshuffling, merging, and changing roles, privacy or ratings are only possible in the app.

- **Same rules as the app**: tools check `can()` through `ToolContext` and write through `SessionService`, `SessionAdminService` and `OpenPlayService`. `src/lib/mcp/views.ts` lists every field that leaves the server: other players are a name and a roster id, and ratings are only the player's own.
- **Repeats are safe**: an AI app may send the same request twice. `record_scores` needs each game's version. `start_round` needs the code from `preview_round`, so a round never starts with a lineup nobody saw. An identical open play game within two minutes is refused inside the write lock.
- **Ending a session takes two calls**: the first `end_session` returns a summary and a code. The second needs that code, which stops working after five minutes or as soon as the session changes.
