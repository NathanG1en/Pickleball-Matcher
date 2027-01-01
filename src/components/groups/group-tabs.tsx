"use client";

import { useState } from "react";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui";
import { replaceQueryParam } from "@/lib/navigation/tab-memory";

export type GroupTab = "roster" | "activity" | "polls" | "leaderboard";

export function GroupTabs({
  playerCount,
  activePollCount = 0,
  rosterContent,
  leaderboardContent,
  pollsContent,
  activityContent,
  defaultTab = "roster",
}: {
  playerCount: number;
  activePollCount?: number;
  rosterContent: React.ReactNode;
  leaderboardContent: React.ReactNode;
  pollsContent?: React.ReactNode;
  activityContent?: React.ReactNode;
  defaultTab?: GroupTab;
}) {
  const [activeTab, setActiveTab] = useState<GroupTab>(defaultTab);

  const handleSelectTab = (tab: GroupTab) => {
    setActiveTab(tab);
    replaceQueryParam("tab", tab === "roster" ? null : tab);
  };

  const tabItems: SegmentedTabItem<GroupTab>[] = [
    {
      value: "roster",
      label: <span>Roster ({playerCount})</span>,
      id: "tab-roster",
      ariaControls: "panel-roster",
    },
    ...(activityContent
      ? [
          {
            value: "activity" as const,
            label: "Activity",
            id: "tab-activity",
            ariaControls: "panel-activity",
          },
        ]
      : []),
    ...(pollsContent
      ? [
          {
            value: "polls" as const,
            label: <span>{activePollCount > 0 ? `Polls (${activePollCount})` : "Polls"}</span>,
            id: "tab-polls",
            ariaControls: "panel-polls",
          },
        ]
      : []),
    {
      value: "leaderboard",
      label: "Leaderboard",
      id: "tab-leaderboard",
      ariaControls: "panel-leaderboard",
    },
  ];

  return (
    <div className="space-y-4 min-w-0 w-full">
      <div className="sticky top-[calc(3rem+env(safe-area-inset-top,0px))] z-30 -mx-4 px-4 py-2 bg-canvas sm:-mx-6 sm:px-6 md:static md:mx-0 md:px-0 md:py-0 md:bg-transparent">
        <SegmentedTabs
          variant="pill"
          ariaLabel="Group sections"
          dataTour="group-tabs"
          items={tabItems}
          value={activeTab}
          onChange={handleSelectTab}
        />
      </div>

      {/* Tab Panels */}
      <div
        id="panel-roster"
        role="tabpanel"
        aria-labelledby="tab-roster"
        className={activeTab === "roster" ? "block min-w-0 w-full" : "hidden"}
      >
        {rosterContent}
      </div>

      {activityContent && (
        <div
          id="panel-activity"
          role="tabpanel"
          aria-labelledby="tab-activity"
          className={activeTab === "activity" ? "block min-w-0 w-full space-y-6" : "hidden"}
        >
          {activityContent}
        </div>
      )}

      {pollsContent && (
        <div
          id="panel-polls"
          role="tabpanel"
          aria-labelledby="tab-polls"
          className={activeTab === "polls" ? "block min-w-0 w-full space-y-6" : "hidden"}
        >
          {pollsContent}
        </div>
      )}

      <div
        id="panel-leaderboard"
        role="tabpanel"
        aria-labelledby="tab-leaderboard"
        className={activeTab === "leaderboard" ? "block min-w-0 w-full" : "hidden"}
      >
        {leaderboardContent}
      </div>
    </div>
  );
}

