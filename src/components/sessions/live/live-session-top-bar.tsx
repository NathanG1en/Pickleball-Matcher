"use client";

import { BackButton } from "@/components/ui/back-button";
import { GearIcon } from "@/components/ui/icons";
import { SessionOptionsMenu } from "@/components/sessions/session-options-menu";

/**
 * Back link and the session's controls: on a completed session the organizer's options menu;
 * on a live one Session Settings for everyone, and the organizer's round options.
 */
export function LiveSessionTopBar({
  groupId,
  sessionId,
  sessionName,
  sessionDate,
  isFromProfile,
  isCompletedSession,
  canManage,
  latestRoundNumber,
  onRenamed,
  onOpenSettings,
  onUndoLatestRound,
  onEditLineup,
  onEndSession,
  onShareSession,
  onExportResults,
}: {
  groupId: string;
  sessionId: string;
  sessionName: string | null;
  sessionDate: Date;
  isFromProfile: boolean;
  isCompletedSession: boolean;
  canManage: boolean;
  latestRoundNumber?: number;
  onRenamed: (newName: string) => void;
  onOpenSettings: () => void;
  onUndoLatestRound?: () => void;
  onEditLineup?: () => void;
  onEndSession: () => void;
  onShareSession: () => void;
  onExportResults: () => void;
}) {
  const redirectTo = isFromProfile ? "/players" : `/g/${groupId}`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <BackButton
        href={isFromProfile ? "/players" : `/g/${groupId}`}
        label={isFromProfile ? "Profile" : "Group"}
        ariaLabel={isFromProfile ? "Go back to profile" : "Go back"}
        title={isFromProfile ? "Back to Profile" : "Back to Group"}
      />
      {isCompletedSession ? (
        canManage ? (
          <div className="shrink-0">
            <SessionOptionsMenu
              groupId={groupId}
              sessionId={sessionId}
              sessionName={sessionName}
              sessionDate={sessionDate}
              redirectTo={redirectTo}
              onRenamed={onRenamed}
            />
          </div>
        ) : null
      ) : (
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Session Settings"
            className="inline-flex items-center gap-1.5 min-h-11 py-2 px-3 rounded-xl bg-white border-2 border-black font-black text-sm leading-tight text-black shadow-[2px_2px_0px_0px_#000] hover:bg-accent active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer"
          >
            <GearIcon className="h-4 w-4 shrink-0" />
            <span>
              <span className="sm:hidden">Settings</span>
              <span className="hidden sm:inline">Session Settings</span>
            </span>
          </button>
          {canManage && (
            <SessionOptionsMenu
              groupId={groupId}
              sessionId={sessionId}
              sessionName={sessionName}
              sessionDate={sessionDate}
              redirectTo={redirectTo}
              onRenamed={onRenamed}
              onUndoLatestRound={onUndoLatestRound}
              onEditLineup={onEditLineup}
              onEndSession={onEndSession}
              onShareSession={onShareSession}
              onExportResults={onExportResults}
              latestRoundNumber={latestRoundNumber}
            />
          )}
        </div>
      )}
    </div>
  );
}
