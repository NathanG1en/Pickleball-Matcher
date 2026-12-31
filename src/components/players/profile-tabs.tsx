"use client";

import { useState } from "react";
import { replaceQueryParam } from "@/lib/navigation/tab-memory";
import { VALID_PROFILE_TABS, type ProfileTab } from "@/lib/players/profile-tab";

export type { ProfileTab };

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
      {/* Pill Tabs on Mobile / Full-Width Segmented Tabs on Desktop (matching GroupTabs) */}
      <div
        role="tablist"
        aria-label="Profile sections"
        data-testid="profile-tabs"
        className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:grid lg:grid-flow-col lg:auto-cols-fr lg:w-full lg:gap-1.5 lg:p-1.5 lg:rounded-2xl lg:border-[3px] lg:border-black lg:bg-white lg:overflow-visible"
      >
        {VALID_PROFILE_TABS.map((tab) => {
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
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-black rounded-full border-2 lg:rounded-xl lg:py-2.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer whitespace-nowrap ${
                isActive
                  ? "bg-black text-white border-black"
                  : "bg-white text-neutral-800 border-neutral-300 hover:border-black hover:text-black lg:border-transparent lg:bg-transparent lg:hover:border-transparent lg:hover:bg-neutral-100"
              }`}
            >
              {TAB_LABELS[tab]}
            </button>
          );
        })}
      </div>

      {VALID_PROFILE_TABS.map((tab) => (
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
