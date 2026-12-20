"use client";

import { useState } from "react";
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

  return (
    <div className="space-y-4 min-w-0 w-full">
      {/* Pill Tabs on Mobile / Full-Width Segmented Tabs on Desktop */}
      <div
        role="tablist"
        aria-label="Group sections"
        data-tour="group-tabs"
        className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:grid lg:grid-flow-col lg:auto-cols-fr lg:w-full lg:gap-1.5 lg:p-1.5 lg:rounded-2xl lg:border-[3px] lg:border-black lg:bg-white lg:overflow-visible"
      >
        <button
          type="button"
          role="tab"
          id="tab-roster"
          aria-selected={activeTab === "roster"}
          aria-controls="panel-roster"
          onClick={() => handleSelectTab("roster")}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black rounded-full border-2 lg:rounded-xl lg:py-2.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer whitespace-nowrap ${
            activeTab === "roster"
              ? "bg-black text-white border-black"
              : "bg-white text-neutral-800 border-neutral-300 hover:border-black hover:text-black lg:border-transparent lg:bg-transparent lg:hover:border-transparent lg:hover:bg-neutral-100"
          }`}
        >
          <span>Roster ({playerCount})</span>
        </button>

        {activityContent && (
          <button
            type="button"
            role="tab"
            id="tab-activity"
            aria-selected={activeTab === "activity"}
            aria-controls="panel-activity"
            onClick={() => handleSelectTab("activity")}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black rounded-full border-2 lg:rounded-xl lg:py-2.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer whitespace-nowrap ${
              activeTab === "activity"
                ? "bg-black text-white border-black"
                : "bg-white text-neutral-800 border-neutral-300 hover:border-black hover:text-black lg:border-transparent lg:bg-transparent lg:hover:border-transparent lg:hover:bg-neutral-100"
            }`}
          >
            Activity
          </button>
        )}

        {pollsContent && (
          <button
            type="button"
            role="tab"
            id="tab-polls"
            aria-selected={activeTab === "polls"}
            aria-controls="panel-polls"
            onClick={() => handleSelectTab("polls")}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black rounded-full border-2 lg:rounded-xl lg:py-2.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer whitespace-nowrap ${
              activeTab === "polls"
                ? "bg-black text-white border-black"
                : "bg-white text-neutral-800 border-neutral-300 hover:border-black hover:text-black lg:border-transparent lg:bg-transparent lg:hover:border-transparent lg:hover:bg-neutral-100"
            }`}
          >
            <span>{activePollCount > 0 ? `Polls (${activePollCount})` : "Polls"}</span>
          </button>
        )}

        <button
          type="button"
          role="tab"
          id="tab-leaderboard"
          aria-selected={activeTab === "leaderboard"}
          aria-controls="panel-leaderboard"
          onClick={() => handleSelectTab("leaderboard")}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black rounded-full border-2 lg:rounded-xl lg:py-2.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer whitespace-nowrap ${
            activeTab === "leaderboard"
              ? "bg-black text-white border-black"
              : "bg-white text-neutral-800 border-neutral-300 hover:border-black hover:text-black lg:border-transparent lg:bg-transparent lg:hover:border-transparent lg:hover:bg-neutral-100"
          }`}
        >
          Leaderboard
        </button>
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

