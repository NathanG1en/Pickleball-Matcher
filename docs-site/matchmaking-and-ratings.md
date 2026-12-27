# Matchmaking, Ratings & Synergy

<div class="arch-links-row">
  <span class="arch-tag">src/lib/matchmaking/</span>
  <span class="arch-tag">src/lib/synergy/</span>
  <span class="arch-tag">src/lib/domain/rating-replay.ts</span>
  <span class="arch-tag arch-tag--issue">#223 Delta Synergy Writes</span>
  <span class="arch-tag arch-tag--issue">#229 Competitor Identity</span>
</div>

Pickleball Matchmaker separates **combinatorial court scheduling**, **skill rating inference**, and **partner chemistry estimation** into pure, deterministic TypeScript engines with zero framework or database imports. Server Actions and [Domain Services](domain-services.md) load snapshots from [Postgres repositories](data-and-persistence.md), pass plain immutable records into these engines, and persist the resulting proposals, rating states, and synergy tables inside atomic transactions.

---

## 1. Matchmaking Engine (`src/lib/matchmaking/`)

Generating a round of recreational doubles requires balancing competing objectives simultaneously: equalizing court time across early and late arrivals, preventing back-to-back bench sits, rotating partners and opponents, keeping court skill gaps competitive, honoring optional "Stay Together" friend pairs, and gracefully absorbing non-multiples of four via `2v1` ("cutthroat") or `1v1` singles courts.

### Round Generation Pipeline

--8<-- "make-a-round.html"

### Deterministic Seeded PRNG

All candidate sampling uses a self-contained `xorshift32` pseudo-random number generator (`src/lib/matchmaking/random.ts:1-36`) rather than `Math.random()`. When an explicit seed is omitted, `generateRound` derives an unsigned 32-bit FNV-1a hash over the court configuration, temperature, and each player's participation counters (`stableInputSeed` in `src/lib/matchmaking/generate-round.ts:18-32`), while live session pages derive a round-scoped FNV-1a seed via `defaultLineupSeed(sessionId, roundNumber)` (`src/lib/rounds/lineup-seed.ts:8-15`).

**Why determinism matters:** Because `xorshift32` produces identical sequences across V8 (Netlify Node.js functions and Chromium), JavaScriptCore (iOS Safari), and SpiderMonkey, two co-organizers viewing a session on separate phones—or an organizer refreshing a tab—see the exact same proposed next-round lineup without writing transient draft proposals to Postgres.

```ts title="src/lib/matchmaking/random.ts:1-36"
import type { RandomSource } from "@/lib/matchmaking/types";

const UINT32_RANGE = 0x1_0000_0000;
const ZERO_SEED_FALLBACK = 0x9e37_79b9;

/** A compact xorshift32 source with stable output across JavaScript runtimes. */
export function createSeededRandom(seed: number): RandomSource {
  let state = (Number.isFinite(seed) ? Math.trunc(seed) : 0) >>> 0;
  if (state === 0) state = ZERO_SEED_FALLBACK;

  const next = (): number => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / UINT32_RANGE;
  };

  return {
    next,
    integer(maxExclusive: number): number {
      if (!Number.isSafeInteger(maxExclusive) || maxExclusive <= 0) {
        throw new RangeError("maxExclusive must be positive");
      }
      return Math.floor(next() * maxExclusive);
    },
    shuffle<T>(values: readonly T[]): T[] {
      const shuffled = [...values];
      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(next() * (index + 1));
        [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
      }
      return shuffled;
    },
  };
}
```

!!! note "Zero-Seed Guard (`0x9e37_79b9`)"
    The zero state is an absorbing fixed point of `xorshift32` (`0 ^ 0 === 0`). Coercing `state === 0` to the 32-bit golden-ratio constant `0x9e37_79b9` prevents a degenerate seed (`0`, `NaN`, or `2^32` wraparound) from collapsing every shuffle into the identity permutation.

### Sit-Out Fairness & Effective Sitting

Naive game-count sorting fails when players check in mid-session: a late arrival with `0` games in Round 5 would otherwise be immune from sitting for the next five rounds, forcing on-time players onto the bench repeatedly. Conversely, raw `gamesPlayed / eligibleRounds` is undefined (`0 / 0`) before a player's first round and overly volatile at `n = 1`.

`sitting.ts` resolves both failure modes by Laplace-smoothing each player's ratio with the current group-wide play rate `groupAverage`:

```text
groupAverage      = sum(gamesPlayed) / sum(eligibleRounds)   (over players with eligibleRounds > 0)
participationLoad = (player.gamesPlayed + groupAverage) / (player.eligibleRounds + 1)
```

At `eligibleRounds = 0` and `gamesPlayed = 0`, a new arrival starts at exactly `groupAverage`, integrating smoothly into the rotation without starving or cutting ahead of existing attendees.

```ts title="src/lib/matchmaking/sitting.ts:9-79"
export function participationLoad(
  player: MatchmakingPlayer,
  groupAverage: number,
): number {
  return (player.gamesPlayed + groupAverage) / (player.eligibleRounds + 1);
}

function currentGroupAverage(players: readonly MatchmakingPlayer[]): number {
  let games = 0;
  let rounds = 0;
  for (const player of players) {
    if (player.eligibleRounds <= 0) continue;
    games += player.gamesPlayed;
    rounds += player.eligibleRounds;
  }
  return rounds === 0 ? 0 : games / rounds;
}

export function scoreSittingChoice(
  input: SittingChoiceInput,
): Pick<ScoreBreakdown, "playingTime" | "consecutiveSit"> {
  const effectiveSitting = new Set(input.effectiveSitting ?? input.sitting);
  const groupAverage = currentGroupAverage(input.players);
  const projectedLoads = input.players.map((player) =>
    participationLoad(
      {
        ...player,
        gamesPlayed: player.gamesPlayed + (effectiveSitting.has(player.id) ? 0 : 1),
        eligibleRounds: player.eligibleRounds + 1,
      },
      groupAverage,
    ),
  );
  const spread =
    projectedLoads.length === 0
      ? 0
      : Math.max(...projectedLoads) - Math.min(...projectedLoads);
  const consecutiveSitCount = input.players.filter(
    (player) => effectiveSitting.has(player.id) && player.satPreviousRound,
  ).length;

  return {
    playingTime: spread,
    consecutiveSit: effectiveSitting.size === 0 ? 0 : consecutiveSitCount / effectiveSitting.size,
  };
}

export function chooseSittingPlayers(input: SittingSelectionInput): readonly PlayerId[] {
  if (!Number.isSafeInteger(input.sitCount) || input.sitCount < 0) {
    throw new RangeError("sitCount must be a non-negative integer");
  }
  if (input.sitCount > input.players.length) {
    throw new RangeError("sitCount cannot exceed the number of players");
  }
  if (input.sitCount === 0) return [];

  const groupAverage = currentGroupAverage(input.players);
  const ranked = input.random.shuffle(input.players).sort((first, second) => {
    if (first.satPreviousRound !== second.satPreviousRound) {
      return first.satPreviousRound ? 1 : -1;
    }

    const firstLoad = participationLoad(first, groupAverage);
    const secondLoad = participationLoad(second, groupAverage);
    const weightedDifference =
      (secondLoad - firstLoad) * input.config.weights.playingTime;
    return Math.abs(weightedDifference) < Number.EPSILON ? 0 : weightedDifference;
  });

  return ranked.slice(0, input.sitCount).map((player) => player.id);
}
```

