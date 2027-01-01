/** Domain types (#290, re-exported from types.ts): Read-only history and recap queries across sessions */
import type { SessionType } from "./play-types";

export interface PlayerSessionHistoryRecord {
  readonly sessionId: string;
  readonly groupId: string;
  readonly groupName: string;
  readonly startedAt: Date;
  readonly wins: number;
  readonly losses: number;
  readonly rating: number;
  readonly type?: SessionType;
  readonly sessionName?: string | null;
}

export interface PlayerRecapParticipant {
  readonly playerId: string;
  readonly accountId: string | null;
  readonly name: string;
  readonly username: string | null;
  readonly avatarColor: string | null;
  readonly avatarIcon: string | null;
  readonly team: 1 | 2;
  readonly ratingBefore: number | null;
  readonly ratingAfter: number | null;
}

export interface PlayerRecapMatch {
  readonly matchId: string;
  readonly sessionId: string;
  readonly groupId: string;
  readonly groupName: string;
  readonly completedAt: Date;
  readonly rated: boolean;
  readonly playerTeam: 1 | 2;
  readonly team1Score: number;
  readonly team2Score: number;
  readonly ratingBefore: number | null;
  readonly ratingAfter: number | null;
  readonly participants: readonly PlayerRecapParticipant[];
}

export interface GroupRecapMatch {
  readonly matchId: string;
  readonly groupId: string;
  readonly completedAt: Date;
  readonly rated: boolean;
  readonly team1Score: number;
  readonly team2Score: number;
  readonly participants: readonly PlayerRecapParticipant[];
}
