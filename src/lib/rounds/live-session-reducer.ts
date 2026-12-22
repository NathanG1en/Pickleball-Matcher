import type {
  AttendanceRecord,
  MatchPlayerRecord,
  MatchRecord,
  RoundProposal,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";
import {
  addPickupMatch,
  addSitOut,
  cancelMatch,
  clampAttendanceToRound,
  completeRound,
  draftsAfterServerUpdate,
  optimisticNextRound,
  reconcileServerRounds,
  recordScores,
  removeRound,
  replaceAdvancedRounds,
  updateAttendance,
  updateSitsForAttendance,
  withDraftScore,
  withoutDrafts,
  type RecordedScore,
  type ScoreDraftMap,
} from "@/lib/rounds/round-updates";

/**
 * The live session screen's round lifecycle as one reducer (#233): the session, its rounds,
 * attendance, the lineup proposed for the next round, and the scores typed but not yet saved.
 *
 * Every change the screen makes is one event below. Values the screen read when the user acted
 * (the session as it was, the round in progress) travel in the event; anything that must build on
 * the latest state is read from it here. Optimistic events are followed by the server's answer, or
 * by `restored` with the snapshot taken before.
 */
export interface LiveSessionState {
  readonly session: SessionRecord;
  readonly rounds: readonly StartedRoundRecord[];
  readonly attendance: readonly AttendanceRecord[];
  /** A lineup this screen generated or kept; null falls back to the server's proposal. */
  readonly proposal: RoundProposal | null;
  readonly drafts: ScoreDraftMap;
}

export type LiveSessionEvent =
  // The server's copy arrived (a revalidated page). Rounds keep matches still being written here.
  | { readonly type: "serverSessionArrived"; readonly session: SessionRecord }
  | { readonly type: "serverProposalArrived" }
  | { readonly type: "serverAttendanceArrived"; readonly attendance: readonly AttendanceRecord[] }
  | {
      readonly type: "serverRoundsArrived";
      readonly previous: readonly StartedRoundRecord[];
      readonly rounds: readonly StartedRoundRecord[];
      readonly savingMatchIds: ReadonlySet<string>;
    }
  // Whole values the screen already holds: a write's result, or a snapshot taken before an optimistic change.
  | { readonly type: "sessionReplaced"; readonly session: SessionRecord }
  | { readonly type: "proposalReplaced"; readonly proposal: RoundProposal | null }
  | {
      readonly type: "restored";
      readonly rounds?: readonly StartedRoundRecord[];
      readonly session?: SessionRecord;
      readonly drafts?: ScoreDraftMap;
    }
  // Scores.
  | { readonly type: "draftChanged"; readonly match: { readonly id: string; readonly team1Score: number | null; readonly team2Score: number | null }; readonly team: "team1" | "team2"; readonly value: string }
  | { readonly type: "draftsRestored"; readonly drafts: ScoreDraftMap }
  | { readonly type: "draftsCleared" }
  /** `now` stamps completion times (see recordScores); `clearDrafts` drops those matches' drafts. */
  | { readonly type: "scoresRecorded"; readonly scores: readonly RecordedScore[]; readonly now: Date; readonly clearDrafts: boolean }
  | { readonly type: "matchCancelled"; readonly matchId: string; readonly clearDraft: boolean }
  | {
      readonly type: "pickupMatchAdded";
      readonly match: MatchRecord;
      readonly matchPlayers: readonly MatchPlayerRecord[];
      readonly sessionId: string;
      readonly now: Date;
    }
  // Rounds.
  | { readonly type: "roundStarted"; readonly roundNumber: number }
  /** The latest round finished without saving scores; `proposal` (if any) becomes the next lineup. */
  | { readonly type: "roundCompleted"; readonly roundId: string; readonly completedAt: Date | null; readonly proposal: RoundProposal | null }
  /** Scores saved and the round finished, then the next lineup is shown for review before it starts. */
  | {
      readonly type: "advancedForReview";
      readonly latest: StartedRoundRecord;
      readonly scores: readonly RecordedScore[];
      readonly proposal: RoundProposal | null;
    }
  /** Scores saved, the round finished and the next one shown as started, before the server answers. */
  | {
      readonly type: "advancedOptimistically";
      readonly latest: StartedRoundRecord;
      readonly scores: readonly RecordedScore[];
      readonly proposal: RoundProposal;
      readonly sessionId: string;
    }
  | {
      readonly type: "advancedOnServer";
      readonly latest: StartedRoundRecord;
      readonly completedRound: StartedRoundRecord["round"];
      readonly startedRound: StartedRoundRecord;
      readonly scores: readonly RecordedScore[];
    }
  /** The latest round undone or sent back to setup, with the lineup to show instead. */
  | {
      readonly type: "roundRemoved";
      readonly roundId: string;
      readonly proposal: RoundProposal | null;
      readonly nextRound: number;
      readonly clearDrafts: boolean;
    }
  // The session.
  | { readonly type: "courtsChanged"; readonly courtCount: number; readonly courtPlayerCounts: readonly (2 | 3 | 4)[] }
  | { readonly type: "sessionEnded"; readonly endedAt: Date }
  // Attendance.
  /** Someone marked present or leaving; `inProgressRoundId` is the round they sit out or rejoin. */
  | {
      readonly type: "attendanceChanged";
      readonly playerId: string;
      readonly wasPresent: boolean;
      readonly existingRecord: AttendanceRecord | undefined;
      readonly inProgressRoundId: string | null;
      readonly sessionId: string;
      readonly currentRoundNumber: number;
    }
  | { readonly type: "ownAttendanceChanged"; readonly playerId: string | null; readonly leftRound: number | null }
  | {
      readonly type: "guestJoined";
      readonly playerId: string;
      readonly inProgressRoundId: string | null;
      readonly sessionId: string;
      readonly currentRoundNumber: number;
    };

const advanced = (session: SessionRecord, roundNumber: number): SessionRecord => ({
  ...session,
  currentRoundNumber: roundNumber,
  version: session.version + 1,
});

export function liveSessionReducer(state: LiveSessionState, event: LiveSessionEvent): LiveSessionState {
  switch (event.type) {
    case "serverSessionArrived":
      return { ...state, session: event.session };
    case "serverProposalArrived":
      return { ...state, proposal: null };
    case "serverAttendanceArrived":
      return { ...state, attendance: event.attendance };
    case "serverRoundsArrived":
      return {
        ...state,
        drafts: draftsAfterServerUpdate(state.drafts, event.previous, event.rounds),
        rounds: reconcileServerRounds(event.rounds, state.rounds, event.savingMatchIds),
      };

    case "sessionReplaced":
      return { ...state, session: event.session };
    case "proposalReplaced":
      return { ...state, proposal: event.proposal };
    case "restored":
      return {
        ...state,
        ...(event.rounds ? { rounds: event.rounds } : {}),
        ...(event.session ? { session: event.session } : {}),
        ...(event.drafts ? { drafts: event.drafts } : {}),
      };

    case "draftChanged":
      return { ...state, drafts: withDraftScore(state.drafts, event.match, event.team, event.value) };
    case "draftsRestored":
      return { ...state, drafts: { ...event.drafts, ...state.drafts } };
    case "draftsCleared":
      return { ...state, drafts: {} };
    case "scoresRecorded":
      return {
        ...state,
        rounds: recordScores(state.rounds, event.scores, event.now),
        drafts: event.clearDrafts ? withoutDrafts(state.drafts, event.scores.map((s) => s.matchId)) : state.drafts,
      };
    case "matchCancelled":
      return {
        ...state,
        rounds: cancelMatch(state.rounds, event.matchId),
        drafts: event.clearDraft ? withoutDrafts(state.drafts, [event.matchId]) : state.drafts,
      };
    case "pickupMatchAdded": {
      const next = addPickupMatch(state.rounds, event.match, event.matchPlayers, event.sessionId, event.now);
      return {
        ...state,
        rounds: next.rounds,
        session: next.addedRound ? advanced(state.session, Math.max(state.session.currentRoundNumber, 1)) : state.session,
      };
    }

    case "roundStarted":
      return { ...state, proposal: null, session: advanced(state.session, event.roundNumber) };
    case "roundCompleted":
      return {
        ...state,
        proposal: event.proposal ?? state.proposal,
        rounds: completeRound(state.rounds, event.roundId, event.completedAt),
      };
    case "advancedForReview":
      return {
        ...state,
        rounds: completeRound(recordScores(state.rounds, event.scores), event.latest.round.id, event.latest.round.startedAt),
        proposal: event.proposal ?? state.proposal,
        drafts: {},
      };
    case "advancedOptimistically":
      return {
        ...state,
        rounds: [
          ...completeRound(recordScores(state.rounds, event.scores), event.latest.round.id, event.latest.round.startedAt),
          optimisticNextRound(event.proposal, event.sessionId, event.latest),
        ],
        session: advanced(state.session, event.latest.round.roundNumber + 1),
        drafts: {},
      };
    case "advancedOnServer":
      return {
        ...state,
        rounds: replaceAdvancedRounds(state.rounds, event.latest, event.completedRound, event.startedRound, event.scores),
        session: advanced(state.session, event.startedRound.round.roundNumber),
      };
    case "roundRemoved":
      return {
        ...state,
        proposal: event.proposal,
        rounds: removeRound(state.rounds, event.roundId),
        attendance: clampAttendanceToRound(state.attendance, event.nextRound),
        session: advanced(state.session, Math.max(0, state.session.currentRoundNumber - 1)),
        drafts: event.clearDrafts ? {} : state.drafts,
      };

    case "courtsChanged":
      return { ...state, session: { ...state.session, courtCount: event.courtCount, courtPlayerCounts: event.courtPlayerCounts } };
    case "sessionEnded":
      return { ...state, session: { ...state.session, status: "completed", endedAt: event.endedAt }, drafts: {} };

    case "attendanceChanged":
      return {
        ...state,
        rounds: event.inProgressRoundId
          ? updateSitsForAttendance(state.rounds, event.inProgressRoundId, event.playerId, event.wasPresent, event.existingRecord)
          : state.rounds,
        attendance: updateAttendance(state.attendance, event.sessionId, event.playerId, event.wasPresent, event.currentRoundNumber),
      };
    case "ownAttendanceChanged":
      return {
        ...state,
        attendance: state.attendance.map((record) =>
          record.playerId === event.playerId ? { ...record, leftRound: event.leftRound } : record,
        ),
      };
    case "guestJoined":
      return {
        ...state,
        rounds: event.inProgressRoundId ? addSitOut(state.rounds, event.inProgressRoundId, event.playerId) : state.rounds,
        attendance: [
          ...state.attendance,
          { sessionId: event.sessionId, playerId: event.playerId, joinedRound: event.currentRoundNumber + 1, leftRound: null },
        ],
      };
  }
}