Notice how `chooseSittingPlayers` shuffles the roster **before** sorting (`input.random.shuffle(input.players).sort(...)`). Because ECMAScript `Array.prototype.sort` is guaranteed stable, tied players (such as Round 1 where everyone has identical load) are selected uniformly at random across Monte Carlo iterations while strictly prioritizing players who did **not** sit the previous round and who carry the highest `participationLoad`.

#### Effective Sitting for Singles & 2v1 Courts

In `matchmakingPlayers` (`src/lib/matchmaking/proposal.ts:57-146`) and `candidateEffectiveSitting` (`src/lib/matchmaking/generate-round.ts:93-98`), only full 4-player doubles games increment `gamesPlayed`. Players assigned to a 2-player singles court or 3-player `team-vs-one` court are included in `effectiveSitting` (and `previousEffectiveSits`), ensuring they rotate back into full doubles games in the following round rather than getting trapped on overflow courts.

### Canonical Pair Keys & Recency Curves

Pairwise history between any two roster IDs is indexed symmetrically using `pairKey(a, b)` (`src/lib/matchmaking/pairs.ts:7-42`). Using `JSON.stringify` over lexicographically ordered tuple `[min, max]` eliminates delimiter-collision bugs regardless of ID format.

```ts title="src/lib/matchmaking/pairs.ts:7-42"
export function pairKey(a: PlayerId, b: PlayerId): string {
  return JSON.stringify(a <= b ? [a, b] : [b, a]);
}

function recencyPenalty(
  roundsSince: number | null,
  curve: Readonly<Record<number, number>>,
): number {
  if (roundsSince === null) return 0;

  const entries = Object.entries(curve)
    .map(([round, penalty]) => [Number(round), penalty] as const)
    .sort(([first], [second]) => first - second);
  const matching = entries.find(([round]) => roundsSince <= round);
  return matching?.[1] ?? entries.at(-1)?.[1] ?? 0;
}

export function scorePartnerPair(
  history: PairHistory,
  config: MatchmakingConfig,
): number {
  return (
    recencyPenalty(history.roundsSincePartner, config.partnerRecency) +
    history.sessionPartnerCount * 20 +
    history.lifetimePartnerCount * config.longTermPartnerFactor
  );
}

export function scoreOpponentPair(
  history: PairHistory,
  config: MatchmakingConfig,
): number {
  return (
    recencyPenalty(history.roundsSinceOpponent, config.opponentRecency) +
    history.sessionOpponentCount * 5 +
    history.lifetimeOpponentCount * config.longTermOpponentFactor
  );
}
```

### Configuration Defaults & Penalty Scoring Breakdown

`DEFAULT_MATCHMAKING_CONFIG` (`src/lib/matchmaking/config.ts:1-19`) freezes all iteration counts, priority weights, and recency step curves. Lower total scores are better (`0` represents zero imbalance and zero repeats).

```ts title="src/lib/matchmaking/config.ts:1-19"
import type { MatchmakingConfig } from "@/lib/matchmaking/types";

export const DEFAULT_MATCHMAKING_CONFIG: MatchmakingConfig = Object.freeze({
  iterations: 1_200,
  weights: Object.freeze({
    consecutiveSit: 100,
    playingTime: 80,
    partnerRepeat: 50,
    skillBalance: 20,
    opponentRepeat: 10,
    twoVsOneRepeat: 100,
    singlesRepeat: 100,
  }),
  partnerRecency: Object.freeze({ 1: 100, 2: 70, 3: 50, 5: 25, 10: 5 }),
  opponentRecency: Object.freeze({ 1: 25, 2: 15, 3: 10, 5: 3 }),
  longTermPartnerFactor: 0.25,
  longTermOpponentFactor: 0.1,
  tieBreakMaximum: 0.001,
});
```

| Score Term | Config Weight | Normalization / Scaling Formula in `scoreRound` | Failure Mode Prevented |
| :--- | :---: | :--- | :--- |
| `consecutiveSit` | `100` | `(consecutiveSitCount / effectiveSitting.size) * 100` | Back-to-back bench rounds (or repeated `2v1`/singles overflow) for the same player. |
| `playingTime` | `80` | `(max(projectedLoad) - min(projectedLoad)) * 80` | Drift in total doubles games played across present players. |
| `partnerRepeat` | `50` | `(pairPenalties.partner / (courtCount * 2 * 100)) * 50` | Immediate or frequent repeat partnerships (`1` round ago = `100` raw recency + `20` per session repeat). |
| `skillBalance` | `20` | `(avgCourtTeamEloDiff / 400) * 20` | Lopsided court blowouts (`400` Elo = `1.0` DUPR gap). |
| `opponentRepeat` | `10` | `(pairPenalties.opponent / (courtCount * 4 * 25)) * 10` | Facing the exact same opposing players repeatedly (`1` round ago = `25` raw recency + `5` per session repeat). |
| `twoVsOneRepeat` | `100` | `sum(count^2 * 100)` over players on `team-vs-one` courts | Quadratic penalty (`100`, `400`, `900`, ...) forces strict rotation of 3-player cutthroat duty. |
| `singlesRepeat` | `100` | `sum(count^2 * 100)` over players on `1v1` courts (omitted from object if `0`) | Quadratic penalty prevents assigning the same two players to an overflow singles court twice. |
| `tieBreak` | `<= 0.001` | `random.next() * 0.001` | Breaks exact structural ties deterministically without overriding real fairness differences. |

```ts title="src/lib/matchmaking/score-round.ts:97-169"
export function scoreRound(
  candidate: RoundCandidate,
  context: RoundScoringContext,
): ScoreBreakdown {
  const courtCount = Math.max(candidate.courts.length, 1);
  const pairPenalties = candidatePairPenalties(candidate, context);
  const averageSkillDifference =
    candidate.courts.reduce(
      (total, court) => total + scoreSkillBalance(court, context.players),
      0,
    ) / courtCount;

  const playingTime = context.sittingPenalty.playingTime * context.config.weights.playingTime;
  const consecutiveSit =
    context.sittingPenalty.consecutiveSit * context.config.weights.consecutiveSit;
  const partnerRepeat =
    (pairPenalties.partner / (courtCount * 2 * 100)) * context.config.weights.partnerRepeat;
  const skillBalance =
    (averageSkillDifference / 400) * context.config.weights.skillBalance;
  const opponentRepeat =
    (pairPenalties.opponent / (courtCount * 4 * 25)) * context.config.weights.opponentRepeat;

  const twoVsOneWeight = context.config.weights.twoVsOneRepeat ?? 100;
  let twoVsOneRepeat = 0;
  const singlesWeight = context.config.weights.singlesRepeat ?? 100;
  let singlesRepeat = 0;
  const indexedPlayers = playerIndex(context.players);
  for (const court of candidate.courts) {
    const isTwoVsOne =
      court.matchType === "team-vs-one" ||
      court.team1.length + court.team2.length === 3;
    if (isTwoVsOne) {
      const playersOnCourt = [...court.team1, ...court.team2];
      for (const playerId of playersOnCourt) {
        const player = indexedPlayers.get(playerId);
        const count = player?.timesPlayed2v1 ?? 0;
        if (count > 0) {
          twoVsOneRepeat += count * count * twoVsOneWeight;
        }
      }
    }
    if (court.team1.length === 1 && court.team2.length === 1) {
      for (const playerId of [...court.team1, ...court.team2]) {
        const count = indexedPlayers.get(playerId)?.timesPlayedSingles ?? 0;
        if (count > 0) singlesRepeat += count * count * singlesWeight;
      }
    }
  }

  const tieBreak = context.tieBreak;

  return {
    playingTime,
    consecutiveSit,
    partnerRepeat,
    skillBalance,
    opponentRepeat,
    twoVsOneRepeat,
    // Preserve existing zero-penalty breakdowns stored in older rounds.
    ...(singlesRepeat > 0 ? { singlesRepeat } : {}),
    tieBreak,
    total:
      playingTime +
      consecutiveSit +
      partnerRepeat +
      skillBalance +
      opponentRepeat +
      twoVsOneRepeat +
      singlesRepeat +
      tieBreak,
  };
}
```

