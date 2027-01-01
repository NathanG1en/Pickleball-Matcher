"use client";

import React, { useState } from "react";
import { ActivityCalendar, ActivityViewTabs } from "@/components/ui/activity-calendar";
import { DividedList, DividedListRow } from "@/components/ui/divided-list";
import { ShowMoreToggle } from "@/components/ui/show-more-toggle";

const INITIAL_VISIBLE_SESSIONS = 4;
import { SessionOptionsMenu } from "@/components/sessions/session-options-menu";
import { formatSessionDate } from "@/lib/utils/date";
import { useHydrated } from "@/lib/utils/hydration";
import type { PlayerRecord } from "@/lib/domain/types";
import { SessionSummarySheet } from "./session-summary-sheet";
import { addRoundPlayersToSet } from "./past-session-utils";
import type { BaseMatchSummary } from "@/components/sessions/match-types";

export interface PastSessionMatchData extends BaseMatchSummary {
  readonly completedAt?: string | null;
}

export interface PastSessionRoundData {
  readonly id: string;
  readonly roundNumber: number;
  readonly status: "started" | "completed" | "cancelled";
  readonly matches: readonly PastSessionMatchData[];
  readonly sittingNames: readonly string[];
  readonly sittingPlayerIds?: readonly string[];
  readonly startedAt?: string | null;
  readonly completedAt?: string | null;
}

export interface PastSessionData {
  readonly id: string;
  readonly courtCount: number;
  readonly currentRoundNumber: number;
  readonly status: "active" | "completed";
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly rounds: readonly PastSessionRoundData[];
  readonly totalGames: number;
  readonly type?: "regular" | "open_play";
  readonly name?: string | null;
}

export interface PastSessionsListProps {
  readonly groupId: string;
  readonly sessions: readonly PastSessionData[];
  readonly players?: readonly PlayerRecord[];
  readonly isOrganizer?: boolean;
  readonly initialExpandedSessionIds?: Record<string, boolean>;
  readonly initialView?: "list" | "calendar";
  readonly title?: string;
}

function getSessionPlayerCount(session: PastSessionData): number {
  const uniquePlayers = new Set<string>();
  for (const round of session.rounds) {
    addRoundPlayersToSet(round, uniquePlayers);
  }
  return uniquePlayers.size;
}

export function PastSessionsList({
  groupId,
  sessions,
  isOrganizer = false,
  initialView = "list",
  title,
}: PastSessionsListProps) {
  const isHydrated = useHydrated();
  const [viewMode, setViewMode] = useState<"list" | "calendar">(initialView);
  const [renamedSessionNames, setRenamedSessionNames] = useState<Record<string, string>>({});
  const [updatedSessionDates, setUpdatedSessionDates] = useState<Record<string, string>>({});
  const [summarySession, setSummarySession] = useState<PastSessionData | null>(null);
  const [expanded, setExpanded] = useState(false);
  const canCollapse = sessions.length > INITIAL_VISIBLE_SESSIONS;
  const visibleSessions =
    canCollapse && !expanded ? sessions.slice(0, INITIAL_VISIBLE_SESSIONS) : sessions;

  const renderSessionItem = (session: PastSessionData, isCalendarItem = false) => {
    const currentName = renamedSessionNames[session.id] ?? session.name;
    const currentStartedAt = updatedSessionDates[session.id] ?? session.startedAt;
    const formattedDate = isHydrated ? formatSessionDate(currentStartedAt) : "";
    const shortDate = isHydrated
      ? new Date(currentStartedAt).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        })
      : "";
    const playerCount = getSessionPlayerCount(session);

    const rowContent = (
      <>
        <button
          type="button"
          onClick={() => setSummarySession(session)}
          aria-label={
            currentName
              ? `${currentName} · ${formattedDate}`
              : `Session from ${formattedDate}`
          }
          className="flex-1 min-w-0 text-left cursor-pointer group"
        >
          <span
            suppressHydrationWarning
            className="font-black text-black text-sm sm:text-base block truncate group-hover:underline"
          >
            {currentName || formattedDate}
          </span>
          <span
            suppressHydrationWarning
            className="text-xs font-bold text-neutral-600 block mt-0.5"
          >
            {currentName && shortDate ? `${shortDate} · ` : ""}
            {playerCount} {playerCount === 1 ? "player" : "players"} · {session.totalGames}{" "}
            {session.totalGames === 1 ? "game" : "games"}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSummarySession(session)}
            data-testid={`open-session-summary-${session.id}`}
            className="px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-black text-black hover:bg-neutral-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            Summary →
          </button>

          {isOrganizer && (
            <SessionOptionsMenu
              groupId={groupId}
              sessionId={session.id}
              sessionName={currentName}
              sessionDate={currentStartedAt}
              sessionType={session.type}
              redirectTo={`/g/${groupId}`}
              variant="compact"
              dataTestId={`session-options-menu-button-${session.id}`}
              onRenamed={(newName) => {
                setRenamedSessionNames((prev) => ({
                  ...prev,
                  [session.id]: newName,
                }));
              }}
              onDateUpdated={(updated) => {
                setUpdatedSessionDates((prev) => ({
                  ...prev,
                  [session.id]: updated.startedAt.toISOString(),
                }));
              }}
            />
          )}
        </div>
      </>
    );

    if (isCalendarItem) {
      return (
        <div
          key={session.id}
          className="rounded-xl bg-neutral-100/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2"
          data-testid={`past-session-item-${session.id}`}
        >
          {rowContent}
        </div>
      );
    }

    return (
      <DividedListRow
        key={session.id}
        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2"
        data-testid={`past-session-item-${session.id}`}
      >
        {rowContent}
      </DividedListRow>
    );
  };

  return (
    <div className="space-y-3">
      <div className={`flex flex-wrap items-center gap-2 ${title ? "justify-between" : "justify-end"}`}>
        {title && (
          <h2 className="font-display text-xl font-black uppercase text-black">
            {title}
          </h2>
        )}
        <ActivityViewTabs
          viewMode={viewMode}
          onChange={setViewMode}
          ariaLabel="Group past sessions view"
        />
      </div>

      {viewMode === "list" ? (
        sessions.length === 0 ? (
          <p className="text-sm font-bold text-neutral-600" data-testid="past-sessions-list">
            No sessions played yet.
          </p>
        ) : (
          <>
            <DividedList id="group-past-sessions-list" data-testid="past-sessions-list">
              {visibleSessions.map((session) => renderSessionItem(session, false))}
            </DividedList>
            {canCollapse && (
              <ShowMoreToggle
                variant="solid"
                expanded={expanded}
                onToggle={() => setExpanded((prev) => !prev)}
                collapsedLabel={`View all ${sessions.length} sessions`}
                expandedLabel="Show fewer"
                ariaControls="group-past-sessions-list"
                testId="group-past-sessions-toggle"
              />
            )}
          </>
        )
      ) : (
        <ActivityCalendar
          items={sessions}
          getItemDate={(session) => updatedSessionDates[session.id] ?? session.startedAt}
          getItemCount={(session) => session.totalGames}
          intensityThresholds={[4, 10]}
          dataTestId="group-activity-calendar"
          renderDayItems={(dayItems) => (
            <div className="space-y-2">
              {dayItems.map((session) => renderSessionItem(session, true))}
            </div>
          )}
        />
      )}

      <SessionSummarySheet
        isOpen={Boolean(summarySession)}
        onClose={() => setSummarySession(null)}
        groupId={groupId}
        session={summarySession}
      />
    </div>
  );
}
