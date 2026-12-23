/** Domain types (#290, re-exported from types.ts): Sessions, attendance, rounds, games and partner requests */
import type { StayTogetherPair, GeneratedRound, ScoreBreakdown } from "@/lib/matchmaking/types";
import type { PlayerRecord } from "./group-types";

export type SessionType = "regular" | "open_play";

export interface SessionRecord {
  readonly stayTogetherPairs?: readonly StayTogetherPair[];
  readonly id: string;
  readonly groupId: string;
  readonly courtCount: number;
  readonly courtPlayerCounts?: readonly (2 | 3 | 4)[];
  status: "active" | "completed";
  currentRoundNumber: number;
  readonly startedAt: Date;
  endedAt: Date | null;
  version: number;
  type?: SessionType;
  name?: string | null;
  /**
   * Open play only (#230): when the session was last set up on the clock, created or moved
   * to a new date while active. It counts as activity for the inactivity close. Left out
   * when not set.
   */
  recordedAt?: Date | null;
}

export interface PartnerRequestView {
  readonly session: SessionRecord;
  readonly requests: readonly PartnerRequestRecord[];
  readonly players: readonly { id: string; name: string }[];
  readonly presentPlayerIds: readonly string[];
}

export type PartnerRequestStatus = "pending" | "approved" | "declined" | "cancelled";

export interface PartnerRequestRecord {
  readonly id: string;
  readonly sessionId: string;
  readonly requesterPlayerId: string;
  readonly partnerPlayerId: string;
  readonly status: PartnerRequestStatus;
  readonly createdAt: Date;
  readonly resolvedAt: Date | null;
  readonly version: number;
}

export interface AttendanceRecord {
  readonly sessionId: string;
  readonly playerId: string;
  joinedRound: number;
  leftRound: number | null;
  joinedAt?: Date | null;
  leftAt?: Date | null;
}

export interface RoundRecord {
  readonly id: string;
  readonly sessionId: string;
  readonly roundNumber: number;
  status: "started" | "completed" | "cancelled";
  readonly seed: number;
  readonly scoreBreakdown: ScoreBreakdown;
  readonly createdAt: Date;
  readonly startedAt: Date;
  completedAt: Date | null;
  version: number;
}

/** Fresh completion input; resolved matches and unrelated round history are omitted. */
export interface RoundCompletionContext {
  readonly round: RoundRecord;
  readonly pendingMatches: readonly { readonly match: MatchRecord; readonly playerCount: number }[];
}

export interface MatchRecord {
  readonly id: string;
  readonly roundId: string;
  readonly courtNumber: number;
  readonly rated?: boolean;
  status: "pending" | "completed" | "cancelled";
  team1Score: number | null;
  team2Score: number | null;
  completedAt: Date | null;
  version: number;
}

/** A game's own fields, wherever it is filed. */
export type GameFields = Omit<MatchRecord, "roundId">;

/** An open play game (#230): filed against its session, not a round. */
export interface SessionGameRecord extends GameFields {
  readonly sessionId: string;
}

/**
 * Games shown together, with the round they were played in if they have one. A
 * StartedRoundRecord fits; open play's games form one group with no round (#230).
 */
export interface GameGroup {
  readonly round?: Pick<RoundRecord, "status" | "roundNumber">;
  readonly matches: readonly GameFields[];
  readonly matchPlayers: readonly MatchPlayerRecord[];
}

/** An open play game with who played on each side. */
export interface SessionGame {
  readonly game: SessionGameRecord;
  readonly matchPlayers: readonly MatchPlayerRecord[];
}

export interface MatchPlayerRecord {
  readonly matchId: string;
  readonly playerId: string;
  readonly team: 1 | 2;
  ratingBefore: number | null;
  ratingAfter: number | null;
}

/** Context needed to validate and save a batch without per-match parent reads. */
export interface MatchResultContext {
  readonly match: MatchRecord;
  readonly groupId: string;
  readonly sessionId: string;
  readonly roundStatus: RoundRecord["status"];
  readonly sessionStatus: SessionRecord["status"];
}

export interface RoundSitRecord {
  readonly roundId: string;
  readonly playerId: string;
}

export interface StartedRoundRecord {
  readonly round: RoundRecord;
  readonly matches: readonly MatchRecord[];
  readonly matchPlayers: readonly MatchPlayerRecord[];
  readonly sits: readonly RoundSitRecord[];
}

export type RoundProposal = GeneratedRound;

/** Server-loaded inputs for read-only proposal calculation within one request. */
export interface RoundProposalSnapshot {
  readonly session: SessionRecord;
  readonly players: readonly PlayerRecord[];
  readonly attendance: readonly AttendanceRecord[];
  readonly rounds: readonly StartedRoundRecord[];
}

export interface SessionServiceDependencies {
  now(): Date;
  nextId(kind: "session" | "round" | "match"): string;
  nextSeed(): number;
}

export interface StartSessionInput {
  readonly stayTogetherPairs?: readonly StayTogetherPair[];
  readonly groupId: string;
  readonly courtCount: number;
  readonly playerIds: readonly string[];
  readonly courtPlayerCounts?: readonly (2 | 3 | 4)[];
}

export interface ChangeAttendanceInput {
  readonly sessionId: string;
  readonly playerId: string;
  readonly present: boolean;
}

export interface UpdateCourtConfigInput {
  readonly sessionId: string;
  readonly courtCount: number;
  readonly courtPlayerCounts?: readonly (2 | 3 | 4)[];
}

export interface RecordResultInput {
  readonly matchId: string;
  readonly team1Score: number;
  readonly team2Score: number;
  readonly matchVersion?: number;
}

export interface BatchRecordResultInput extends RecordResultInput {
  readonly matchVersion?: number;
}

/** The slice of a started round that the live-session fingerprint reads (#234). */
export interface LiveStampRound {
  readonly round: Pick<RoundRecord, "id" | "status">;
  readonly matches: readonly Pick<MatchRecord, "id" | "courtNumber" | "status" | "team1Score" | "team2Score">[];
}

/**
 * The fields of an open play session's games the sync poll reads (#234, #230): what its
 * stamp and the inactivity check use. A list of SessionGame satisfies it.
 */
export interface OpenPlaySyncGame {
  readonly game: Pick<SessionGameRecord, "id" | "courtNumber" | "status" | "team1Score" | "team2Score" | "completedAt">;
  readonly matchPlayers: readonly Pick<MatchPlayerRecord, "matchId" | "team" | "playerId">[];
}