!!! tip "Intentional Partner Repeat Exemption"
    In `candidatePairPenalties` (`src/lib/matchmaking/score-round.ts:69-83`), teams matching an active `stayTogetherPairs` tuple skip `scorePartnerPair`. Without this exemption, a pinned duo's rising `sessionPartnerCount` would distort relative court scoring against opponent-repeat and skill-balance trade-offs.

### Candidate Search Loop & Boltzmann Temperature Selection

Within each of the `1,200` iterations in `generateRound` (`src/lib/matchmaking/generate-round.ts:179-342`):

1. **Bench Selection**: `chooseSittingPlayers` picks `sitCount = players.length - totalActivePlayers`.
2. **Court Partitioning**: Remaining active players are shuffled via `random.shuffle` and sliced into court groups (`4` for doubles, `3` for `2v1`, `2` for singles).
3. **Local Exhaustive Team Split**: Rather than guessing a random team split within a group of 4, `bestCourtPairing` (`src/lib/matchmaking/generate-round.ts:51-73`) evaluates all 3 distinct doubles partitions (`[a,b] vs [c,d]`, `[a,c] vs [b,d]`, `[a,d] vs [b,c]`)—and all 3 `2v1` partitions for 3-player courts—selecting the locally optimal pairing via `scoreRound(..., { tieBreak: 0 })`.
4. **Deduplicated Top-K Retention & Boltzmann Sampling**: Candidates are normalized into canonical symmetry keys (`candidateKey`, invariant to player order within a team, team order on a court, and court permutation) and inserted into a bounded `CandidatePool` of size `30`.

```ts title="src/lib/matchmaking/generate-round.ts:101-177"
/** Maximum score difference above the best candidate to consider as an acceptable reshuffle alternative. */
export const RESHUFFLE_SCORE_TOLERANCE = 5.0;

// ...

export class CandidatePool {
  private pool: ScoredCandidate[] = [];
  private readonly maxPoolSize = 30;

  constructor(private readonly temperature: number) {}

  // ... (deduplicates by candidateKey and retains lowest-scoring 30 candidates)

  select(random: { next(): number }): ScoredCandidate {
    if (this.pool.length === 0) {
      throw new Error("Matchmaking configuration must evaluate at least one candidate");
    }
    if (this.temperature <= 0 || this.pool.length === 1) {
      return this.pool[0];
    }

    const bestScore = this.pool[0].breakdown.total;
    const nearBest = this.pool.filter(
      (item) => item.breakdown.total <= bestScore + RESHUFFLE_SCORE_TOLERANCE,
    );

    if (nearBest.length === 1) {
      return nearBest[0];
    }

    // Boltzmann selection with temperature
    const scale = 15 * this.temperature;
    const weights = nearBest.map((item) =>
      Math.exp(-(item.breakdown.total - bestScore) / scale),
    );
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    const threshold = random.next() * totalWeight;

    let cumulative = 0;
    for (let i = 0; i < nearBest.length; i++) {
      cumulative += weights[i];
      if (cumulative >= threshold) {
        return nearBest[i];
      }
    }
    return nearBest[0];
  }
}
```

When `temperature === 0` (the default initial proposal), `CandidatePool.select` returns the global minimum `pool[0]`. When an organizer taps **Reshuffle** or adjusts matchmaking variety (`temperature > 0`), candidates within `RESHUFFLE_SCORE_TOLERANCE` (`+5.0` penalty points of `bestScore`) are sampled with Boltzmann weight `exp(-(score - bestScore) / (15 * temperature))`—providing fresh court variety while strictly rejecting candidates that violate consecutive-sit (`+100`) or major repeat-partner (`+25` to `+50`) constraints.

### Stay-Together Constraints & Memoized Block Allocation

When a session has active `stayTogetherPairs` (created by mutual partner requests or organizer locks), `generateRound` delegates to `generatePairedRound` (`src/lib/matchmaking/generate-paired-round.ts:14-138`), backed by invariants in `stay-together.ts` (`src/lib/matchmaking/stay-together.ts:1-38`):

- **Disjoint Pairs**: Each player can belong to at most one Stay Together pair (`validateStayTogetherPairs`). Absent partners gracefully deactivate their pair until both players are checked in.
- **Co-Seating Rule**: Present partners must either play together on the same 2-player team or sit together on the bench—**except** when `benchCount === 1`, where splitting a pair across the single bench spot is permitted so round generation does not deadlock on odd attendance (`validateStayTogetherLineup`).

Randomly shuffling individual players and rejecting invalid candidates would fail catastrophically when multiple pairs compete for a limited number of 2-player team slots (`pairSlots`). Instead, `generatePairedRound` groups the roster into atomic 2-player pair blocks and 1-player solo blocks, then solves exact bench/court-slot seating via top-down memoized dynamic programming over `(blockIndex, remainingBenchSpots, pairsUsed)`:

```ts title="src/lib/matchmaking/generate-paired-round.ts:42-70"
  const better = (a: Seating, b: Seating | null) => !b || a.repeats < b.repeats || (a.repeats === b.repeats && (a.load > b.load + 1e-10 || (Math.abs(a.load - b.load) <= 1e-10 && a.tie < b.tie)));
  function allocate(index: number, bench: number, pairsUsed: number): Seating | null {
    if (bench < 0 || pairsUsed > pairSlots) return null;
    if (index === blocks.length) return bench === 0 ? { sitting: [], activePairs: [], activeSingles: [], repeats: 0, load: 0, tie: 0 } : null;
    const key = `${index}:${bench}:${pairsUsed}`;
    if (memo.has(key)) return memo.get(key)!;
    const block = blocks[index];
    const options = [{ sitting: [] as string[], active: block }, { sitting: block, active: [] as string[] },
      ...(benchCount === 1 && block.length === 2 ? [{ sitting: [block[0]], active: [block[1]] }, { sitting: [block[1]], active: [block[0]] }] : [])];
    let best: Seating | null = null;
    for (const option of options) {
      const tail = allocate(index + 1, bench - option.sitting.length, pairsUsed + (option.active.length === 2 ? 1 : 0));
      if (!tail) continue;
      const sitters = option.sitting.map(id => roster.get(id)!);
      const candidate: Seating = {
        sitting: [...option.sitting, ...tail.sitting],
        activePairs: option.active.length === 2 ? [option.active, ...tail.activePairs] : tail.activePairs,
        activeSingles: option.active.length === 1 ? [...option.active, ...tail.activeSingles] : tail.activeSingles,
        repeats: tail.repeats + sitters.filter(p => p.satPreviousRound).length,
        load: tail.load + sitters.reduce((sum, p) => sum + participationLoad(p, average), 0),
        tie: tail.tie + option.sitting.reduce((sum, id) => sum + ties.get(id)!, 0),
      };
      if (better(candidate, best)) best = candidate;
    }
    memo.set(key, best);
    return best;
  }
  const seating = allocate(0, benchCount, 0);
  if (!seating) return incompatible();
```

