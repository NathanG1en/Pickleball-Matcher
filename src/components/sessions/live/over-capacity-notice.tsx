"use client";

import { CourtAdjustmentModal } from "@/components/rounds/court-adjustment-modal";
import type { SessionSettings } from "./use-session-settings";

/**
 * More court spots than present players: the court adjustment modal, and once it is dismissed
 * a banner that pins below the nav and reopens it.
 */
export function OverCapacityNotice({
  settings,
  presentCount,
  isPending,
}: {
  settings: SessionSettings;
  presentCount: number;
  isPending: boolean;
}) {
  const { bannerSentinelRef, bannerPinned, bannerTopOffset, configCapacity } = settings;
  return (
    <>
      <CourtAdjustmentModal
        key={settings.overCapacityKey ?? "closed"}
        isOpen={settings.isCourtAdjustmentModalOpen}
        presentCount={presentCount}
        courtCount={settings.courtCount}
        configCapacity={configCapacity}
        initialCourtSizes={settings.currentCourts}
        choices={settings.rebalanceChoices}
        isPending={isPending}
        onApplyChoice={settings.applyChoice}
        onApplyCustom={settings.applyCustom}
        onClose={settings.dismissCourtAdjustment}
      />
      {!settings.isCourtAdjustmentModalOpen && (
        <>
          <div ref={bannerSentinelRef} aria-hidden="true" className="h-0 w-full !mt-0" />
          {bannerPinned && <div aria-hidden="true" className="h-[52px] w-full" />}
          <div
            data-testid="main-guided-court-choice-card"
            role="status"
            style={bannerPinned ? { top: `${bannerTopOffset}px` } : undefined}
            className={
              bannerPinned
                ? "fixed left-0 right-0 z-30 bg-rose-50 border-b-2 border-rose-200 text-rose-900 px-4 py-2.5"
                : "w-screen ml-[calc(50%-50vw)] bg-rose-50 border-y-2 border-rose-200 text-rose-900 px-4 py-2.5"
            }
          >
            <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
              <span className="text-xs sm:text-sm font-bold min-w-0">
                ⚠ {configCapacity} court spots vs. {presentCount} present — {configCapacity - presentCount} over
              </span>
              <button
                type="button"
                onClick={settings.reopenCourtAdjustment}
                data-testid="reopen-court-adjustment-button"
                className="shrink-0 whitespace-nowrap rounded-lg bg-accent-hover border-2 border-black shadow-[2px_2px_0px_0px_#000] px-3 py-1.5 text-xs font-black text-black cursor-pointer"
              >
                Adjust Courts
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
