"use client";

import { useState } from "react";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui";
import { replaceQueryParam } from "@/lib/navigation/tab-memory";
import { VALID_PROFILE_TABS, type ProfileTab } from "@/lib/players/profile-tab";

export type { ProfileTab };

const TAB_LABELS: Record<ProfileTab, string> = {
  overview: "Overview",
  insights: "Insights",
  matchups: "Matchups",
  activity: "Activity",
};

const PROFILE_TAB_ITEMS: readonly SegmentedTabItem<ProfileTab>[] = VALID_PROFILE_TABS.map(
  (tab) => ({
    value: tab,
    label: TAB_LABELS[tab],
    id: `profile-tab-${tab}`,
    testId: `profile-tab-${tab}`,
    ariaControls: `profile-panel-${tab}`,
  }),
);

export interface ProfileTabsProps {
  readonly defaultTab?: ProfileTab;
  readonly overviewContent: React.ReactNode;
  readonly insightsContent: React.ReactNode;
  readonly matchupsContent: React.ReactNode;
  readonly activityContent: React.ReactNode;
}

export function ProfileTabs({
  defaultTab = "overview",
  overviewContent,
  insightsContent,
  matchupsContent,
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
    matchups: matchupsContent,
    activity: activityContent,
  };

  return (
    <div className="space-y-5 min-w-0 w-full">
      <div className="sticky top-[calc(3rem+env(safe-area-inset-top,0px))] z-30 -mx-4 px-4 py-2 bg-canvas sm:-mx-6 sm:px-6 md:static md:mx-0 md:px-0 md:py-0 md:bg-transparent">
        <SegmentedTabs
          variant="pill"
          ariaLabel="Profile sections"
          dataTestId="profile-tabs"
          items={PROFILE_TAB_ITEMS}
          value={activeTab}
          onChange={handleSelectTab}
        />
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