If no seating satisfies `bench === 0` and `pairsUsed <= pairSlots` (for example, three Stay Together pairs trying to play on a single singles court), `allocate` deterministically returns `null` in `O(B * N * P)` states and surfaces `INCOMPATIBLE_PARTNERS` immediately. Once optimal seating is locked, `generatePairedRound` runs `1,200` iterations pairing remaining `activeSingles` into open 2-player slots and assigning teams across courts.

### Mid-Session Court Rebalancing

When players arrive late or leave early mid-session, `getCourtRebalanceChoices(presentCount, baseCourtCount, maxAvailableCourts)` (`src/lib/matchmaking/court-rebalance.ts:17-112`) computes up to two guided structural presets (`CourtChoice`):

1. **`"doubles_rotate"` ("Only Doubles Matchups")**: Allocates `max(1, min(baseCourtCount, floor(presentCount / 4)))` full 4-player courts (or a single `2`/`3`-player court if `presentCount < 4`), rotating excess players on the bench.
2. **`"all_active"` ("Everyone Plays")**: Expands up to `min(maxAvailableCourts, floor(presentCount / 2))` and `max(baseCourtCount, ceil(presentCount / 4))` courts, greedily filling `4`, `3` (`2v1`), and `2` (`singles`) slots via forward lookahead (`minNeededLater = courtsRemaining * 2`, `maxPossibleLater = courtsRemaining * 4`) so every checked-in player steps onto a court immediately whenever court availability permits. If `"all_active"` yields an identical court-size vector to `"doubles_rotate"`, it is omitted to avoid redundant UI choices.

---

## 2. Recreational-Safe Elo / DUPR Rating Engine

Pickleball Matchmaker stores ratings internally on an Elo scale centered at `1000` (`3.500` DUPR) and evaluates completed rated **doubles** (`2v2`) games through `rateMatch` (`src/lib/matchmaking/rating.ts:178-263`). Singles and `2v1` games are unrated (`rated: false`).

### Rating Constants Reference (`src/lib/matchmaking/rating.ts:7-33`)

| Constant | Value | Role in Rating Engine |
| :--- | :---: | :--- |
| `K_MAX` | `40` | Maximum K-factor for brand-new (`0` rated games) or long-inactive players. |
| `K_MIN` | `16` | Asymptotic K-factor floor for established players. |
| `K_DECAY_RATE` | `12` | Exponential experience decay characteristic game count (`exp(-games / 12)`). |
| `INACTIVITY_GRACE_DAYS` | `14` | Days of hiatus before rating uncertainty begins increasing effective `K`. |
| `INACTIVITY_SCALE_DAYS` | `30` | Exponential timescale in days for post-grace inactivity `K` rebound. |
| `POINT_SHARE_WEIGHT` | `0.35` | Blend weight `β` on point-share `s_i / (s_1 + s_2)` vs binary win/loss `1 - β = 0.65`. |
| `WEAK_LINK_WEIGHT` | `0.35` | Weight on the higher-rated partner in `teamRating` (`65%` lower partner, `35%` higher partner). |
| `ZERO_CHANGE_THRESHOLD` | `0.5` | Deadband filter in Elo (`~0.00125` DUPR); deltas with `abs(rawDelta) < 0.5` snap to `0.0`. |
| `TIER_HIGH_RATING` | `1400` | High-tier boundary (`4.500+` DUPR): gains scaled by `0.90`, losses by `1.10`. |
| `TIER_LOW_RATING` | `800` | Low-tier boundary (`< 3.000` DUPR): gains scaled by `1.08`, losses by `0.95`. |
| `BASE_MARGIN` / `BLOWOUT_MARGIN` | `4` / `11` | Logarithmic anchor points for exported `scoreMarginMultiplier` (`[0.75, 1.25]`). |

### Core Rating Equations & Design Rationale

1. **Weak-Link Doubles Team Capability (`teamRating`)**:
   In recreational and tournament doubles, opponents isolate the lower-rated player with serves, third shots, and dinks. Arithmetic averaging (`0.5 / 0.5`) systematically overestimates mixed-skill teams (`4.5 + 2.5` does not play at `3.5` parity against two `3.5` players). `teamRating` weights the lower partner at `65%` and the higher partner at `35%`:
   ```text
   R_team = min(R_1, R_2) + 0.35 * (max(R_1, R_2) - min(R_1, R_2))
          = 0.65 * R_min + 0.35 * R_max
   ```

2. **Logistic Expected Performance (`expectedScore`)**:
   ```text
   E_A = 1 / (1 + 10^((R_B - R_A) / 400))
   ```

3. **Experience Decay & Hiatus Responsiveness (`kFactor`)**:
   New players converge rapidly from their self-selected signup preset (`K = 40`), decaying smoothly toward `K = 16` over ~25–35 games. If a player takes a hiatus longer than `14` days, `K` temporarily rebounds toward `40` without decaying their stored rating:
   ```text
   baseK      = 16 + (40 - 16) * exp(-ratedGames / 12)
   effectiveK = baseK                                                        (if daysInactive <= 14)
   effectiveK = baseK + (40 - baseK) * (1 - exp(-(daysInactive - 14) / 30))  (if daysInactive > 14)
   ```

4. **Continuous Point-Share Performance (`S*`) & Recreational-Safe Winner Floor**:
   Pure continuous-margin systems (like standard DUPR) frequently penalize heavy favorites when they *win* `11–9`, creating toxic incentives in social groups where higher-rated players refuse to share courts with beginners. Conversely, pure binary Elo gives an underdog nothing for pushing a `4.2` duo to `10–12`. `rateMatch` combines both advantages:
   ```text
   S*_i        = 0.65 * W_i + 0.35 * (score_i / (score_1 + score_2))   (when valid non-tied scores exist; else W_i)
   rawSurprise = S*_i - E_team
   surprise_i  = max(0, rawSurprise)   if W_i == 1 (winning team)
               = rawSurprise           if W_i == 0 (losing team)
   ```
   Underdogs who lose `9–11` when `E_team < 0.35 * (9 / 20) = 0.1575` earn a positive `surprise > 0` for beating the spread, while **winners never lose rating points** (`surprise >= 0` and `if (isWinner && finalDelta < 0) finalDelta = 0.0`).

