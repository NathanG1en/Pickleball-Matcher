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
      {/* Pill Tab Switcher */}
      <div
        role="tablist"
        aria-label="Group sections"
        className="flex items-center gap-2 overflow-x-auto pb-0.5"
      >
        <button
          type="button"
          role="tab"
          id="tab-roster"
          aria-selected={activeTab === "roster"}
          aria-controls="panel-roster"
          onClick={() => setActiveTab("roster")}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black rounded-full border-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "roster"
              ? "bg-black text-white border-black"
              : "bg-white text-neutral-800 border-neutral-300 hover:border-black hover:text-black"
          }`}
        >
          <span>Roster ({playerCount})</span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-leaderboard"
          aria-selected={activeTab === "leaderboard"}
          aria-controls="panel-leaderboard"
          onClick={() => setActiveTab("leaderboard")}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black rounded-full border-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "leaderboard"
              ? "bg-black text-white border-black"
              : "bg-white text-neutral-800 border-neutral-300 hover:border-black hover:text-black"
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
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black rounded-full border-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "activity"
                ? "bg-black text-white border-black"
                : "bg-white text-neutral-800 border-neutral-300 hover:border-black hover:text-black"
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

