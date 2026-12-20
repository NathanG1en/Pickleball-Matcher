"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { replaceQueryParam } from "@/lib/navigation/tab-memory";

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

  const [activeTab, setActiveTab] = useState<TrainingHubTab>(() => {
    if (urlTab === "library" || (urlTab !== "training" && hasLibraryFilter)) {
      return "library";
    }
    return "training";
  });

  const handleSelectTab = (tab: TrainingHubTab) => {
    setActiveTab(tab);
    replaceQueryParam("tab", tab);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Segmented Tab Bar */}
      <div
        role="tablist"
        aria-label="Training sections"
        data-tour="training-tabs"
        className="inline-flex w-full sm:w-auto p-1 bg-white border-2 border-black rounded-2xl gap-1"
      >
        <button
          type="button"
          role="tab"
          data-testid="tab-your-training"
          aria-selected={activeTab === "training"}
          onClick={() => handleSelectTab("training")}
          className={`flex-1 sm:flex-initial min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer select-none touch-manipulation ${
            activeTab === "training"
              ? "bg-[#ccff00] text-black border-2 border-black shadow-[2px_2px_0px_0px_#000]"
              : "bg-transparent text-neutral-700 hover:text-black border-2 border-transparent"
          }`}
        >
          Your Training
        </button>
        <button
          type="button"
          role="tab"
          data-testid="tab-drill-library"
          aria-selected={activeTab === "library"}
          onClick={() => handleSelectTab("library")}
          className={`flex-1 sm:flex-initial min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer select-none touch-manipulation ${
            activeTab === "library"
              ? "bg-[#ccff00] text-black border-2 border-black shadow-[2px_2px_0px_0px_#000]"
              : "bg-transparent text-neutral-700 hover:text-black border-2 border-transparent"
          }`}
        >
          Drill Library
        </button>
      </div>

      {/* Tab Panels */}
      <div role="tabpanel" hidden={activeTab !== "training"} className="space-y-4 sm:space-y-5">
        {activeTab === "training" && trainingContent}
      </div>
      <div role="tabpanel" hidden={activeTab !== "library"} className="space-y-4 sm:space-y-5">
        {activeTab === "library" && libraryContent}
      </div>
    </div>
  );
}

