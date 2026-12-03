"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";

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
    searchParams.get("category") || searchParams.get("q") || searchParams.get("format"),
  );

  const [activeTab, setActiveTab] = useState<TrainingHubTab>(() => {
    if (urlTab === "library" || (urlTab !== "training" && hasLibraryFilter)) {
      return "library";
    }
    return "training";
  });

  const handleSelectTab = (tab: TrainingHubTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const next = new URLSearchParams(window.location.search);
      next.set("tab", tab);
      const query = next.toString();
      window.history.replaceState(null, "", query ? `/training?${query}` : "/training");
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Segmented Tab Bar */}
      <div
        role="tablist"
        aria-label="Training sections"
        className="inline-flex w-full sm:w-auto p-1 bg-white border-2 border-black rounded-2xl gap-1"
      >
        <button
          type="button"
          role="tab"
          data-testid="tab-your-training"
          aria-selected={activeTab === "training"}
          onClick={() => handleSelectTab("training")}
          className={`flex-1 sm:flex-initial min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer select-none touch-manipulation ${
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
          className={`flex-1 sm:flex-initial min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer select-none touch-manipulation ${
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