5. **Asymmetric Teammate Responsibility (`teammateResponsibilityWeights`)**:
   - **On positive surprise (`surprise >= 0`)**: Each partner's share is proportional to their individual challenge `1 - expectedScore(R_player, R_oppTeam)`, scaled by `2 * weight` (which equals `1.0` when partners have identical ratings). The lower-rated partner who overcame tougher odds earns a larger boost.
   - **On negative surprise (`surprise < 0`)**: Both losing partners receive an equal `[0.5, 0.5]` split (`2 * 0.5 = 1.0`), preventing the higher-rated partner from taking disproportionate blame when opponents targeted the weaker side.

```ts title="src/lib/matchmaking/rating.ts:35-85"
export function teamRating(ratings: readonly [number, number]): number {
  const rMin = Math.min(ratings[0], ratings[1]);
  const rMax = Math.max(ratings[0], ratings[1]);
  return rMin + WEAK_LINK_WEIGHT * (rMax - rMin);
}

export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

export function kFactor(
  ratedGames: number,
  options?: { daysInactive?: number | null } | number | null,
): number {
  const games = Math.max(0, ratedGames);
  const baseK = K_MIN + (K_MAX - K_MIN) * Math.exp(-games / K_DECAY_RATE);

  const rawDays = typeof options === "number" ? options : options?.daysInactive;
  const daysInactive = typeof rawDays === "number" && Number.isFinite(rawDays) ? Math.max(0, rawDays) : 0;

  if (daysInactive <= INACTIVITY_GRACE_DAYS) {
    return baseK;
  }

  const excessDays = daysInactive - INACTIVITY_GRACE_DAYS;
  const uncertaintyFactor = 1 - Math.exp(-excessDays / INACTIVITY_SCALE_DAYS);
  const effectiveK = baseK + (K_MAX - baseK) * uncertaintyFactor;

  return Math.min(K_MAX, Math.max(K_MIN, effectiveK));
}

export function ratingTierModifier(rating: number, isGain: boolean): number {
  if (rating >= TIER_HIGH_RATING) {
    return isGain ? 0.90 : 1.10;
  }
  if (rating < TIER_LOW_RATING) {
    return isGain ? 1.08 : 0.95;
  }
  return 1.0;
}
```

```ts title="src/lib/matchmaking/rating.ts:212-262"
  // Continuous point share performance S*
  let sStar1: number;
  let sStar2: number;
  if (scoresValid) {
    const s1 = input.team1Score!;
    const s2 = input.team2Score!;
    const totalPoints = s1 + s2;
    const sPts1 = totalPoints > 0 ? s1 / totalPoints : w1;
    const sPts2 = totalPoints > 0 ? s2 / totalPoints : w2;
    sStar1 = (1 - POINT_SHARE_WEIGHT) * w1 + POINT_SHARE_WEIGHT * sPts1;
    sStar2 = (1 - POINT_SHARE_WEIGHT) * w2 + POINT_SHARE_WEIGHT * sPts2;
  } else {
    sStar1 = w1;
    sStar2 = w2;
  }

  const rawSurprise1 = sStar1 - expectedTeam1;
  const rawSurprise2 = sStar2 - expectedTeam2;

  // Recreational-Safe Floor: Winners never lose rating points (surprise clamped >= 0)
  const surprise1 = w1 === 1 ? Math.max(0, rawSurprise1) : rawSurprise1;
  const surprise2 = w2 === 1 ? Math.max(0, rawSurprise2) : rawSurprise2;

  // Partner responsibility weights
  const weightsTeam1 = teammateResponsibilityWeights(input.team1, team2Rating, surprise1 >= 0);
  const weightsTeam2 = teammateResponsibilityWeights(input.team2, team1Rating, surprise2 >= 0);

  const updatePlayer = (
    player: RatedPlayer,
    surprise: number,
    weight: number,
    isWinner: boolean,
  ): PlayerRatingUpdate => {
    const daysInactive = resolvePlayerDaysInactive(player, input.completedAt);
    const baseK = kFactor(player.ratedGames, { daysInactive });
    const isGain = surprise >= 0;
    const tierMod = ratingTierModifier(player.rating, isGain);
    const effectiveK = baseK * tierMod;

    // Asymmetric partner responsibility scale (2 * weight = 1 when partners are equal)
    const rawDelta = effectiveK * surprise * (2 * weight);

    // Deadband filter: changes smaller than ZERO_CHANGE_THRESHOLD result in exactly 0.000 change
    let finalDelta = Math.abs(rawDelta) < ZERO_CHANGE_THRESHOLD ? 0.0 : rawDelta;

    // Recreational-safe guarantee: winning team players never lose rating
    if (isWinner && finalDelta < 0) {
      finalDelta = 0.0;
    }

    return {
      playerId: player.id,
      ratingBefore: player.rating,
      ratingAfter: player.rating + finalDelta,
      delta: finalDelta,
    };
  };
```

??? info "Legacy `scoreMarginMultiplier` Helper (`src/lib/matchmaking/rating.ts:91-118`)"
    `rating.ts` also exports `scoreMarginMultiplier(team1Score, team2Score)` (a logarithmic curve `1.0 + 0.25 * (ln(margin + 2) - ln(6)) / (ln(13) - ln(6))` clamped to `[0.75, 1.25]`) from `src/lib/matchmaking/index.ts`. Live `rateMatch` execution supersedes multiplicative margin scaling with the additive continuous point-share formulation `S*` (`POINT_SHARE_WEIGHT = 0.35`), which naturally handles close underdog losses without zeroing out or inverting winner deltas.

### Chronological Global Replay & Competitor Identity (<span class="arch-tag arch-tag--issue">#229</span>)

!!! warning "Hard Invariant: Ratings Belong Exclusively to `competitors` (#229)"
    `players`, `player_accounts`, and `guest_accounts` have **zero rating columns** (dropped in `migrations/202612230007_drop_rating_copies.sql`). Every registered account, cross-group guest profile, or unlinked single-group roster entry owns a row in `competitors` (`initial_rating`, `rating`, `rated_games_played`) referenced via `competitor_id`. Code must always group roster rows by `competitorKey(player)` (`src/lib/domain/competitor.ts:19-24`), **never** by `accountId ?? guestAccountId ?? id`.

```ts title="src/lib/domain/competitor.ts:7-24"
export const accountCompetitorId = (accountId: string) => `cmp_a_${accountId}`;
export const guestCompetitorId = (guestAccountId: string) => `cmp_g_${guestAccountId}`;
export const rosterCompetitorId = (playerId: string) => `cmp_p_${playerId}`;

export interface CompetitorOwner {
  readonly id: string;
  readonly competitorId?: string | null;
  readonly accountId?: string | null;
  readonly guestAccountId?: string | null;
}

/** The stored competitor, or the one the owner would get (records built without a store). */
export function competitorKey(player: CompetitorOwner): string {
  if (player.competitorId) return player.competitorId;
  if (player.accountId) return accountCompetitorId(player.accountId);
  if (player.guestAccountId) return guestCompetitorId(player.guestAccountId);
  return rosterCompetitorId(player.id);
}
```

Whenever a score is edited, a match is deleted or cancelled, an Open Play session is backdated, or a guest profile is merged into a player account ([Domain Services](domain-services.md)), incremental Elo updates become path-dependent and invalid. `calculateRatingReplay` (`src/lib/domain/rating-replay.ts:6-105`) reconstructs the entire rating timeline from scratch:

