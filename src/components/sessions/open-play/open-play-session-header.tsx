import React from "react";

import { ClientDate } from "@/components/ui/client-date-time";
import { RellyMascot } from "@/components/ui/relly-mascot";
import { SessionNameEditor } from "@/components/sessions/session-name-editor";
import {
  PersonalSessionSummaryCard,
  SessionGroupBadge,
  SessionTimeRange,
  type ViewerRatingChangeSummary,
  type ViewerSessionStatsSummary,
  type ViewerTimeRangeSummary,
} from "@/components/sessions/session-summary-parts";

export interface OpenPlaySessionHeaderProps {
  readonly isSessionActive: boolean;
  readonly groupId: string;
  readonly sessionId: string;
  readonly groupName?: string;
  readonly initialSessionName: string;
  readonly sessionName: string | null;
  readonly canEditName: boolean;
  readonly startedAt: Date;
  readonly endedAt: Date | null;
  readonly durationFormatted: string | null;
  readonly gameCount: number;
  readonly playerCount: number;
  readonly viewerSessionStats: ViewerSessionStatsSummary | null;
  readonly viewerRatingChange: ViewerRatingChangeSummary | null;
  readonly viewerTimeRange: ViewerTimeRangeSummary | null;
  readonly error: string | null;
  readonly onRenamed: (name: string) => void;
}

/** The finished session's summary, or the live session's header card. */
export function OpenPlaySessionHeader({
  isSessionActive,
  groupId,
  sessionId,
  groupName,
  initialSessionName,
  sessionName,
  canEditName,
  startedAt,
  endedAt,
  durationFormatted,
  gameCount,
  playerCount,
  viewerSessionStats,
  viewerRatingChange,
  viewerTimeRange,
  error,
  onRenamed,
}: OpenPlaySessionHeaderProps) {
  return (
    <>
      {!isSessionActive ? (
        <div className="space-y-6" data-testid="completed-session-full-view">
          <header className={`min-w-0 space-y-1.5 ${!viewerSessionStats ? "pr-24" : ""}`.trim()}>
            {groupName && <SessionGroupBadge groupName={groupName} />}
            <SessionNameEditor
              groupId={groupId}
              sessionId={sessionId}
              initialName={initialSessionName}
              canEdit={canEditName}
              headingTag="h1"
              className="font-display text-3xl sm:text-4xl font-black uppercase text-black tracking-tight leading-none"
              onRenamed={onRenamed}
            />
            {sessionName && (
              <p className="text-sm font-bold text-neutral-800">
                <ClientDate
                  date={startedAt}
                  options={{
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  }}
                />
              </p>
            )}
            <SessionTimeRange
              startedAt={startedAt}
              endedAt={endedAt}
              durationFormatted={durationFormatted}
            />
          </header>

          {/* Quick Stats Grid */}
          <div className="relative">
            {!viewerSessionStats && (
              <RellyMascot
                pose="peek"
                size="sm"
                hideExclamation
                playbackMode="hover"
                className="absolute -top-[64px] right-4 z-10"
              />
            )}
            <div
              data-testid="open-play-summary-stats"
              className={`grid ${durationFormatted ? "grid-cols-3" : "grid-cols-2"} rounded-2xl border-2 border-black bg-white divide-x-2 divide-black/10 overflow-hidden text-center py-3`}
            >
              {durationFormatted && (
                <div className="px-2" data-testid="open-play-summary-duration">
                  <span className="font-display text-xl sm:text-2xl font-black text-black block leading-none">
                    {durationFormatted}
                  </span>
                  <span className="text-[11px] sm:text-xs font-bold text-neutral-500 uppercase tracking-wider mt-1 block">
                    Duration
                  </span>
                </div>
              )}
              <div className="px-2">
                <span className="font-display text-xl sm:text-2xl font-black text-black block leading-none">
                  {gameCount}
                </span>
                <span className="text-[11px] sm:text-xs font-bold text-neutral-500 uppercase tracking-wider mt-1 block">
                  {gameCount === 1 ? "Game" : "Games"}
                </span>
              </div>
              <div className="px-2">
                <span className="font-display text-xl sm:text-2xl font-black text-black block leading-none">
                  {playerCount}
                </span>
                <span className="text-[11px] sm:text-xs font-bold text-neutral-500 uppercase tracking-wider mt-1 block">
                  {playerCount === 1 ? "Player" : "Players"}
                </span>
              </div>
            </div>
          </div>

          {/* Personal Session View (when a player is signed in) */}
          {viewerSessionStats && (
            <PersonalSessionSummaryCard
              stats={viewerSessionStats}
              ratingChange={viewerRatingChange}
              timeRange={viewerTimeRange}
            />
          )}

          {error && (
            <div role="alert" className="p-3 bg-red-100 border-2 border-red-500 rounded-xl text-red-700 text-xs font-bold">
              {error}
            </div>
          )}
        </div>
      ) : (
        <header className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <SessionNameEditor
                groupId={groupId}
                sessionId={sessionId}
                initialName={initialSessionName}
                canEdit={canEditName}
                headingTag="h1"
                className="font-display text-2xl sm:text-3xl font-black uppercase text-black"
                onRenamed={onRenamed}
              />
              <p className="text-xs font-bold text-neutral-600">
                {groupName ?? "Group"}
                {sessionName ? (
                  <>
                    {" · Started "}
                    <ClientDate date={startedAt} />
                  </>
                ) : null}
                {" · Auto-ends after 4 hrs of inactivity"}
              </p>
            </div>
          </div>

          {error && (
            <div role="alert" className="p-3 bg-red-100 border-2 border-red-500 rounded-xl text-red-700 text-xs font-bold">
              {error}
            </div>
          )}
        </header>
      )}
    </>
  );
}
