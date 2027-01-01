"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ActivityCalendar, ActivityViewTabs } from "@/components/ui/activity-calendar";
import { ClientDate } from "@/components/ui/client-date-time";
import { DividedList, DividedListRow } from "@/components/ui/divided-list";
import { ShowMoreToggle } from "@/components/ui/show-more-toggle";
import { ChevronRightIcon } from "@/components/ui/icons";

const INITIAL_VISIBLE_SESSIONS = 4;
import type { PlayerSessionHistoryRecord } from "@/lib/domain/types";

export interface PlayerActivityViewProps {
  readonly history: readonly PlayerSessionHistoryRecord[];
  readonly showSessionLinks?: boolean;
  readonly emptyMessage?: string;
  readonly initialView?: "list" | "calendar";
}

function renderSessionRow(
  item: PlayerSessionHistoryRecord,
  showSessionLinks: boolean,
  isCalendarItem = false,
) {
  const content = (
    <>
      <div className="min-w-0">
        <h3 className="font-black text-black truncate">
          {item.sessionName ? `${item.sessionName} · ` : null}
          <ClientDate
            date={item.startedAt}
            options={{ month: "short", day: "numeric", year: "numeric" }}
          />
        </h3>
        <p className="text-xs font-bold text-neutral-600">
          {item.groupName}
          {item.type === "open_play" ? " (Open Play)" : ""}
          {" · "}
          {item.wins}W – {item.losses}L
        </p>
      </div>
      {showSessionLinks && (
        <Link
          href={`/g/${item.groupId}/sessions/${item.sessionId}?from=profile`}
          aria-label="Go to session"
          title="Go to session"
          className="p-1.5 text-black hover:translate-x-0.5 transition-transform cursor-pointer shrink-0"
        >
          <span className="sr-only">Go to session</span>
          <ChevronRightIcon className="w-5 h-5 stroke-[2.5]" />
        </Link>
      )}
    </>
  );

  if (isCalendarItem) {
    return (
      <article
        key={`${item.groupId}-${item.sessionId}`}
        data-testid={`player-session-${item.sessionId}`}
        className="flex items-center justify-between gap-3 rounded-xl bg-neutral-100/80 px-3.5 py-2.5"
      >
        {content}
      </article>
    );
  }

  return (
    <DividedListRow
      key={`${item.groupId}-${item.sessionId}`}
      as="article"
      data-testid={`player-session-${item.sessionId}`}
      className="flex items-center justify-between gap-3"
    >
      {content}
    </DividedListRow>
  );
}

export function PlayerActivityView({
  history,
  showSessionLinks = true,
  emptyMessage = "Sessions you attend will show up here.",
  initialView = "list",
}: PlayerActivityViewProps) {
  const [viewMode, setViewMode] = useState<"list" | "calendar">(initialView);
  const [expanded, setExpanded] = useState(false);
  const canCollapse = history.length > INITIAL_VISIBLE_SESSIONS;
  const visibleHistory =
    canCollapse && !expanded ? history.slice(0, INITIAL_VISIBLE_SESSIONS) : history;

  return (
    <section className="space-y-3 rounded-2xl border-2 border-black bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
          Past Sessions
        </h2>
        <ActivityViewTabs
          viewMode={viewMode}
          onChange={setViewMode}
          ariaLabel="Past sessions view"
        />
      </div>

      {viewMode === "list" ? (
        history.length === 0 ? (
          <p className="text-sm font-bold text-neutral-600">{emptyMessage}</p>
        ) : (
          <>
            <DividedList columns={2} id="past-sessions-list">
              {visibleHistory.map((item) => renderSessionRow(item, showSessionLinks, false))}
            </DividedList>
            {canCollapse && (
              <ShowMoreToggle
                variant="solid"
                expanded={expanded}
                onToggle={() => setExpanded((prev) => !prev)}
                collapsedLabel={`View all ${history.length} sessions`}
                expandedLabel="Show fewer"
                ariaControls="past-sessions-list"
                testId="past-sessions-toggle"
              />
            )}
          </>
        )
      ) : (
        <ActivityCalendar
          items={history}
          getItemDate={(item) => item.startedAt}
          getItemCount={(item) => item.wins + item.losses}
          intensityThresholds={[3, 6]}
          dataTestId="player-activity-calendar"
          renderDayItems={(dayItems) => (
            <div className="space-y-2">
              {dayItems.map((item) => renderSessionRow(item, showSessionLinks, true))}
            </div>
          )}
        />
      )}
    </section>
  );
}
