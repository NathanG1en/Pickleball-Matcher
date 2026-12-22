import React from "react";

import { BottomSheet } from "@/components/ui/bottom-sheet";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";

/** Wraps the players and add-game sections in a tabbed sheet once the session has ended. */
export function ReviseSessionContainer({
  inSheet,
  isOpen,
  onClose,
  reviseTab,
  onSelectTab,
  playerCount,
  children,
}: {
  readonly inSheet: boolean;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly reviseTab: "game" | "players";
  readonly onSelectTab: (tab: "game" | "players") => void;
  readonly playerCount: number;
  readonly children: React.ReactNode;
}) {
  if (!inSheet) {
    return <>{children}</>;
  }

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Revise Session"
      dataTestId="revise-session-sheet"
      className="md:max-w-xl"
    >
      <div className="space-y-4">
        <div className="space-y-3">
          <h2 className="pr-14 font-display text-2xl font-black uppercase tracking-tight text-black leading-none">
            Revise Session
          </h2>
          <SegmentedTabs
            ariaLabel="Revise session sections"
            size="sm"
            value={reviseTab}
            onChange={(next) => onSelectTab(next)}
            items={[
              { value: "game", label: "Add Game", testId: "revise-tab-game" },
              { value: "players", label: `Players (${playerCount})`, testId: "revise-tab-players" },
            ]}
          />
        </div>
        {children}
      </div>
    </BottomSheet>
  );
}