1. **Global Scope**: `replayRatings` loads **all** roster rows across every group (`includeInactive: true` so deactivated players still anchor historical matches they participated in) and **all** rated matches via `listReplayMatches()`.
2. **Competitor State Folding**: `entityStates` maps each unique `competitorKey(player)` to a single `{ rating: player.initialRating, ratedGamesPlayed: 0, lastMatchAt: null }` accumulator. If Alice belongs to three groups, her Tuesday night matches in Group A update the exact same `competitorKey` state that feeds her Thursday morning games in Group B.
3. **Total Chronological Ordering**: Completed `2v2` matches are sorted by `first.completedAt.getTime() - second.completedAt.getTime() || first.id.localeCompare(second.id)`, guaranteeing deterministic tie-breaking when two courts finish in the same millisecond.
4. **Atomic Delta Persistence**: `PostgresRatingRepository.replaceRatingState` (`src/lib/db/postgres-rating-repository.ts:206-280`) executes a single multi-CTE SQL statement that resolves `players.id -> players.competitor_id`, updates `competitors` only where `(rating, rated_games_played) IS DISTINCT FROM` the replay values, and reconciles per-match `match_players.rating_before` and `rating_after` snapshots (nulling out snapshots on cancelled matches within the target `groupId`).

```ts title="src/lib/domain/rating-replay.ts:6-41"
export function calculateRatingReplay(
  players: readonly PlayerRecord[],
  history: readonly ReplayMatch[],
) {
  const playerMap = new Map(players.map((player) => [player.id, player]));
  // Every roster row of one competitor shares a single rating state (#229).
  const keyOf = (playerId: string) => {
    const player = playerMap.get(playerId);
    return player ? competitorKey(player) : playerId;
  };

  const entityStates = new Map<string, { rating: number; ratedGamesPlayed: number; lastMatchAt: Date | null }>();
  for (const player of players) {
    const key = competitorKey(player);
    if (!entityStates.has(key)) {
      entityStates.set(key, {
        rating: player.initialRating,
        ratedGamesPlayed: 0,
        lastMatchAt: null,
      });
    }
  }

  const matches = history
    .filter((match) => match.status === "completed")
    .toSorted(
      (first, second) =>
        first.completedAt.getTime() - second.completedAt.getTime() ||
        first.id.localeCompare(second.id),
    );
  const snapshots = new Map<string, readonly RatingSnapshot[]>();

  for (const match of matches) {
    if (match.team1.length !== 2 || match.team2.length !== 2) {
      continue;
    }
    // ...
```

### DUPR Display Mapping & Skill Tiers

The UI never exposes raw Elo integers; `src/lib/domain/rating-display.ts` projects Elo onto the `2.000 – 8.000` DUPR scale with `400` Elo per `1.000` DUPR point:

```ts title="src/lib/domain/rating-display.ts:3-10, 120-128"
export const DUPR_BASE_ELO = 1000;
export const DUPR_BASE_RATING = 3.5;
export const ELO_PER_DUPR = 400;

export const DUPR_MIN = 2.0;
export const DUPR_MAX = 8.0;

export const DUPR_PRESETS = [2.0, 2.5, 3.0, 3.5, 4.0, 4.5] as const;
// ...
export function eloToDupr(elo: number): number {
  const raw = DUPR_BASE_RATING + (elo - DUPR_BASE_ELO) / ELO_PER_DUPR;
  return Math.min(DUPR_MAX, Math.max(DUPR_MIN, raw));
}

export function duprToElo(dupr: number): number {
  const clamped = Math.min(DUPR_MAX, Math.max(DUPR_MIN, dupr));
  return Math.round(DUPR_BASE_ELO + (clamped - DUPR_BASE_RATING) * ELO_PER_DUPR);
}
```

| Tier ID | Display Name | DUPR Range | Internal Elo Range | Onboarding Preset | Short Description |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `beginner` | Beginner | `2.000 - 2.499` | `<= 400 – 599` | `2.0` (`400`) | Learning rules, scoring & basic rallies |
| `advanced_beginner` | Advanced Beginner | `2.500 - 2.999` | `600 – 799` | `2.5` (`600`) | Sustaining short rallies & court basics |
| `intermediate` | Intermediate | `3.000 - 3.499` | `800 – 999` | `3.0` (`800`) | Consistent forehand & positioning |
| `advanced_intermediate` | Advanced Intermediate | `3.500 - 3.999` | `1000 – 1199` | `3.5` (`1000`) | Reliable third-shot drops & dinking |
| `competitive` | Competitive | `4.000 - 4.499` | `1200 – 1399` | `4.0` (`1200`) | Strong soft game, resets & strategy |
| `advanced_competitive` | Advanced Competitive | `4.500 - 4.999` | `1400 – 1599` | `4.5` (`1400`) | High consistency, spin & tournament pace |
| `expert` | Expert | `5.000 - 5.499` | `1600 – 1799` | — | Fast hands, deception & minimal errors |
| `professional` | Professional | `5.500 - 5.999` | `1800 – 1999` | — | Elite shotmaking & national-level play |
| `world_class` | World-Class Professional | `6.000 - 8.000` | `2000 – 2800+` | — | Tour-level pace, power & precision |

Session summary cards compute viewer deltas via `computeViewerRatingChange` (`src/lib/domain/rating-display.ts:169-227`), which sorts rated match entries by `(roundNumber, completedAtMs, courtNumber, matchId)` rather than trusting raw `matchPlayers` array order, and formats deltas through `formatSessionDuprDelta` (`round` before normalizing `-0` to `0` so IEEE-754 noise never displays `"-0.000"`).

### Operational Rating Maintenance Tooling (`scripts/maintenance/`)

When a player accidentally picks the wrong starting skill tier at signup (e.g., selecting `4.5` instead of `2.5`), simply editing their current rating would corrupt every opponent and partner who played with them since signup. `scripts/maintenance/` provides an audited, least-privilege operational workflow:

