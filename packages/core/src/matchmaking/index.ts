export { DEFAULT_MATCHMAKING_CONFIG } from "./config";
export { generateRound } from "./generate-round";
export { pairKey } from "./pairs";
export {
  BASE_MARGIN,
  BLOWOUT_MARGIN,
  INACTIVITY_GRACE_DAYS,
  INACTIVITY_SCALE_DAYS,
  K_DECAY_RATE,
  K_MAX,
  K_MIN,
  MAX_MARGIN_MULTIPLIER,
  MIN_MARGIN_MULTIPLIER,
  expectedScore,
  kFactor,
  rateMatch,
  scoreMarginMultiplier,
  teamRating,
} from "./rating";
export type {
  GenerateRoundInput,
  GeneratedRound,
  GenerationResult,
  MatchmakingConfig,
  MatchmakingPlayer,
  PairHistory,
  PlayerRatingUpdate,
  RatedMatchInput,
} from "./types";
