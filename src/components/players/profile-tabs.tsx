"use client";

import { useState } from "react";
import { replaceQueryParam } from "@/lib/navigation/tab-memory";

export type ProfileTab = "overview" | "insights" | "partners" | "activity";

const VALID_TABS: readonly ProfileTab[] = ["overview", "insights", "partners", "activity"];

export function parseProfileTab(raw: string | undefined): ProfileTab {
  return VALID_TABS.includes(raw as ProfileTab) ? (raw as ProfileTab) : "overview";
}

const TAB_LABELS: Record<ProfileTab, string> = {
  overview: "Overview",
  insights: "Insights",
  partners: "Partners",
  activity: "Activity",
};

export interface ProfileTabsProps {
  readonly defaultTab?: ProfileTab;
  readonly overviewContent: React.ReactNode;
  readonly insightsContent: React.ReactNode;
  readonly partnersContent: React.ReactNode;
  readonly activityContent: React.ReactNode;
}

export function ProfileTabs({
  defaultTab = "overview",
  overviewContent,
  insightsContent,
  partnersContent,
  activityContent,
}: ProfileTabsProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>(defaultTab);

  const handleSelectTab = (tab: ProfileTab) => {
    setActiveTab(tab);
    replaceQueryParam("tab", tab === "overview" ? null : tab);
  };

  const panels: Record<ProfileTab, React.ReactNode> = {
    overview: overviewContent,
    insights: insightsContent,
    partners: partnersContent,
    activity: activityContent,
  };

  return (
    <div className="space-y-5 min-w-0 w-full">
      <div
        role="tablist"
        aria-label="Profile sections"
        data-testid="profile-tabs"
        className="grid grid-cols-4 gap-1 p-1 rounded-2xl border-2 border-black bg-white"
      >
        {VALID_TABS.map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`profile-tab-${tab}`}
              data-testid={`profile-tab-${tab}`}
              aria-selected={isActive}
              aria-controls={`profile-panel-${tab}`}
              onClick={() => handleSelectTab(tab)}
              className={`min-h-10 px-2 py-2 text-xs sm:text-sm font-black rounded-xl transition-[background-color,color] cursor-pointer whitespace-nowrap truncate ${
                isActive
                  ? "bg-black text-accent"
                  : "bg-transparent text-neutral-700 hover:bg-neutral-100 hover:text-black"
              }`}
            >
              {TAB_LABELS[tab]}
            </button>
          );
        })}
      </div>

      {VALID_TABS.map((tab) => (
        <div
          key={tab}
          id={`profile-panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`profile-tab-${tab}`}
          className={activeTab === tab ? "block min-w-0 w-full space-y-5" : "hidden"}
        >
          {panels[tab]}
        </div>
      ))}
    </div>
  );
}