=== "Starting Rating Correction (`correct-rating.ts` & `service.ts`)"

    `npm run maintenance:correct-rating` never uses the application's `DATABASE_URL`. It connects with a personal operator role (`MAINTENANCE_TEST_DATABASE_URL` or `MAINTENANCE_PRODUCTION_DATABASE_URL` from `.env.maintenance.local`) and runs in two phases:

    1. **Read-Only Preview (default)**: Opens an `ISOLATION LEVEL REPEATABLE READ READ ONLY` transaction (`60s` timeout), verifies the operator role and singleton target registration, simulates changing the target account's `initialRating`, runs `calculateRatingReplay`, and prints a JSON impact report of every affected competitor across all groups.
    2. **Confirmed Apply (`--apply`)**: Requires `--expected-starting-rating` (optimistic concurrency check) plus `--confirm-production production:USERNAME` on production. Acquires `public.lock_rating_maintenance_history()`, re-verifies operator and target bindings after locking, updates `public.competitors.initial_rating`, calls `repository.replaceRatingState("", replay.players, replay.snapshots)`, and appends an immutable row to `public.rating_correction_audit`.

    ```ts title="scripts/maintenance/service.ts:21-36, 113-125"
    async function authorize(tx: postgres.Sql) {
      const rows = await tx<{ actor: string; authorized: boolean }[]>`
        select session_user::text as actor, exists (
          select 1 from public.rating_maintenance_operators o
          join pg_catalog.pg_roles r on r.rolname = o.database_role
          where o.database_role = session_user and r.rolcanlogin
            and not (r.rolsuper or r.rolcreaterole or r.rolcreatedb or r.rolreplication or r.rolbypassrls)
            and pg_has_role(r.oid, 'pickleball_rating_maintenance', 'MEMBER')
            and not exists (select 1 from pg_catalog.pg_roles elevated
              where elevated.rolname in ('neon_superuser', 'pg_read_all_data', 'pg_write_all_data')
                and pg_has_role(r.oid, elevated.oid, 'MEMBER'))
            and not exists (select 1 from pg_catalog.pg_database d
              where d.datname = current_database() and pg_has_role(r.oid, d.datdba, 'MEMBER'))
        ) as authorized`;
      if (!rows[0]?.authorized) throw new MaintenanceError("Maintenance login is not authorized. Use a registered personal maintenance login.");
      return rows[0].actor;
    }
    // ...
          if (request.apply) {
            // The competitor owns the rating (#229).
            await tx`update public.competitors set initial_rating = ${newElo} where id = ${account.competitor_id}`;
            await repository.replaceRatingState("", replay.players, replay.snapshots);
            // Accounts without roster memberships are absent from normal replay inputs.
            await tx`update public.competitors set rating = ${targetState?.rating ?? newElo},
              rated_games_played = ${targetState?.ratedGamesPlayed ?? 0} where id = ${account.competitor_id}`;
            await tx`insert into public.rating_correction_audit
              (id, environment, account_id, username, old_starting_elo, new_starting_elo, reason, report)
              values (${report.correctionId!}, ${request.environment}, ${account.id}, ${account.username},
                ${account.initial_rating}, ${newElo}, ${request.reason}, ${tx.json(report)})`;
          }
    ```

=== "Global Replay CLI (`run-global-replay.ts`)"

    `npm run maintenance:replay` (with optional `--dry-run`) rebuilds **both** ratings and pair chemistry across the entire database via `replayRatingsAndSynergies("", tx)` (`scripts/maintenance/run-global-replay.ts:102-168`). In `--dry-run` mode, it inspects post-replay deltas inside the open transaction (`players JOIN competitors`, `player_accounts JOIN competitors`, `player_synergy`) and throws a private `RollbackSentinel` error to force Postgres to roll back cleanly while still printing exact account-by-account Elo/DUPR diffs.

=== "Least-Privilege DB Provisioning (`provision.sql`)"

    Database owners provision two personal `NOLOGIN` operator roles granted `pickleball_rating_maintenance` and bind the database's environment/host identity in `rating_maintenance_target` (`scripts/maintenance/provision.sql:1-24`). Notice that `authorize()` explicitly **rejects** superusers, database owners, `neon_superuser`, and `rolbypassrls` logins so row-level security policies on `rating_correction_audit` and column-level `GRANT SELECT` restrictions on `player_accounts` (excluding `password_hash`) cannot be bypassed.

---

## 3. Synergy / Chemistry Engine (`src/lib/synergy/`)

While Elo tracks individual skill, the **Synergy Engine** (`src/lib/synergy/calculator.ts:1-141`) measures whether two **registered player accounts** perform better or worse *together* than their pre-match individual ratings predict.

### Mathematical Formulation

For each eligible rated doubles match, a duo's single-match residual `x` blends `90%` match-outcome surprise with `10%` normalized score-margin surprise:

1. **Outcome Residual**:
   ```text
   p        = clamp(expectedWinProbability, 0.01, 0.99)
   y        = 1.0 (if won) else 0.0
   residual = y - p
   ```
2. **Normalized Margin Residual** (when `ownScore + opponentScore > 0`):
   `EXPECTED_MARGIN_TABLE` (`src/lib/synergy/calculator.ts:20-32`) stores a 101-point precomputed simulation curve of expected normalized score margin `(s_own - s_opp) / (s_own + s_opp)` for games to `11` (win by `2`) at `p` in `[0.00, 1.00]` (step `0.01`), linearly interpolated by `getExpectedNormalizedMargin(p)` and scaled to unit variance via `MARGIN_SCALE = 1.824435`:
   ```text
   margin         = (ownScore - opponentScore) / (ownScore + opponentScore)
   marginResidual = 1.824435 * (margin - getExpectedNormalizedMargin(p))
   x              = 0.9 * residual + 0.1 * marginResidual
   ```
3. **Exponentially Decayed Sufficient Statistics & Kish Shrinkage**:
   Each pair row in `player_synergy` stores three running sufficient statistics (`weightSum`, `contributionSum`, `weightSqSum`) decayed with a **6-game half-life** (`LAMBDA = 2^(-1/6) ≈ 0.8909`, `LAMBDA_SQ = 2^(-2/6) ≈ 0.7937`). Rather than shrinking by raw `matchesPlayed` (which would over-trust stale streaks after weight decay), `updateSynergyState` computes **Kish's effective sample size** `neff` and shrinks toward `0` with `PRIOR = 12` games:
   ```text
   weightSum       = 1.0 + LAMBDA * prevWeightSum
   contributionSum = x   + LAMBDA * prevContributionSum
   weightSqSum     = 1.0 + LAMBDA_SQ * prevWeightSqSum

   neff            = (weightSum * weightSum) / weightSqSum
   weightedMean    = contributionSum / weightSum
   synergyScore    = clamp(-100, 100, round(100 * weightedMean * (neff / (neff + 12))))
   ```

!!! note "Shrinkage Behavior Against Lucky Early Streaks"
    Even if a brand-new duo upsets heavy favorites (`x ≈ +0.9`) in their very first game (`neff = 1`), Bayesian shrinkage `1 / (1 + 12) = 1/13` limits their initial chemistry index to `+7%` rather than `+90%`. Because `neff` asymptotes to `(1 + LAMBDA) / (1 - LAMBDA) ≈ 17.34` as `matchesPlayed -> infinity`, sustained recent overperformance smoothly climbs into the `+20%` to `+50%` band while remaining responsive if chemistry cools off.

