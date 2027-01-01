"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { replaceQueryParam } from "@/lib/navigation/tab-memory";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";

export type TrainingHubTab = "training" | "library";

export interface TrainingHubTabsProps {
  readonly trainingContent: React.ReactNode;
  readonly libraryContent: React.ReactNode;
}

export function TrainingHubTabs({
  trainingContent,
  libraryContent,
}: TrainingHubTabsProps) {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab");
  const hasLibraryFilter = Boolean(
    searchParams.get("category") ||
      searchParams.get("level") ||
      searchParams.get("q") ||
      searchParams.get("format"),
  );

  const searchKey = searchParams.toString();
  const derivedTab: TrainingHubTab =
    urlTab === "library" || (urlTab !== "training" && hasLibraryFilter)
      ? "library"
      : "training";
  const [prevSearchKey, setPrevSearchKey] = useState(searchKey);
  const [activeTab, setActiveTab] = useState<TrainingHubTab>(derivedTab);

  if (searchKey !== prevSearchKey) {
    setPrevSearchKey(searchKey);
    if (hasLibraryFilter && urlTab !== "training") {
      setActiveTab("library");
    } else if (urlTab === "training" || urlTab === "library") {
      setActiveTab(urlTab);
    }
  }

  const handleSelectTab = (tab: TrainingHubTab) => {
    setActiveTab(tab);
    replaceQueryParam("tab", tab);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Segmented Tab Bar */}
      <SegmentedTabs
        ariaLabel="Training sections"
        dataTour="training-tabs"
        fullWidth={false}
        value={activeTab}
        onChange={handleSelectTab}
        items={[
          { value: "training", label: "Your Training", testId: "tab-your-training" },
          { value: "library", label: "Drill Library", testId: "tab-drill-library" },
        ]}
      />

      {/* Tab Panels */}
      <div
        role="tabpanel"
        aria-label="Your Training"
        hidden={activeTab !== "training"}
        className="space-y-4 sm:space-y-5"
      >
        {activeTab === "training" && trainingContent}
      </div>
      <div
        role="tabpanel"
        aria-label="Drill Library"
        hidden={activeTab !== "library"}
        className="space-y-4 sm:space-y-5"
      >
        {activeTab === "library" && libraryContent}
      </div>
    </div>
  );
}

