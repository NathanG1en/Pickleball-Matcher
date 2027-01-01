"use client";

import { BackButton } from "@/components/ui/back-button";
import { SessionOptionsMenu } from "@/components/sessions/session-options-menu";
import type { SessionRecord } from "@/lib/domain/types";

/** Back link, Leave Session for a checked-in player, and the organizer's options menu. */
export function OpenPlayTopBar({
  groupId,
  sessionId,
  sessionName,
  sessionDate,
  isFromProfile,
  showLeave,
  showOptions,
  onLeave,
  onEndSession,
  onImportPlayers,
  onRenamed,
  onDateUpdated,
}: {
  groupId: string;
  sessionId: string;
  sessionName: string | null;
  sessionDate: Date;
  isFromProfile: boolean;
  showLeave: boolean;
  showOptions: boolean;
  onLeave: () => void;
  onEndSession?: () => void;
  onImportPlayers: () => void;
  onRenamed: (newName: string) => void;
  onDateUpdated: (updated: SessionRecord) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
      <BackButton
        href={isFromProfile ? "/players" : `/g/${groupId}`}
        label={isFromProfile ? "Profile" : "Group"}
        ariaLabel={isFromProfile ? "Go back to profile" : "Go back"}
        title={isFromProfile ? "Back to Profile" : "Back to Group"}
      />
      {showLeave || showOptions ? (
        <div className="flex items-center gap-2 shrink-0">
          {showLeave && (
            <button
              type="button"
              onClick={onLeave}
              data-testid="leave-open-play-button"
              className="inline-flex min-h-11 py-2 shrink-0 items-center justify-center rounded-xl border-2 border-black bg-warning hover:bg-yellow-400 px-3.5 text-sm font-bold leading-tight text-center text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
            >
              Leave Session
            </button>
          )}
          {showOptions && (
            <SessionOptionsMenu
              groupId={groupId}
              sessionId={sessionId}
              sessionName={sessionName}
              sessionDate={sessionDate}
              sessionType="open_play"
              redirectTo={isFromProfile ? "/players" : `/g/${groupId}`}
              onEndSession={onEndSession}
              onImportPlayers={onImportPlayers}
              onRenamed={onRenamed}
              onDateUpdated={onDateUpdated}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
