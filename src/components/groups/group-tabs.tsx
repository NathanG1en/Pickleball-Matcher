"use client";

import { useState } from "react";

export type GroupTab = "roster" | "leaderboard" | "activity";

export function GroupTabs({
  playerCount,
  rosterContent,
  leaderboardContent,
  activityContent,
  defaultTab = "roster",
}: {
  playerCount: number;
  rosterContent: React.ReactNode;
  leaderboardContent: React.ReactNode;
  activityContent?: React.ReactNode;
  defaultTab?: GroupTab;
}) {
  const [activeTab, setActiveTab] = useState<GroupTab>(defaultTab);

  return (
    <div className="space-y-4 min-w-0 w-full">
      {/* Segmented Tab Switcher */}
      <div
        role="tablist"
        aria-label="Group sections"
        className="flex items-center gap-1.5 p-1 bg-neutral-100 border-2 border-black rounded-2xl w-full sm:w-fit overflow-x-auto"
      >
        <button
          type="button"
          role="tab"
          id="tab-roster"
          aria-selected={activeTab === "roster"}
          aria-controls="panel-roster"
          onClick={() => setActiveTab("roster")}
          className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-black uppercase rounded-xl transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "roster"
              ? "bg-black text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]"
              : "text-neutral-700 hover:text-black hover:bg-neutral-200/60"
          }`}
        >
          <span>Roster</span>
          <span
            className={`px-1.5 py-0.2 rounded-md text-[11px] font-black ${
              activeTab === "roster"
                ? "bg-[#ccff00] text-black"
                : "bg-neutral-200 text-neutral-800"
            }`}
          >
            {playerCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-leaderboard"
          aria-selected={activeTab === "leaderboard"}
          aria-controls="panel-leaderboard"
          onClick={() => setActiveTab("leaderboard")}
          className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-black uppercase rounded-xl transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "leaderboard"
              ? "bg-black text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]"
              : "text-neutral-700 hover:text-black hover:bg-neutral-200/60"
          }`}
        >
          Leaderboard
        </button>

        {activityContent && (
          <button
            type="button"
            role="tab"
            id="tab-activity"
            aria-selected={activeTab === "activity"}
            aria-controls="panel-activity"
            onClick={() => setActiveTab("activity")}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-black uppercase rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "activity"
                ? "bg-black text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]"
                : "text-neutral-700 hover:text-black hover:bg-neutral-200/60"
            }`}
          >
            Activity
          </button>
        )}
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

      <div
        id="panel-leaderboard"
        role="tabpanel"
        aria-labelledby="tab-leaderboard"
        className={activeTab === "leaderboard" ? "block min-w-0 w-full" : "hidden"}
      >
        {leaderboardContent}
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
    </div>
  );
}

