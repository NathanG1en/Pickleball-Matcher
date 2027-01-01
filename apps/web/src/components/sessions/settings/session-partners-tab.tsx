"use client";

import React from "react";
import { StayTogetherEditor } from "@/components/attendance/stay-together-editor";
import { PartnerRequests } from "@/components/sessions/partner-requests";
import type { AttendanceRecord, PartnerRequestRecord, PlayerRecord, SessionRecord } from "@/lib/domain/types";
import type { StayTogetherPair } from "@/lib/matchmaking/types";

export interface SessionPartnersTabProps {
  readonly groupId: string;
  readonly session: SessionRecord;
  readonly players: readonly PlayerRecord[];
  readonly attendance: readonly AttendanceRecord[];
  readonly currentViewerPlayerId: string | null;
  readonly canManage: boolean;
  readonly partnerRequests: readonly PartnerRequestRecord[];
  readonly isPending: boolean;
  readonly isActionPending: boolean;
  readonly onSavePairs: (pairs: readonly StayTogetherPair[]) => Promise<void>;
  readonly onBusyChange: (busy: boolean) => void;
  readonly onSessionUpdated: (session: SessionRecord) => Promise<void>;
}

/** The Partners tab: stay-together pairs and partner requests. */
export function SessionPartnersTab({
  groupId,
  session,
  players,
  attendance,
  currentViewerPlayerId,
  canManage,
  partnerRequests,
  isPending,
  isActionPending,
  onSavePairs,
  onBusyChange,
  onSessionUpdated,
}: SessionPartnersTabProps) {
  return (
    <div
      role="tabpanel"
      id="tabpanel-partners"
      aria-labelledby="tab-partners"
      className="space-y-5"
    >
      {Boolean(session.status === "active" || (session.stayTogetherPairs?.length ?? 0) > 0) && (
        <StayTogetherEditor
          players={players}
          pairs={session.stayTogetherPairs ?? []}
          eligibleIds={attendance.filter(a => a.leftRound === null && players.some(p => p.id === a.playerId && p.active)).map(a => a.playerId)}
          onChange={canManage && session.status === "active" ? onSavePairs : undefined}
          disabled={isPending}
          pending={isActionPending}
          flat={true}
        />
      )}
      <PartnerRequests
        groupId={groupId}
        session={session}
        players={players}
        presentPlayerIds={attendance.filter(a => a.leftRound === null && a.joinedRound <= session.currentRoundNumber + 1 && players.some(p => p.id === a.playerId && p.active)).map(a => a.playerId)}
        currentViewerPlayerId={currentViewerPlayerId}
        canManage={canManage}
        initialRequests={partnerRequests}
        disabled={isPending}
        onBusyChange={onBusyChange}
        onSessionUpdated={onSessionUpdated}
      />
    </div>
  );
}