```ts title="src/lib/synergy/calculator.ts:12-18, 49-105"
export const HALF_LIFE = 6;
export const LAMBDA = Math.pow(2, -1 / HALF_LIFE);
export const LAMBDA_SQ = Math.pow(2, -2 / HALF_LIFE);
export const PRIOR = 12;
export const MARGIN_SCALE = 1.824435;
export const RESULT_WEIGHT = 0.9;
export const MARGIN_WEIGHT = 0.1;

// ...

export function calculateMatchContribution(input: MatchContributionInput): number {
  const p = Math.max(0.01, Math.min(0.99, input.expectedWinProbability ?? 0.5));
  const y = input.won ? 1.0 : 0.0;
  const residual = y - p;

  if (
    input.ownScore !== null &&
    input.ownScore !== undefined &&
    input.opponentScore !== null &&
    input.opponentScore !== undefined &&
    input.ownScore + input.opponentScore > 0
  ) {
    const margin = (input.ownScore - input.opponentScore) / (input.ownScore + input.opponentScore);
    const expectedMargin = getExpectedNormalizedMargin(p);
    const marginResidual = MARGIN_SCALE * (margin - expectedMargin);
    return RESULT_WEIGHT * residual + MARGIN_WEIGHT * marginResidual;
  }

  return residual;
}

// ...

export function updateSynergyState(
  previous: Partial<SynergyState> | null | undefined,
  input: MatchContributionInput
): SynergyState & { synergyScore: number } {
  const x = calculateMatchContribution(input);
  const prevW = previous?.weightSum ?? 0;
  const prevC = previous?.contributionSum ?? 0;
  const prevV = previous?.weightSqSum ?? 0;

  const weightSum = 1.0 + LAMBDA * prevW;
  const contributionSum = x + LAMBDA * prevC;
  const weightSqSum = 1.0 + LAMBDA_SQ * prevV;
  const matchesPlayed = (previous?.matchesPlayed ?? 0) + 1;
  const wins = (previous?.wins ?? 0) + (input.won ? 1 : 0);

  const neff = (weightSum * weightSum) / weightSqSum;
  const weightedMean = contributionSum / weightSum;
  const synergyScore = Math.max(-100, Math.min(100, Math.round(100 * weightedMean * (neff / (neff + PRIOR)))));

  return {
    matchesPlayed,
    wins,
    weightSum,
    contributionSum,
    weightSqSum,
    synergyScore,
  };
}
```

### Lineup Status & Display Normalization (`lineup.ts` & `display.ts`)

Pair synergy is tracked across groups at the **account** level (`(account_id_1, account_id_2)` with `account_id_1 < account_id_2`). When rendering court cards, `buildCourtSynergies` (`src/lib/synergy/lineup.ts:27-44`) classifies each team into four explicit states:

- `"solo"`: `team.length !== 2` (singles or the solo side of a `2v1` court).
- `"guest_ineligible"`: Either player lacks a linked `accountId` (`hasGuest: true`).
- `"new_duo"`: Both players have accounts, but `matchesPlayed === 0` in `player_synergy`.
- `"calculated"`: Returns `{ score, matchesPlayed, status: "calculated" }`.

`toSynergyPercent` (`src/lib/synergy/display.ts:5-11`) normalizes legacy fractional rows (`-1 < raw < 1 && raw !== 0 -> Math.round(raw * 100)`) alongside current integer indices (`-100..100`), formatted with explicit `+` sign (`formatSynergyPercent(12) === "+12%"`).

### Incremental Updates vs. Locked Deterministic Replay

The app writes `player_synergy` one way: a full replay. An incremental append also exists on the repository, but no service calls it. Both are serialized by a transaction-scoped PostgreSQL advisory lock in `PostgresRatingRepository.lockSynergyState()` (`src/lib/db/postgres-rating-repository.ts:54-57`):

```sql
select pg_advisory_xact_lock(hashtextextended('pickleball:synergy-state', 0))
```

| Write Path | Entry Point | When Used | Why |
| :--- | :--- | :--- | :--- |
| **Incremental Append** | `repository.recordMatchesSynergy(pairResults)` (`postgres-rating-repository.ts:108-169`) | Not used by any service today. | `O(pairs in match)`: folds `updateSynergyState` onto the pair's stored `(weightSum, contributionSum, weightSqSum)` without scanning historical matches. |
| **Full Authoritative Replay** | `replayRatingsAndSynergies(groupId, tx)` (`src/lib/domain/synergy-replay.ts:57-62`) | Finished rounds, open play games, score edits, match cancellations/deletions, round undos, completed-session revisions, Open Play date changes/auto-close, and guest-to-account identity links. | Because exponential decay (`LAMBDA`) and pre-match `ratingBefore` expectations depend on chronological match order, editing or inserting a historical match invalidates downstream sufficient statistics. |

```ts title="src/lib/domain/synergy-replay.ts:8-62"
/** Rebuild each pair from authoritative matches, never from its previous aggregate. */
export function calculateSynergyReplay(
  players: readonly PlayerRecord[],
  history: readonly ReplayMatch[],
  snapshots: ReadonlyMap<string, readonly RatingSnapshot[]>,
): readonly PlayerSynergyRecord[] {
  const playerMap = new Map(players.map(player => [player.id, player]));
  const pairs = new Map<string, PlayerSynergyRecord>();
  const matches = history.filter(match => match.status === "completed" && match.synergyEligible)
    .toSorted((a, b) => a.completedAt.getTime() - b.completedAt.getTime() || a.id.localeCompare(b.id));
  for (const match of matches) {
    if (match.team1.length !== 2 || match.team2.length !== 2) continue;
    const ratings = new Map((snapshots.get(match.id) ?? []).map(snapshot => [snapshot.playerId, snapshot.ratingBefore]));
    const before = (id: string) => ratings.get(id);
    const [a, b, c, d] = [...match.team1, ...match.team2].map(before);
    // An eligible doubles game must also have a complete rating replay snapshot.
    if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
    const probability = expectedScore((a + b) / 2, (c + d) / 2);
    for (const [team, ownScore, opponentScore, expected] of [
      [match.team1, match.team1Score, match.team2Score, probability],
      [match.team2, match.team2Score, match.team1Score, 1 - probability],
    ] as const) {
      const first = playerMap.get(team[0])?.accountId;
      const second = playerMap.get(team[1])?.accountId;
      if (!first || !second || first === second) continue;
      const [accountId1, accountId2] = [first, second].sort();
      const key = JSON.stringify([accountId1, accountId2]);
      const state = updateSynergyState(pairs.get(key), { won: ownScore > opponentScore,
        expectedWinProbability: expected, ownScore, opponentScore });
      pairs.set(key, { accountId1, accountId2, ...state, updatedAt: match.completedAt });
    }
  }
  return [...pairs.values()];
}

// ...

export async function replayRatingsAndSynergies(groupId: string, repository: ReplayRepository): Promise<void> {
  await repository.lockSynergyState();
  const { players, history, replay } = await loadGlobalReplay(repository);
  await repository.replaceRatingState(groupId, replay.players, replay.snapshots);
  await repository.replaceSynergyState(calculateSynergyReplay(players, history, replay.snapshots));
}
```

!!! info "Two Subtle Architectural Details in `calculateSynergyReplay`"
    1. **Arithmetic Mean Expectation Baseline**: Notice line 24 computes `expectedScore((a + b) / 2, (c + d) / 2)` rather than `teamRating`'s `0.65 / 0.35` weak-link weighting. Chemistry measures whether two partners outperform or underperform their equal-weight average skill baseline together.
    2. **Eligibility & Lock Ordering**: `listReplayMatches` marks a match `synergyEligible` only once its parent round is `'completed'` or its session is `'open_play'` (`src/lib/db/postgres-rating-repository.ts:178`). Callers in `SessionService`, `OpenPlayService`, and `GuestIdentityService` acquire `await tx.lockSynergyState()` **at the start of their transaction** (before mutating `matches` or `players`) and invoke `replayRatingsAndSynergies` **at the end**, enforcing a global lock order that prevents deadlocks and guarantees `replaceSynergyState` (<span class="arch-tag arch-tag--issue">#223</span>) writes only changed pair rows via `IS DISTINCT FROM`.
